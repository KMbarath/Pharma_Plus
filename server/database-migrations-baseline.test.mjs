import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { after, test } from 'node:test'
import pg from 'pg'
import {
  applyVersionedMigrations,
  databaseMigrations,
  inspectDatabaseSchema,
} from './database-migrations.mjs'
import { getLocalTestDatabaseConfig } from './order-test-isolation.mjs'

const historicalBaselineChecksum = '53a31b14b717c51c405256043c71f264c2b5ec516c71fd0ee3db91cef4ac8952'
const historicalCustomerFollowupsChecksum = '05d95884cceef3694c41bb56b874fc85227f2014601569f0e3ea5e4224258f42'
const localDatabaseConfig = getLocalTestDatabaseConfig()
const adminPool = new pg.Pool({
  ...localDatabaseConfig,
  database: 'postgres',
  connectionTimeoutMillis: 3000,
})
const postDecember7Migrations = databaseMigrations.slice(4)
const expectedMissingRelationsBeforeUpgrade = [
  'pharmacy_customer_followup_audit_events',
  'pharmacy_customer_followups',
  'pharmacy_customer_preference_audit_events',
  'pharmacy_customer_preferences',
  'pharmacy_subscription_audit_events',
  'pharmacy_subscriptions',
  'platform_subscription_qr',
  'product_image_uploads',
  'subscription_payment_requests',
]
const expectedMissingColumnsBeforeUpgrade = [
  'inventory_audits.counted_condition_quantities',
  'inventory_audits.system_condition_quantities',
  'inventory_batches.quantity_damaged',
  'inventory_batches.quantity_expired',
  'inventory_batches.quantity_other_blocked',
  'inventory_batches.quantity_quarantined',
  'pharmacy_customer_followups.scheduled_at',
  'pharmacy_customer_followups.status',
  'pharmacy_customer_preferences.communication_consent',
  'pharmacy_customer_preferences.communication_method',
  'pharmacy_customer_preferences.pos_association_consent',
  'pharmacy_subscription_audit_events.payment_request_id',
  'pharmacy_subscriptions.granted_by_user_account_id',
  'pharmacy_subscriptions.valid_until',
  'platform_subscription_qr.image_data',
  'product_image_uploads.checksum_sha256',
  'product_image_uploads.content_type',
  'product_image_uploads.created_at',
  'product_image_uploads.expires_at',
  'product_image_uploads.file_size_bytes',
  'product_image_uploads.height',
  'product_image_uploads.id',
  'product_image_uploads.idempotency_key',
  'product_image_uploads.image_url',
  'product_image_uploads.medicine_id',
  'product_image_uploads.object_key',
  'product_image_uploads.pharmacy_id',
  'product_image_uploads.scan_status',
  'product_image_uploads.source_sha256',
  'product_image_uploads.status',
  'product_image_uploads.width',
  'subscription_payment_requests.payment_proof_data',
  'subscription_payment_requests.payment_proof_mime_type',
  'subscription_payment_requests.requested_at',
  'subscription_payment_requests.status',
]

after(async () => {
  await adminPool.end()
})

async function withDisposableDatabase(run) {
  const databaseName = `pharma_mig_${process.pid}_${randomUUID().replaceAll('-', '').slice(0, 12)}`
  let created = false
  let pool
  try {
    await adminPool.query(`CREATE DATABASE "${databaseName}"`)
    created = true
    pool = new pg.Pool({
      ...localDatabaseConfig,
      database: databaseName,
      connectionTimeoutMillis: 3000,
    })
    assert.equal(
      (await pool.query('SELECT current_database() AS database_name')).rows[0].database_name,
      databaseName,
    )
    await run(pool)
  } finally {
    await pool?.end()
    if (created) {
      await adminPool.query(
        'SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()',
        [databaseName],
      )
      await adminPool.query(`DROP DATABASE "${databaseName}"`)
    }
  }
}

test('0000 baseline is the immutable pre-release schema snapshot', async () => {
  const baseline = await readFile(
    new URL('../database/migrations/0000-schema-baseline.sql', import.meta.url),
    'utf8',
  )
  const checksum = createHash('sha256').update(baseline.replace(/\r\n/g, '\n')).digest('hex')

  assert.equal(checksum, historicalBaselineChecksum)
  assert.equal(databaseMigrations[0].version, '0000-schema-baseline')
  assert.equal(databaseMigrations[0].checksum, historicalBaselineChecksum)
})

test('December 11 follow-up migration stays immutable and later changes use a forward migration', async () => {
  const migration = await readFile(
    new URL('../database/migrations/2026-12-11-owner-customer-followups.sql', import.meta.url),
    'utf8',
  )
  const checksum = createHash('sha256').update(migration.replace(/\r\n/g, '\n')).digest('hex')

  assert.equal(checksum, historicalCustomerFollowupsChecksum)
  assert.equal(databaseMigrations.find(({ version }) =>
    version === '2026-12-11-owner-customer-followups')?.checksum, historicalCustomerFollowupsChecksum)
  assert.equal(databaseMigrations.at(-1)?.version, '2026-12-15-subscription-review-notifications')
})

