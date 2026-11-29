function isLocalDatabaseHost(host) {
  return host === '/tmp' || host === 'localhost' || host === '127.0.0.1' || host === '::1'
}

export function getLocalTestDatabaseConfig(env = process.env, platform = process.platform) {
  const host = env.PGHOST || (platform === 'win32' ? '127.0.0.1' : '/tmp')
  if (!isLocalDatabaseHost(host)) {
    throw new Error('Order integration tests require a local PostgreSQL host.')
  }

  const port = Number(env.PGPORT || 5432)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PGPORT must be a valid local PostgreSQL port for order integration tests.')
  }

  const user = env.PGUSER || env.USER || env.USERNAME
  if (!user) {
    throw new Error('PGUSER or the current operating-system user is required for order integration tests.')
  }

  return {
    host,
    port,
    user,
    ...(env.PGPASSWORD ? { password: env.PGPASSWORD } : {}),
  }
}

export function createTestApiEnvironment(parentEnv, {
  databaseName,
  runId,
  apiPort,
  databaseConfig,
  deliveryCodeSecret,
  deliveryCodeKeyVersion,
  deliveryCodePreviousKeys = {},
}) {
  if (!/^pharma_order_test_[a-z0-9_]+$/.test(databaseName)) {
    throw new Error('Refusing to start the order API with a non-disposable database name.')
  }
  if (!runId || !Number.isInteger(apiPort) || apiPort < 1 || apiPort > 65535) {
    throw new Error('A test run ID and valid dedicated API port are required.')
  }
  if (!databaseConfig || !isLocalDatabaseHost(databaseConfig.host)) {
    throw new Error('Order integration tests require an explicit local PostgreSQL configuration.')
  }

  const childEnv = {}
  for (const [key, value] of Object.entries(parentEnv)) {
    if (
      key.startsWith('DATABASE_URL')
      || key.startsWith('PG')
      || key.startsWith('DELIVERY_CODE_')
      || key.startsWith('PHARMA_TEST_')
      || key === 'NODE_OPTIONS'
    ) {
      continue
    }
    childEnv[key] = value
  }

  childEnv.NODE_ENV = 'test'
  childEnv.PGHOST = databaseConfig.host
  childEnv.PGPORT = String(databaseConfig.port)
  childEnv.PGDATABASE = databaseName
  childEnv.PGUSER = databaseConfig.user
  if (databaseConfig.password) childEnv.PGPASSWORD = databaseConfig.password
  childEnv.API_PORT = String(apiPort)
  childEnv.MOBILE_LAN = '0'
  childEnv.DELIVERY_CODE_SECRET = deliveryCodeSecret
  childEnv.DELIVERY_CODE_KEY_VERSION = deliveryCodeKeyVersion
  childEnv.DELIVERY_CODE_PREVIOUS_KEYS = JSON.stringify(deliveryCodePreviousKeys)
  childEnv.PHARMA_TEST_EXPECTED_DATABASE = databaseName
  childEnv.PHARMA_TEST_RUN_ID = runId
  return childEnv
}

export async function assertTestDatabaseIdentity(pool, databaseName, runId) {
  if (!databaseName || !runId) {
    throw new Error('The expected disposable database and test run ID are required.')
  }

  const identity = await pool.query('SELECT current_database() AS database_name')
  const actualDatabaseName = identity.rows[0]?.database_name
  if (actualDatabaseName !== databaseName) {
    throw new Error(`Refusing test work: expected disposable database "${databaseName}", connected to "${actualDatabaseName}".`)
  }

  const ownership = await pool.query(
    `SELECT run_id
     FROM pharma_test_run_guard
     WHERE singleton = true`,
  )
  if (ownership.rows.length !== 1 || ownership.rows[0].run_id !== runId) {
    throw new Error(`Refusing test work: database "${databaseName}" is not owned by this test run.`)
  }
}
