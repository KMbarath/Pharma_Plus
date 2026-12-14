import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'

const migrationSources = [
  ['0000-schema-baseline', new URL('../database/migrations/0000-schema-baseline.sql', import.meta.url)],
  ['2026-12-05-database-schema-compatibility', new URL('../database/migrations/2026-12-05-database-schema-compatibility.sql', import.meta.url)],
  ['2026-12-06-owner-catalogue-push', new URL('../database/migrations/2026-12-06-owner-catalogue-push.sql', import.meta.url)],
  ['2026-12-07-medicine-catalogue-details', new URL('../database/migrations/2026-12-07-medicine-catalogue-details.sql', import.meta.url)],
  ['2026-12-08-product-image-uploads', new URL('../database/migrations/2026-12-08-product-image-uploads.sql', import.meta.url)],
  ['2026-12-09-inventory-condition-quantities', new URL('../database/migrations/2026-12-09-inventory-condition-quantities.sql', import.meta.url)],
  ['2026-12-10-pharmacy-evidence-storage-key', new URL('../database/migrations/2026-12-10-pharmacy-evidence-storage-key.sql', import.meta.url)],
  ['2026-12-11-owner-customer-followups', new URL('../database/migrations/2026-12-11-owner-customer-followups.sql', import.meta.url)],
  ['2026-12-12-owner-customer-followups-compatibility', new URL('../database/migrations/2026-12-12-owner-customer-followups-compatibility.sql', import.meta.url)],
  ['2026-12-13-pharmacy-subscriptions', new URL('../database/migrations/2026-12-13-pharmacy-subscriptions.sql', import.meta.url)],
  ['2026-12-14-pharmacy-subscription-payment-proof', new URL('../database/migrations/2026-12-14-pharmacy-subscription-payment-proof.sql', import.meta.url)],
  ['2026-12-15-subscription-review-notifications', new URL('../database/migrations/2026-12-15-subscription-review-notifications.sql', import.meta.url)],
  ['2026-12-16-pharmacy-product-listing-approval', new URL('../database/migrations/2026-12-16-pharmacy-product-listing-approval.sql', import.meta.url)],
  ['2026-12-16-terms-acceptance', new URL('../database/migrations/2026-12-16-terms-acceptance.sql', import.meta.url)],
]
const historicalMigrationChecksums = new Map([
  ['2026-12-11-owner-customer-followups', ['63e4ddaa0d7d084833ce3e095c807879abd7883b7c7e1db59d8c618a0c73e1c0']],
])

export const databaseMigrations = await Promise.all(migrationSources.map(async ([version, path]) => {
  const sql = (await readFile(path, 'utf8')).replace(/\r\n/g, '\n')
  const checksum = createHash('sha256').update(sql).digest('hex')
  const windowsChecksum = createHash('sha256').update(sql.replace(/\n/g, '\r\n')).digest('hex')
  return {
    version,
    sql,
    checksum,
    legacyChecksums: [
      ...(windowsChecksum === checksum ? [] : [windowsChecksum]),
      ...(historicalMigrationChecksums.get(version) ?? []),
    ],
  }
}))

