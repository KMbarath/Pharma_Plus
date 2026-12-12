import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  assertApprovedMigrationTarget,
  assertRuntimeDatabaseIdentity,
  getApiBindHost,
  getApiPort,
  getAllowedOrigins,
  getClamAvEnabled,
  getDatabasePoolOptions,
  getTrustedProxyCidrs,
  getTrustedProxySetting,
  safeErrorDetails,
} from './runtime-config.mjs'

test('Render PORT takes precedence and server binds to the public container interface', () => {
  assert.equal(getApiPort({ PORT: '10000', API_PORT: '3001' }), 10000)
  assert.equal(getApiPort({ API_PORT: '3100' }), 3100)
  assert.equal(getApiPort({}), 3001)
  assert.equal(getApiBindHost({ NODE_ENV: 'production' }), '0.0.0.0')
  assert.equal(getApiBindHost({ NODE_ENV: 'production', API_BIND_HOST: '127.0.0.1' }), '127.0.0.1')
  assert.equal(getApiBindHost({ NODE_ENV: 'development' }), '127.0.0.1')
  assert.throws(() => getApiBindHost({ NODE_ENV: 'production', API_BIND_HOST: '192.168.1.10' }), /0\.0\.0\.0 or 127\.0\.0\.1/)
  assert.throws(() => getApiPort({ PORT: '65536' }), /between 1 and 65535/)
})

test('ClamAV is mandatory in production and accepts only explicit boolean settings', () => {
  assert.equal(getClamAvEnabled({ NODE_ENV: 'production' }), true)
  assert.equal(getClamAvEnabled({ NODE_ENV: 'development' }), true)
  assert.throws(
    () => getClamAvEnabled({ NODE_ENV: 'production', CLAMAV_ENABLED: 'false' }),
    /cannot be false in production/,
  )
  assert.equal(getClamAvEnabled({ NODE_ENV: 'production', CLAMAV_ENABLED: 'true' }), true)
  assert.throws(
    () => getClamAvEnabled({ NODE_ENV: 'production', CLAMAV_ENABLED: '0' }),
    /exactly "true" or "false"/,
  )
})

test('production CORS requires explicit exact HTTPS origins', () => {
  assert.throws(() => getAllowedOrigins({ NODE_ENV: 'production' }), /CORS_ALLOWED_ORIGINS/)
  assert.throws(
    () => getAllowedOrigins({ NODE_ENV: 'production', CORS_ALLOWED_ORIGINS: '*' }),
    /wildcards/,
  )
  assert.throws(
    () => getAllowedOrigins({ NODE_ENV: 'production', CORS_ALLOWED_ORIGINS: 'https://example.com/path' }),
    /exact origins/,
  )
  assert.deepEqual(
    [...getAllowedOrigins({
      NODE_ENV: 'production',
      CORS_ALLOWED_ORIGINS: 'https://pharmaplus.example,capacitor://localhost',
    })],
    ['https://pharmaplus.example', 'capacitor://localhost'],
  )
  assert.deepEqual(
    [...getAllowedOrigins({
      NODE_ENV: 'production',
      RENDER: 'true',
      RENDER_EXTERNAL_URL: 'https://pharmaplus-staging.onrender.com',
    })],
    ['https://pharmaplus-staging.onrender.com'],
  )
  assert.throws(
    () => getAllowedOrigins({
      NODE_ENV: 'production',
      RENDER: 'true',
      RENDER_EXTERNAL_URL: 'http://pharmaplus-staging.onrender.com',
    }),
    /exact origins/,
  )
})

test('development CORS allows IPv6 localhost Vite origins', () => {
  const origins = getAllowedOrigins({ NODE_ENV: 'development' })
  assert.equal(origins.has('http://[::1]:5173'), true)
  assert.equal(origins.has('http://[::1]:5174'), true)
})

test('proxy trust accepts explicit addresses and rejects broad or malformed ranges', () => {
  assert.deepEqual(getTrustedProxyCidrs({ NODE_ENV: 'development' }), [])
  assert.throws(() => getTrustedProxyCidrs({ NODE_ENV: 'production' }), /TRUSTED_PROXY_CIDRS/)
  assert.throws(
    () => getTrustedProxyCidrs({ NODE_ENV: 'production', TRUSTED_PROXY_CIDRS: '0.0.0.0/0' }),
    /explicit trusted proxy/,
  )
  assert.deepEqual(
    getTrustedProxyCidrs({ NODE_ENV: 'production', TRUSTED_PROXY_CIDRS: '10.0.0.2,2001:db8::/48' }),
    ['10.0.0.2', '2001:db8::/48'],
  )
  assert.equal(getTrustedProxySetting({ NODE_ENV: 'production', RENDER: 'true' }), 1)
  assert.deepEqual(
    getTrustedProxySetting({ NODE_ENV: 'production', RENDER: 'true', TRUSTED_PROXY_CIDRS: '10.0.0.2' }),
    ['10.0.0.2'],
  )
  assert.throws(() => getTrustedProxySetting({ NODE_ENV: 'production' }), /TRUSTED_PROXY_CIDRS/)
})

