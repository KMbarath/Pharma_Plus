import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { getDatabasePoolOptions, safeErrorDetails } from './runtime-config.mjs'

const migrationPath = fileURLToPath(
  new URL('../database/migrations/2026-12-05-database-schema-compatibility.sql', import.meta.url),
)
const migration = await readFile(migrationPath, 'utf8')
const expectedDatabase = process.env.DATABASE_EXPECTED_NAME
const expectedRole = process.env.DATABASE_EXPECTED_ROLE
const migrationConnectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL

if (!expectedDatabase || !expectedRole) {
  throw new Error('DATABASE_EXPECTED_NAME and DATABASE_EXPECTED_ROLE are required for this migration.')
}
if (process.env.NODE_ENV === 'production' && !process.env.DATABASE_URL_UNPOOLED) {
  throw new Error('DATABASE_URL_UNPOOLED is required for production schema changes.')
}
if (process.env.NODE_ENV === 'production' && migrationConnectionString) {
  let migrationHost
  try {
    migrationHost = new URL(migrationConnectionString).hostname
  } catch {
    throw new Error('DATABASE_URL_UNPOOLED must be a valid PostgreSQL connection URL.')
  }
  if (migrationHost.includes('-pooler.')) {
    throw new Error('Production schema changes require a direct, unpooled database endpoint.')
  }
}

const pool = new pg.Pool(getDatabasePoolOptions({
  ...process.env,
  DATABASE_URL: migrationConnectionString,
}))
let client

try {
  client = await pool.connect()
  const identity = await client.query(
    'SELECT current_database() AS database_name, current_user AS role_name',
  )
  if (identity.rows[0]?.database_name !== expectedDatabase ||
      identity.rows[0]?.role_name !== expectedRole) {
    throw new Error('The connected database identity does not match the explicitly expected database and role.')
  }

  await client.query('BEGIN')
  await client.query(migration)
  await client.query('COMMIT')
  console.log('Database schema compatibility migration completed.')
} catch (error) {
  if (client) {
    try {
      await client.query('ROLLBACK')
    } catch (rollbackError) {
      console.error('Could not roll back the database schema compatibility migration:', safeErrorDetails(rollbackError))
    }
  }
  console.error('Could not apply the database schema compatibility migration:', safeErrorDetails(error))
  process.exitCode = 1
} finally {
  client?.release()
  await pool.end()
}
