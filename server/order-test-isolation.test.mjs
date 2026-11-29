import assert from 'node:assert/strict'
import test from 'node:test'
import {
  assertTestDatabaseIdentity,
  createTestApiEnvironment,
  getLocalTestDatabaseConfig,
} from './order-test-isolation.mjs'

const databaseConfig = {
  host: '/tmp',
  port: 5432,
  user: 'synthetic-test-user',
  password: 'synthetic-test-password',
}

test('test API environment ignores inherited database URLs and key settings', () => {
  const environment = createTestApiEnvironment({
    PATH: '/synthetic/path',
    DATABASE_URL: 'postgresql://dev.invalid/development',
    DATABASE_URL_UNPOOLED: 'postgresql://dev.invalid/development-direct',
    PGHOST: 'dev.invalid',
    PGPORT: '6543',
    PGDATABASE: 'pharma_plus',
    PGUSER: 'development-user',
    PGPASSWORD: 'development-password',
    PGSSLMODE: 'require',
    NODE_OPTIONS: '--env-file=.env',
    DELIVERY_CODE_SECRET: 'parent-development-key',
    DELIVERY_CODE_KEY_VERSION: 'development-v1',
    PHARMA_TEST_EXPECTED_DATABASE: 'stale-test-database',
  }, {
    databaseName: 'pharma_order_test_synthetic_run',
    runId: 'synthetic-run-id',
    apiPort: 49152,
    databaseConfig,
    deliveryCodeSecret: 'isolated-test-key',
    deliveryCodeKeyVersion: 'test-v1',
    deliveryCodePreviousKeys: { 'test-v0': 'isolated-previous-test-key' },
  })

  assert.equal(environment.DATABASE_URL, undefined)
  assert.equal(environment.DATABASE_URL_UNPOOLED, undefined)
  assert.equal(environment.PGHOST, '/tmp')
  assert.equal(environment.PGPORT, '5432')
  assert.equal(environment.PGDATABASE, 'pharma_order_test_synthetic_run')
  assert.equal(environment.PGUSER, 'synthetic-test-user')
  assert.equal(environment.PGPASSWORD, 'synthetic-test-password')
  assert.equal(environment.PGSSLMODE, undefined)
  assert.equal(environment.NODE_OPTIONS, undefined)
  assert.equal(environment.NODE_ENV, 'test')
  assert.equal(environment.DELIVERY_CODE_SECRET, 'isolated-test-key')
  assert.equal(environment.DELIVERY_CODE_KEY_VERSION, 'test-v1')
  assert.deepEqual(JSON.parse(environment.DELIVERY_CODE_PREVIOUS_KEYS), {
    'test-v0': 'isolated-previous-test-key',
  })
  assert.equal(environment.PHARMA_TEST_EXPECTED_DATABASE, 'pharma_order_test_synthetic_run')
  assert.equal(environment.PHARMA_TEST_RUN_ID, 'synthetic-run-id')
})

test('test database configuration rejects a remote PostgreSQL host', () => {
  assert.throws(
    () => getLocalTestDatabaseConfig({
      PGHOST: 'production.example.invalid',
      PGPORT: '5432',
      PGUSER: 'synthetic-test-user',
      DATABASE_URL: 'postgresql://dev.invalid/development',
    }),
    /require a local PostgreSQL host/,
  )
})

test('database identity mismatch fails before test ownership or mutations are queried', async () => {
  const statements = []
  const pool = {
    async query(statement) {
      statements.push(statement)
      return { rows: [{ database_name: 'pharma_plus' }] }
    },
  }

  await assert.rejects(
    assertTestDatabaseIdentity(pool, 'pharma_order_test_synthetic_run', 'synthetic-run-id'),
    /Refusing test work/,
  )
  assert.equal(statements.length, 1)
  assert.match(statements[0], /current_database\(\)/)
})

test('database identity requires the current test run ownership marker', async () => {
  const pool = {
    async query(statement) {
      if (statement.includes('current_database')) {
        return { rows: [{ database_name: 'pharma_order_test_synthetic_run' }] }
      }
      return { rows: [{ run_id: 'different-run' }] }
    },
  }

  await assert.rejects(
    assertTestDatabaseIdentity(pool, 'pharma_order_test_synthetic_run', 'synthetic-run-id'),
    /not owned by this test run/,
  )
})
