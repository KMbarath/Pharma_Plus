import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  assertRuntimeDatabaseIdentity,
  getApiBindHost,
  getApiPort,
  getAllowedOrigins,
  getDatabasePoolOptions,
  getTrustedProxyCidrs,
  safeErrorDetails,
} from './runtime-config.mjs'

test('Render PORT takes precedence and server binds to the public container interface', () => {
  assert.equal(getApiPort({ PORT: '10000', API_PORT: '3001' }), 10000)
  assert.equal(getApiPort({ API_PORT: '3100' }), 3100)
  assert.equal(getApiPort({}), 3001)
  assert.equal(getApiBindHost({ NODE_ENV: 'production' }), '0.0.0.0')
  assert.equal(getApiBindHost({ NODE_ENV: 'development' }), '127.0.0.1')
  assert.throws(() => getApiBindHost({ NODE_ENV: 'production', API_BIND_HOST: '127.0.0.1' }), /0\.0\.0\.0/)
  assert.throws(() => getApiPort({ PORT: '65536' }), /between 1 and 65535/)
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

test('safe error details omit messages and arbitrary error properties', () => {
  assert.deepEqual(safeErrorDetails(Object.assign(new Error('secret-bearing message'), {
    code: 'ECONNRESET',
    password: 'should-not-be-logged',
  })), { name: 'Error', code: 'ECONNRESET' })
})
