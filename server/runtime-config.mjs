import { isIP } from 'node:net'

export function getApiPort(env = process.env) {
  const port = Number(env.PORT || env.API_PORT || 3001)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.')
  }
  return port
}

export function getClamAvEnabled(env = process.env) {
  if (env.CLAMAV_ENABLED === undefined) return true
  if (env.CLAMAV_ENABLED === 'true') return true
  if (env.CLAMAV_ENABLED === 'false' && env.NODE_ENV !== 'production') return false
  if (env.CLAMAV_ENABLED === 'false') {
    throw new Error('CLAMAV_ENABLED cannot be false in production; uploads must remain malware-scanned.')
  }
  throw new Error('CLAMAV_ENABLED must be exactly "true" or "false".')
}

export function getApiBindHost(env = process.env) {
  const host = env.API_BIND_HOST || (env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1')
  if (env.NODE_ENV === 'production' && !['0.0.0.0', '127.0.0.1'].includes(host)) {
    throw new Error('API_BIND_HOST must be 0.0.0.0 or 127.0.0.1 in production.')
  }
  return host
}

const developmentOrigins = [
  'https://localhost',
  'capacitor://localhost',
  'http://localhost:5173',
  'http://localhost:5174',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5174',
  'http://[::1]:5173',
  'http://[::1]:5174',
]

function parseOrigin(value, production) {
  let url
  try {
    url = new URL(value)
  } catch {
    throw new Error('CORS_ALLOWED_ORIGINS must contain valid origins.')
  }
  const isCapacitorOrigin = value === 'capacitor://localhost' && url.protocol === 'capacitor:' &&
    url.hostname === 'localhost' && !url.username && !url.password &&
    ['', '/'].includes(url.pathname) && !url.search && !url.hash
  if ((!isCapacitorOrigin && (url.origin !== value || url.pathname !== '/' || url.search || url.hash)) ||
      url.username || url.password || (production && !['https:', 'capacitor:'].includes(url.protocol))) {
    throw new Error('CORS_ALLOWED_ORIGINS must contain exact origins without paths or credentials.')
  }
  return value
}

export function getAllowedOrigins(env = process.env) {
  const production = env.NODE_ENV === 'production'
  const configured = env.CORS_ALLOWED_ORIGINS || (
    production && env.RENDER === 'true' && env.RENDER_EXTERNAL_URL
      ? new URL(env.RENDER_EXTERNAL_URL).origin
      : ''
  )
  if (!configured && production) {
    throw new Error('CORS_ALLOWED_ORIGINS must be configured in production.')
  }
  const origins = (configured ? configured.split(',') : developmentOrigins)
    .map((origin) => origin.trim())
    .filter(Boolean)
  if (origins.length === 0 || origins.some((origin) => origin.includes('*'))) {
    throw new Error('CORS_ALLOWED_ORIGINS must contain one or more exact origins; wildcards are not allowed.')
  }
  return new Set(origins.map((origin) => parseOrigin(origin, production)))
}

function isValidProxyCidr(value) {
  const [address, prefix, extra] = value.split('/')
  const family = isIP(address)
  if (!family || extra !== undefined) return false
  if (prefix === undefined) return true
  if (!/^\d+$/.test(prefix)) return false
  const bits = family === 4 ? 32 : 128
  const length = Number(prefix)
  return length > 0 && length <= bits
}

export function getTrustedProxyCidrs(env = process.env) {
  if (env.NODE_ENV !== 'production') return []
  const proxies = (env.TRUSTED_PROXY_CIDRS || '')
    .split(',')
    .map((proxy) => proxy.trim())
    .filter(Boolean)
  if (proxies.length === 0 || proxies.some((proxy) => !isValidProxyCidr(proxy))) {
    throw new Error('TRUSTED_PROXY_CIDRS must list explicit trusted proxy IP addresses or CIDR ranges in production.')
  }
  return proxies
}

export function getTrustedProxySetting(env = process.env) {
  if (env.NODE_ENV === 'production' && env.RENDER === 'true' && !env.TRUSTED_PROXY_CIDRS?.trim()) {
    // Render's web-service ingress is the single trusted proxy hop.
    return 1
  }
  return getTrustedProxyCidrs(env)
}

export function getDatabasePoolOptions(env = process.env, platform = process.platform) {
  if (env.DATABASE_URL) {
    let connection
    try {
      connection = new URL(env.DATABASE_URL)
    } catch {
      throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL.')
    }
    if (!['postgres:', 'postgresql:'].includes(connection.protocol) || !connection.hostname) {
      throw new Error('DATABASE_URL must identify a PostgreSQL host.')
    }
    for (const parameter of ['sslmode', 'sslcert', 'sslkey', 'sslrootcert']) {
      connection.searchParams.delete(parameter)
    }
    return {
      connectionString: connection.toString(),
      ssl: { rejectUnauthorized: true },
    }
  }
  if (env.NODE_ENV === 'production') {
    throw new Error('DATABASE_URL is required when NODE_ENV=production.')
  }
  return {
    host: env.PGHOST || (platform === 'win32' ? '127.0.0.1' : '/tmp'),
    port: Number(env.PGPORT || 5432),
    database: env.PGDATABASE || 'pharma_plus',
    user: env.PGUSER || env.USER || env.USERNAME,
    password: env.PGPASSWORD || undefined,
    ...(env.PHARMA_TEST_EXPECTED_DATABASE ? { connectionTimeoutMillis: 5000 } : {}),
  }
}

export async function assertRuntimeDatabaseIdentity(pool, env = process.env) {
  if (env.NODE_ENV !== 'production') return
  const expectedDatabase = env.DATABASE_EXPECTED_NAME
  const expectedRole = env.DATABASE_EXPECTED_ROLE
  if (!expectedDatabase || !expectedRole) {
    throw new Error('DATABASE_EXPECTED_NAME and DATABASE_EXPECTED_ROLE are required in production.')
  }
  const result = await pool.query('SELECT current_database() AS database_name, current_user AS role_name')
  if (result.rows[0]?.database_name !== expectedDatabase || result.rows[0]?.role_name !== expectedRole) {
    throw new Error('The configured database identity does not match the expected production database and role.')
  }
  if (env.DATABASE_EXPECTED_HOST) {
    let actualHost
    try {
      actualHost = env.DATABASE_URL
        ? new URL(env.DATABASE_URL).hostname
        : env.PGHOST || (process.platform === 'win32' ? '127.0.0.1' : '/tmp')
    } catch {
      throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL.')
    }
    if (actualHost !== env.DATABASE_EXPECTED_HOST) {
      throw new Error('The configured database host does not match the expected production host.')
    }
  }
}

export async function assertApprovedMigrationTarget(pool, env = process.env, platform = process.platform) {
  if (env.DATABASE_MIGRATIONS_APPROVED !== 'true') {
    throw new Error('Set DATABASE_MIGRATIONS_APPROVED=true only after approving this exact database migration target.')
  }
  const expectedDatabase = env.DATABASE_EXPECTED_NAME
  const expectedRole = env.DATABASE_EXPECTED_ROLE
  const expectedHost = env.DATABASE_EXPECTED_HOST
  if (!expectedDatabase || !expectedRole || !expectedHost) {
    throw new Error('DATABASE_EXPECTED_HOST, DATABASE_EXPECTED_NAME, and DATABASE_EXPECTED_ROLE are required for migrations.')
  }

  const connectionString = env.DATABASE_URL_UNPOOLED || env.DATABASE_URL
  let actualHost
  if (connectionString) {
    try {
      const connection = new URL(connectionString)
      if (!['postgres:', 'postgresql:'].includes(connection.protocol) || !connection.hostname) {
        throw new Error()
      }
      actualHost = connection.hostname
    } catch {
      throw new Error('The migration database URL must be a valid PostgreSQL connection URL.')
    }
    if (actualHost.includes('-pooler.')) {
      throw new Error('Database migrations require a direct, unpooled PostgreSQL endpoint.')
    }
    if (env.NODE_ENV === 'production' && !env.DATABASE_URL_UNPOOLED) {
      throw new Error('DATABASE_URL_UNPOOLED is required for production schema changes.')
    }
  } else {
    actualHost = env.PGHOST || (platform === 'win32' ? '127.0.0.1' : '/tmp')
  }
  if (actualHost !== expectedHost) {
    throw new Error('The migration database host does not match DATABASE_EXPECTED_HOST.')
  }

  const identity = await pool.query(
    'SELECT current_database() AS database_name, current_user AS role_name',
  )
  if (identity.rows[0]?.database_name !== expectedDatabase ||
      identity.rows[0]?.role_name !== expectedRole) {
    throw new Error('The connected migration database does not match the explicitly approved identity.')
  }
}

export function safeErrorDetails(error) {
  const diagnosticFields = ['schema', 'table', 'column', 'constraint']
  return {
    name: typeof error?.name === 'string' ? error.name : 'Error',
    ...(typeof error?.code === 'string' ? { code: error.code } : {}),
    ...(Number.isInteger(error?.status) ? { status: error.status } : {}),
    ...(typeof error?.migrationVersion === 'string' && /^[a-z0-9][a-z0-9-]{0,99}$/.test(error.migrationVersion)
      ? { migrationVersion: error.migrationVersion }
      : {}),
    ...Object.fromEntries(diagnosticFields
      .filter((field) => typeof error?.[field] === 'string')
      .map((field) => [field, error[field].slice(0, 128)])),
  }
}