const historyTable = 'pharma_schema_migrations'
const qualifiedHistoryTable = `public.${historyTable}`
const advisoryLockKeys = [20261207, 1]
const requiredRelations = [
  'discount_medicines',
  'medicine_dosage_forms',
  'medicine_catalogue_products',
  'medicine_catalogue_requests',
  'medicine_catalogue_imports',
  'medicine_catalogue_import_rows',
  'medicine_catalogue_audit',
  'push_devices',
  'push_delivery_queue',
  'product_image_uploads',
  'pharmacy_customer_preferences',
  'pharmacy_customer_preference_audit_events',
  'pharmacy_customer_followups',
  'pharmacy_customer_followup_audit_events',
  'pharmacy_subscriptions',
  'subscription_payment_requests',
  'platform_subscription_qr',
  'pharmacy_subscription_audit_events',
]
const requiredColumns = [
  ['user_accounts', 'terms_accepted_at'],
  ['user_accounts', 'terms_accepted_version'],
  ['customer_settings', 'refill_reminders_enabled'],
  ['customer_settings', 'stock_alerts_enabled'],
  ['pharmacy_verifications', 'license_expiry_date'],
  ['pharmacy_verifications', 'evidence_storage_key'],
  ['pharmacy_verifications', 'evidence_mime_type'],
  ['pharmacy_verifications', 'evidence_file_size'],
  ['pharmacy_verifications', 'evidence_sha256'],
  ['pharmacy_verifications', 'evidence_scan_status'],
  ['pharmacy_verifications', 'evidence_scanned_at'],
  ['categories', 'parent_id'],
  ['categories', 'is_active'],
  ['categories', 'sort_order'],
  ['medicines', 'composition'],
  ['medicines', 'barcode'],
  ['medicines', 'catalogue_product_id'],
  ['medicines', 'customer_listing_status'],
  ['medicines', 'customer_listing_review_reason'],
  ['medicines', 'customer_listing_submitted_at'],
  ['medicines', 'customer_listing_reviewed_at'],
  ['medicines', 'customer_listing_reviewed_by_user_account_id'],
  ['inventory_batches', 'manufacturing_date'],
  ['inventory_batches', 'quantity_damaged'],
  ['inventory_batches', 'quantity_quarantined'],
  ['inventory_batches', 'quantity_expired'],
  ['inventory_batches', 'quantity_other_blocked'],
  ['inventory_audits', 'system_condition_quantities'],
  ['inventory_audits', 'counted_condition_quantities'],
  ['product_image_uploads', 'id'],
  ['product_image_uploads', 'pharmacy_id'],
  ['product_image_uploads', 'medicine_id'],
  ['product_image_uploads', 'object_key'],
  ['product_image_uploads', 'image_url'],
  ['product_image_uploads', 'idempotency_key'],
  ['product_image_uploads', 'source_sha256'],
  ['product_image_uploads', 'content_type'],
  ['product_image_uploads', 'file_size_bytes'],
  ['product_image_uploads', 'width'],
  ['product_image_uploads', 'height'],
  ['product_image_uploads', 'checksum_sha256'],
  ['product_image_uploads', 'scan_status'],
  ['product_image_uploads', 'status'],
  ['product_image_uploads', 'created_at'],
  ['product_image_uploads', 'expires_at'],
  ['pharmacy_customer_preferences', 'communication_consent'],
  ['pharmacy_customer_preferences', 'communication_method'],
  ['pharmacy_customer_preferences', 'pos_association_consent'],
  ['pharmacy_customer_followups', 'scheduled_at'],
  ['pharmacy_customer_followups', 'status'],
  ['medicine_catalogue_products', 'barcode'],
  ['medicine_catalogue_products', 'reference_image_url'],
  ['notifications', 'dedupe_key'],
  ['pharmacy_subscriptions', 'valid_until'],
  ['pharmacy_subscriptions', 'granted_by_user_account_id'],
  ['subscription_payment_requests', 'status'],
  ['subscription_payment_requests', 'requested_at'],
  ['subscription_payment_requests', 'payment_proof_mime_type'],
  ['subscription_payment_requests', 'payment_proof_data'],
  ['platform_subscription_qr', 'image_data'],
  ['pharmacy_subscription_audit_events', 'payment_request_id'],
]
const requiredTriggers = [
  ['notifications', 'notifications_publish_change'],
  ['notifications', 'notifications_queue_push_delivery'],
]
const requiredConstraints = [
  ['inventory_batches', 'inventory_batches_condition_quantities_check'],
  ['pharmacy_verifications', 'pharmacy_verifications_evidence_storage_key_check'],
  ['pharmacy_customer_preferences', 'pharmacy_customer_preferences_communication_method_check'],
  ['pharmacy_customer_followups', 'pharmacy_customer_followups_reason_check'],
  ['pharmacy_customer_followup_audit_events', 'pharmacy_customer_followup_audit_events_action_check'],
  ['subscription_payment_requests', 'subscription_payment_requests_resolution_check'],
  ['subscription_payment_requests', 'subscription_payment_requests_payment_proof_check'],
  ['pharmacy_subscription_audit_events', 'pharmacy_subscription_audit_events_note_check'],
  ['notifications', 'notifications_type_check'],
  ['notifications', 'notifications_reference_type_check'],
  ['medicines', 'medicines_customer_listing_status_check'],
  ['medicines', 'medicines_customer_listing_review_reason_check'],
  ['user_accounts', 'user_accounts_terms_accepted_version_check'],
  ['user_accounts', 'user_accounts_terms_acceptance_pair_check'],
]
const legacyBaselineRelations = [
  'user_accounts',
  'pharmacies',
  'categories',
  'medicines',
  'inventory_batches',
  'customer_settings',
  'notifications',
  'discounts',
  'pharmacy_verifications',
]

