import pg from 'pg'
import { applyVersionedMigrations } from './database-migrations.mjs'
import {
  assertApprovedMigrationTarget,
  getDatabasePoolOptions,
  safeErrorDetails,
} from './runtime-config.mjs'

const migrationConnectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL
const pool = new pg.Pool(getDatabasePoolOptions({
  ...process.env,
  DATABASE_URL: migrationConnectionString,
}))

try {
  await assertApprovedMigrationTarget(pool)
  const result = await applyVersionedMigrations(pool)
  console.log(JSON.stringify({
    message: 'Pharma Plus database migrations completed.',
    applied: result.applied,
    currentVersion: result.currentVersion,
  }))
} catch (error) {
  console.error('Could not apply the Pharma Plus database migrations:', safeErrorDetails(error))
  process.exitCode = 1
} finally {
  await pool.end()
}