test('database URLs always use certificate verification and ignore URL TLS overrides', () => {
  const options = getDatabasePoolOptions({
    DATABASE_URL: 'postgresql://test-user:test-password@db.example/pharma?sslmode=disable&channel_binding=require',
  })
  assert.deepEqual(options.ssl, { rejectUnauthorized: true })
  assert.equal(options.connectionString.includes('test-password'), true)
  assert.equal(options.connectionString.includes('sslmode'), false)
  assert.equal(options.connectionString.includes('channel_binding=require'), true)
  assert.throws(() => getDatabasePoolOptions({ DATABASE_URL: 'not-a-url' }), /valid PostgreSQL/)
  assert.throws(() => getDatabasePoolOptions({ NODE_ENV: 'production' }), /DATABASE_URL is required/)
})

test('production database identity must match the configured database and role', async () => {
  await assert.rejects(
    assertRuntimeDatabaseIdentity({ query: async () => ({ rows: [{ database_name: 'pharmaplus', role_name: 'wrong' }] }) }, {
      NODE_ENV: 'production',
      DATABASE_EXPECTED_NAME: 'pharmaplus',
      DATABASE_EXPECTED_ROLE: 'pharmaplus_owner',
    }),
    /does not match/,
  )
  await assert.rejects(
    assertRuntimeDatabaseIdentity({ query: async () => ({ rows: [] }) }, { NODE_ENV: 'production' }),
    /DATABASE_EXPECTED_NAME/,
  )
  await assert.doesNotReject(
    assertRuntimeDatabaseIdentity({ query: async () => ({ rows: [{ database_name: 'pharmaplus', role_name: 'pharmaplus_owner' }] }) }, {
      NODE_ENV: 'production',
      DATABASE_EXPECTED_NAME: 'pharmaplus',
      DATABASE_EXPECTED_ROLE: 'pharmaplus_owner',
    }),
  )
})

test('database migrations require explicit approval and an exact direct database target', async () => {
  const expected = {
    DATABASE_MIGRATIONS_APPROVED: 'true',
    DATABASE_EXPECTED_HOST: 'localhost',
    DATABASE_EXPECTED_NAME: 'pharma_test',
    DATABASE_EXPECTED_ROLE: 'test_owner',
    DATABASE_URL: 'postgresql://test_owner:secret@localhost/pharma_test',
  }
  const pool = {
    query: async () => ({ rows: [{ database_name: 'pharma_test', role_name: 'test_owner' }] }),
  }
  await assert.rejects(
    assertApprovedMigrationTarget(pool, { ...expected, DATABASE_MIGRATIONS_APPROVED: 'false' }),
    /DATABASE_MIGRATIONS_APPROVED=true/,
  )
  await assert.rejects(
    assertApprovedMigrationTarget(pool, { ...expected, DATABASE_EXPECTED_HOST: 'other-host' }),
    /does not match DATABASE_EXPECTED_HOST/,
  )
  await assert.rejects(
    assertApprovedMigrationTarget(pool, {
      ...expected,
      DATABASE_URL: 'postgresql://test_owner:secret@localhost-pooler.example/pharma_test',
    }),
    /direct, unpooled/,
  )
  await assert.rejects(
    assertApprovedMigrationTarget({
      query: async () => ({ rows: [{ database_name: 'wrong_db', role_name: 'test_owner' }] }),
    }, expected),
    /explicitly approved identity/,
  )
  await assert.doesNotReject(assertApprovedMigrationTarget(pool, expected))
})

test('safe error details omit messages and arbitrary error properties', () => {
  assert.deepEqual(safeErrorDetails(Object.assign(new Error('secret-bearing message'), {
    code: 'ECONNRESET',
    migrationVersion: '2026-12-06-owner-catalogue-push',
    schema: 'public',
    table: 'customer_settings',
    column: 'stock_alerts_enabled',
    password: 'should-not-be-logged',
  })), {
    name: 'Error',
    code: 'ECONNRESET',
    migrationVersion: '2026-12-06-owner-catalogue-push',
    schema: 'public',
    table: 'customer_settings',
    column: 'stock_alerts_enabled',
  })
})