export class DatabaseSchemaNotReadyError extends Error {
  constructor(code, message, metadata = {}) {
    super(message)
    this.name = 'DatabaseSchemaNotReadyError'
    this.code = code
    this.status = 503
    Object.assign(this, metadata)
  }
}

function assertValidManifest(migrations) {
  if (!Array.isArray(migrations) || migrations.length === 0) {
    throw new Error('At least one database migration is required.')
  }
  const versions = new Set()
  for (const [ordinal, migration] of migrations.entries()) {
    if (!/^[a-z0-9][a-z0-9-]{0,99}$/.test(migration.version) ||
        !/^[0-9a-f]{64}$/.test(migration.checksum) ||
        typeof migration.sql !== 'string' || migration.sql.trim() === '' ||
        versions.has(migration.version) ||
        (ordinal > 0 && migrations[ordinal - 1].version.localeCompare(migration.version) >= 0)) {
      throw new Error('The database migration manifest must contain unique, strictly ordered versions and checksums.')
    }
    versions.add(migration.version)
  }
}

function pendingMigrations(appliedRows, migrations) {
  const pending = migrations.slice()
  for (const [index, row] of appliedRows.entries()) {
    const expected = migrations[index]
    if (!expected || row.version !== expected.version || Number(row.ordinal) !== index) {
      throw new DatabaseSchemaNotReadyError(
        'DATABASE_MIGRATION_HISTORY_INVALID',
        'Applied database migrations are not an ordered prefix of the current migration manifest.',
      )
    }
    if (row.checksum !== expected.checksum && !expected.legacyChecksums?.includes(row.checksum)) {
      throw new DatabaseSchemaNotReadyError(
        'DATABASE_MIGRATION_CHECKSUM_MISMATCH',
        `Applied migration ${row.version} does not match its stored checksum.`,
      )
    }
    pending.shift()
  }
  return pending
}