test('fresh install and December 7 upgrade finish ready and preserve synthetic data', async () => {
  const freshInstall = async (pool) => {
    const result = await applyVersionedMigrations(pool)
    assert.deepEqual(result.applied, databaseMigrations.map(({ version }) => version))
    await assertLatestSchema(pool)
  }
  await withDisposableDatabase(freshInstall)

  const december7Upgrade = async (pool) => {
    const historicalResult = await applyVersionedMigrations(pool, databaseMigrations.slice(0, 4))
    assert.deepEqual(
      historicalResult.applied,
      databaseMigrations.slice(0, 4).map(({ version }) => version),
    )

    const historicalState = await inspectDatabaseSchema(pool)
    assert.equal(historicalState.ready, false)
    assert.equal(historicalState.currentVersion, '2026-12-07-medicine-catalogue-details')
    assert.deepEqual(historicalState.pendingMigrations, postDecember7Migrations.map(({ version }) => version))
    assert.deepEqual(historicalState.missingRelations, expectedMissingRelationsBeforeUpgrade)
    assert.deepEqual(historicalState.missingColumns, expectedMissingColumnsBeforeUpgrade)
    assert.deepEqual(historicalState.missingTriggers, [])

    const preservedName = `synthetic-migration-row-${randomUUID()}`
    const seeded = await pool.query(
      `INSERT INTO categories (name, description, sort_order)
       VALUES ($1, 'Synthetic row used to verify migration data preservation', 999)
       RETURNING id`,
      [preservedName],
    )
    const preservedId = seeded.rows[0].id

    const upgradeResult = await applyVersionedMigrations(pool)
    assert.deepEqual(
      upgradeResult.applied,
      postDecember7Migrations.map(({ version }) => version),
    )
    await assertLatestSchema(pool)

    const preserved = await pool.query(
      'SELECT id, name, description FROM categories WHERE id = $1',
      [preservedId],
    )
    assert.deepEqual(preserved.rows, [{
      id: preservedId,
      name: preservedName,
      description: 'Synthetic row used to verify migration data preservation',
    }])
  }
  await withDisposableDatabase(december7Upgrade)
})

async function assertLatestSchema(pool) {
  const inspection = await inspectDatabaseSchema(pool)
  assert.deepEqual(inspection, {
    ready: true,
    currentVersion: databaseMigrations.at(-1).version,
    pendingMigrations: [],
    historyError: null,
    missingRelations: [],
    missingColumns: [],
    missingTriggers: [],
  })

  const migrationHistory = await pool.query(
    `SELECT version, ordinal, checksum
     FROM pharma_schema_migrations
     ORDER BY ordinal`,
  )
  assert.deepEqual(migrationHistory.rows, databaseMigrations.map((migration, ordinal) => ({
    version: migration.version,
    ordinal,
    checksum: migration.checksum,
  })))

  const requiredColumns = [
    ['inventory_batches', 'quantity_damaged'],
    ['inventory_batches', 'quantity_quarantined'],
    ['inventory_batches', 'quantity_expired'],
    ['inventory_batches', 'quantity_other_blocked'],
    ['inventory_audits', 'system_condition_quantities'],
    ['inventory_audits', 'counted_condition_quantities'],
    ['pharmacy_verifications', 'evidence_storage_key'],
    ['product_image_uploads', 'object_key'],
    ['pharmacy_customer_preferences', 'communication_consent'],
    ['pharmacy_customer_followups', 'scheduled_at'],
    ['pharmacy_subscriptions', 'valid_until'],
    ['pharmacy_subscriptions', 'granted_by_user_account_id'],
    ['subscription_payment_requests', 'status'],
    ['subscription_payment_requests', 'requested_at'],
    ['subscription_payment_requests', 'payment_proof_mime_type'],
    ['subscription_payment_requests', 'payment_proof_data'],
    ['platform_subscription_qr', 'image_data'],
    ['pharmacy_subscription_audit_events', 'payment_request_id'],
  ]
  const columns = await pool.query(
    `SELECT required.table_name, required.column_name
     FROM unnest($1::text[], $2::text[]) AS required(table_name, column_name)
     LEFT JOIN information_schema.columns actual
       ON actual.table_schema = 'public'
      AND actual.table_name = required.table_name
      AND actual.column_name = required.column_name
     WHERE actual.column_name IS NULL`,
    [requiredColumns.map(([table]) => table), requiredColumns.map(([, column]) => column)],
  )
  assert.deepEqual(columns.rows, [])

  const requiredConstraints = [
    'inventory_batches_condition_quantities_check',
    'pharmacy_verifications_evidence_storage_key_check',
    'product_image_uploads_scan_status_check',
    'pharmacy_customer_preferences_communication_method_check',
    'pharmacy_customer_followups_reason_check',
    'pharmacy_customer_followup_audit_events_action_check',
    'subscription_payment_requests_resolution_check',
    'subscription_payment_requests_payment_proof_check',
    'pharmacy_subscription_audit_events_note_check',
    'notifications_type_check',
    'notifications_reference_type_check',
  ]
  const constraints = await pool.query(
    `SELECT conname
     FROM pg_constraint
     WHERE connamespace = 'public'::regnamespace
       AND conname = ANY($1::text[])
       AND convalidated`,
    [requiredConstraints],
  )
  assert.deepEqual(
    constraints.rows.map(({ conname }) => conname).sort(),
    requiredConstraints.slice().sort(),
  )

  const triggers = await pool.query(
    `SELECT t.tgname
     FROM pg_trigger t
     JOIN pg_class relation ON relation.oid = t.tgrelid
     JOIN pg_namespace namespace ON namespace.oid = relation.relnamespace
     WHERE namespace.nspname = 'public'
       AND t.tgname = ANY($1::text[])
       AND NOT t.tgisinternal`,
    [['notifications_publish_change', 'notifications_queue_push_delivery']],
  )
  assert.deepEqual(
    triggers.rows.map(({ tgname }) => tgname).sort(),
    ['notifications_publish_change', 'notifications_queue_push_delivery'],
  )
}
