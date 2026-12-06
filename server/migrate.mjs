import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { assertRuntimeDatabaseIdentity, getDatabasePoolOptions, safeErrorDetails } from './runtime-config.mjs'

const schemaPath = fileURLToPath(new URL('../database/schema.sql', import.meta.url))
const schema = await readFile(schemaPath, 'utf8')
const ownerUpgradeMigrationPath = fileURLToPath(
  new URL('../database/migrations/2026-12-06-owner-catalogue-push.sql', import.meta.url),
)
const ownerUpgradeMigration = await readFile(ownerUpgradeMigrationPath, 'utf8')
const medicineCatalogueMigrationPath = fileURLToPath(
  new URL('../database/migrations/2026-12-07-medicine-catalogue-details.sql', import.meta.url),
)
const medicineCatalogueMigration = await readFile(medicineCatalogueMigrationPath, 'utf8')
const production = process.env.NODE_ENV === 'production'
const migrationConnectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL
if (production && !process.env.DATABASE_URL_UNPOOLED) {
  throw new Error('DATABASE_URL_UNPOOLED is required for production schema changes.')
}
if (production && migrationConnectionString) {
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

try {
  await assertRuntimeDatabaseIdentity(pool)
  await pool.query(schema)
  await pool.query(ownerUpgradeMigration)
  await pool.query(medicineCatalogueMigration)
  console.log('Pharma Plus database schema is ready.')
} catch (error) {
  console.error('Could not apply the Pharma Plus database schema:', safeErrorDetails(error))
  process.exitCode = 1
} finally {
  await pool.end()
}