export async function applyVersionedMigrations(pool, migrations = databaseMigrations) {
  assertValidManifest(migrations)
  const client = await pool.connect()
  let locked = false
  let releaseAsBroken = false
  let unlockError = null
  let migrationResult
  try {
    await client.query('SELECT pg_advisory_lock($1, $2)', advisoryLockKeys)
    locked = true

    const baselineCheck = await client.query(
      `SELECT to_regclass('public.user_accounts') IS NOT NULL AS has_application_schema,
              (
                SELECT count(*)::int
                FROM pg_class relation
                JOIN pg_namespace namespace ON namespace.oid = relation.relnamespace
                WHERE namespace.nspname = 'public'
                  AND relation.relkind IN ('r', 'p', 'v', 'm', 'S')
                  AND relation.relname <> 'pharma_test_run_guard'
                  AND relation.relname <> '${historyTable}'
              ) AS public_relation_count`,
    )
    const hasApplicationSchema = baselineCheck.rows[0]?.has_application_schema === true
    const hasOtherPublicRelations = Number(baselineCheck.rows[0]?.public_relation_count) > 0
    if (!hasApplicationSchema && hasOtherPublicRelations) {
      throw new DatabaseSchemaNotReadyError(
        'DATABASE_BASELINE_INCOMPLETE',
        'The database is neither empty nor a recognized Pharma Plus legacy schema; refusing to apply the baseline.',
      )
    }

    await client.query('BEGIN')
    try {
      await client.query(
        `CREATE TABLE IF NOT EXISTS ${qualifiedHistoryTable} (
          version TEXT PRIMARY KEY,
          ordinal INTEGER NOT NULL UNIQUE CHECK (ordinal >= 0),
          checksum TEXT NOT NULL CHECK (checksum ~ '^[0-9a-f]{64}$'),
          execution_kind TEXT NOT NULL CHECK (execution_kind IN ('applied', 'adopted')),
          applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )`,
      )
      if (hasApplicationSchema) {
        const missingLegacyRelations = await client.query(
          `SELECT required.name
           FROM unnest($1::text[]) AS required(name)
           WHERE to_regclass('public.' || required.name) IS NULL
           ORDER BY required.name`,
          [legacyBaselineRelations],
        )
        if (missingLegacyRelations.rowCount > 0) {
          throw new DatabaseSchemaNotReadyError(
            'DATABASE_BASELINE_INCOMPLETE',
            'The existing Pharma Plus schema is missing baseline relations required for a safe migration.',
          )
        }
      }
      await client.query('COMMIT')
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    }

    const result = await client.query(
      `SELECT version, ordinal, checksum
       FROM ${qualifiedHistoryTable}
       ORDER BY ordinal`,
    )
    if (result.rows.length === 0 && hasApplicationSchema) {
      const baseline = migrations[0]
      await client.query('BEGIN')
      try {
        await client.query(
          `INSERT INTO ${qualifiedHistoryTable} (version, ordinal, checksum, execution_kind)
           VALUES ($1, 0, $2, 'adopted')`,
          [baseline.version, baseline.checksum],
        )
        await client.query('COMMIT')
        result.rows.push({
          version: baseline.version,
          ordinal: 0,
          checksum: baseline.checksum,
          execution_kind: 'adopted',
        })
      } catch (error) {
        await client.query('ROLLBACK')
        throw error
      }
    }

    const pending = pendingMigrations(result.rows, migrations)
    const applied = []

    for (const migration of pending) {
      await client.query('BEGIN')
      const startedAt = performance.now()
      try {
        const sql = migration.version === '0000-schema-baseline'
          ? migration.sql.replace(/^\s*BEGIN;\s*/, '').replace(/\s*COMMIT;\s*$/, '')
          : migration.sql
        if (migration.version === '0000-schema-baseline' &&
            (sql === migration.sql || /^\s*BEGIN;/i.test(sql) || /COMMIT;\s*$/i.test(sql))) {
          throw new Error('The baseline must not contain transaction control outside the migration runner.')
        }
        await client.query(sql)
        await client.query(
          `INSERT INTO ${qualifiedHistoryTable} (version, ordinal, checksum, execution_kind)
           VALUES ($1, $2, $3, 'applied')`,
          [migration.version, migrations.indexOf(migration), migration.checksum],
        )
        await client.query('COMMIT')
        applied.push(migration.version)
      } catch (error) {
        await client.query('ROLLBACK')
        error.migrationVersion = migration.version
        error.migrationDurationMs = Math.round(performance.now() - startedAt)
        throw error
      }
    }

    migrationResult = { applied, currentVersion: migrations.at(-1).version }
  } finally {
    if (locked) {
      try {
        await client.query('SELECT pg_advisory_unlock($1, $2)', advisoryLockKeys)
      } catch (error) {
        releaseAsBroken = true
        unlockError = error
      }
    }
    client.release(releaseAsBroken)
  }
  if (unlockError) {
    const error = new Error('Could not release the database migration lock.')
    error.code = 'DATABASE_MIGRATION_UNLOCK_FAILED'
    throw error
  }
  return migrationResult
}

export async function inspectDatabaseSchema(pool, migrations = databaseMigrations) {
  assertValidManifest(migrations)
  const historyExists = await pool.query(
    `SELECT to_regclass('public.${historyTable}') IS NOT NULL AS exists`,
  )
  let appliedRows = []
  if (historyExists.rows[0]?.exists) {
    const result = await pool.query(
      `SELECT version, ordinal, checksum, execution_kind
       FROM ${qualifiedHistoryTable}
       ORDER BY ordinal`,
    )
    appliedRows = result.rows
  }

  let pending = migrations.map(({ version }) => version)
  let historyError = null
  try {
    pending = pendingMigrations(appliedRows, migrations).map(({ version }) => version)
    if (!historyExists.rows[0]?.exists) {
      historyError = 'DATABASE_MIGRATION_HISTORY_MISSING'
    }
  } catch (error) {
    historyError = error.code || 'DATABASE_MIGRATION_HISTORY_INVALID'
  }

  const requiredRelationResult = await pool.query(
    `SELECT required.name
     FROM unnest($1::text[]) AS required(name)
     WHERE to_regclass('public.' || required.name) IS NULL
     ORDER BY required.name`,
    [requiredRelations],
  )
  const requiredTableNames = requiredColumns.map(([table]) => table)
  const requiredColumnNames = requiredColumns.map(([, column]) => column)
  const requiredColumnResult = await pool.query(
    `SELECT required.table_name, required.column_name
     FROM unnest($1::text[], $2::text[]) AS required(table_name, column_name)
     LEFT JOIN information_schema.columns actual
       ON actual.table_schema = 'public'
      AND actual.table_name = required.table_name
      AND actual.column_name = required.column_name
     WHERE actual.column_name IS NULL
     ORDER BY required.table_name, required.column_name`,
    [requiredTableNames, requiredColumnNames],
  )
  const requiredTriggerResult = await pool.query(
    `SELECT required.table_name, required.trigger_name
     FROM unnest($1::text[], $2::text[]) AS required(table_name, trigger_name)
     WHERE NOT EXISTS (
       SELECT 1
       FROM pg_trigger t
       JOIN pg_class relation ON relation.oid = t.tgrelid
       JOIN pg_namespace namespace ON namespace.oid = relation.relnamespace
       WHERE namespace.nspname = 'public'
         AND relation.relname = required.table_name
         AND t.tgname = required.trigger_name
         AND NOT t.tgisinternal
     )
     ORDER BY required.table_name, required.trigger_name`,
    [requiredTriggers.map(([table]) => table), requiredTriggers.map(([, trigger]) => trigger)],
  )
  const requiredConstraintResult = await pool.query(
    `SELECT required.table_name, required.constraint_name
     FROM unnest($1::text[], $2::text[]) AS required(table_name, constraint_name)
     WHERE NOT EXISTS (
       SELECT 1
       FROM pg_constraint constraint_row
       JOIN pg_class relation ON relation.oid = constraint_row.conrelid
       JOIN pg_namespace namespace ON namespace.oid = relation.relnamespace
       WHERE namespace.nspname = 'public'
         AND relation.relname = required.table_name
         AND constraint_row.conname = required.constraint_name
         AND constraint_row.contype = 'c'
         AND constraint_row.convalidated
     )
     ORDER BY required.table_name, required.constraint_name`,
    [
      requiredConstraints.map(([table]) => table),
      requiredConstraints.map(([, constraint]) => constraint),
    ],
  )

  return {
    ready: !historyError && pending.length === 0 &&
      requiredRelationResult.rowCount === 0 &&
      requiredColumnResult.rowCount === 0 &&
      requiredTriggerResult.rowCount === 0 &&
      requiredConstraintResult.rowCount === 0,
    currentVersion: appliedRows.at(-1)?.version ?? null,
    pendingMigrations: pending,
    historyError,
    missingRelations: requiredRelationResult.rows.map(({ name }) => name),
    missingColumns: requiredColumnResult.rows.map(({ table_name, column_name }) => `${table_name}.${column_name}`),
    missingTriggers: requiredTriggerResult.rows.map(({ table_name, trigger_name }) => `${table_name}.${trigger_name}`),
  }
}

export async function assertDatabaseSchemaReady(pool, migrations = databaseMigrations) {
  const inspection = await inspectDatabaseSchema(pool, migrations)
  if (!inspection.ready) {
    const missingColumn = inspection.missingColumns[0]?.split('.')
    throw new DatabaseSchemaNotReadyError(
      'DATABASE_SCHEMA_NOT_READY',
      'Required database migrations and schema objects are not ready.',
      missingColumn ? { schema: 'public', table: missingColumn[0], column: missingColumn[1] } : {},
    )
  }
  return inspection
}
