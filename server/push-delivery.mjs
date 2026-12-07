import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { connect as connectHttp2 } from 'node:http2'
import { importPKCS8, SignJWT } from 'jose'
import { safeErrorDetails } from './runtime-config.mjs'

const retryDelaysMs = [30_000, 120_000, 600_000, 1_800_000]
const genericPushTitle = 'Pharma Plus'
const genericPushBody = 'You have a new update. Sign in to view it.'
let workerTimer = null
let workerRunning = false
let firebaseMessagingPromise = null
let apnsKeyPromise = null
let apnsJwtCache = null

function logBackgroundFailure(operation, error) {
  console.error('Pharma Plus background operation failed:', {
    operation,
    ...safeErrorDetails(error),
  })
}

function pushError(code, status = 503, invalidToken = false) {
  const error = new Error(code)
  error.code = code
  error.status = status
  error.invalidToken = invalidToken
  return error
}

function pushTokenEncryptionKey() {
  const encoded = process.env.PUSH_TOKEN_ENCRYPTION_KEY || ''
  if (!/^[\da-f]{64}$/i.test(encoded)) {
    throw pushError('push_token_encryption_not_configured')
  }
  return Buffer.from(encoded, 'hex')
}

export function isPushTokenEncryptionConfigured() {
  return /^[\da-f]{64}$/i.test(process.env.PUSH_TOKEN_ENCRYPTION_KEY || '')
}

export function encryptPushToken(token) {
  const nonce = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', pushTokenEncryptionKey(), nonce)
  const ciphertext = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()])
  return {
    ciphertext: ciphertext.toString('base64'),
    nonce: nonce.toString('hex'),
    authTag: cipher.getAuthTag().toString('hex'),
  }
}

export function decryptPushToken(device) {
  const decipher = createDecipheriv(
    'aes-256-gcm',
    pushTokenEncryptionKey(),
    Buffer.from(device.token_nonce, 'hex'),
  )
  decipher.setAuthTag(Buffer.from(device.token_auth_tag, 'hex'))
  return Buffer.concat([
    decipher.update(Buffer.from(device.token_ciphertext, 'base64')),
    decipher.final(),
  ]).toString('utf8')
}

export function pushProviderConfigured(platform) {
  if (!isPushTokenEncryptionConfigured()) return false
  if (platform === 'android') {
    try {
      const credentials = JSON.parse(process.env.FCM_SERVICE_ACCOUNT_JSON || '')
      return typeof credentials.project_id === 'string' &&
        typeof credentials.client_email === 'string' &&
        typeof credentials.private_key === 'string'
    } catch {
      return false
    }
  }
  return platform === 'ios' &&
    Boolean(process.env.APNS_TEAM_ID && process.env.APNS_KEY_ID &&
      process.env.APNS_BUNDLE_ID && process.env.APNS_PRIVATE_KEY)
}

async function getFirebaseMessaging() {
  if (!pushProviderConfigured('android')) throw pushError('fcm_provider_not_configured')
  if (!firebaseMessagingPromise) {
    firebaseMessagingPromise = (async () => {
      const [{ cert, getApps, initializeApp }, { getMessaging }] = await Promise.all([
        import('firebase-admin/app'),
        import('firebase-admin/messaging'),
      ])
      const serviceAccount = JSON.parse(process.env.FCM_SERVICE_ACCOUNT_JSON)
      const name = 'pharma-plus-push'
      const app = getApps().find((item) => item.name === name) ??
        initializeApp({ credential: cert(serviceAccount), projectId: serviceAccount.project_id }, name)
      return getMessaging(app)
    })().catch((error) => {
      firebaseMessagingPromise = null
      throw error
    })
  }
  return firebaseMessagingPromise
}

async function sendFcm(deviceToken, notificationId) {
  const messaging = await getFirebaseMessaging()
  try {
    await messaging.send({
      token: deviceToken,
      notification: { title: genericPushTitle, body: genericPushBody },
      data: { notificationId: String(notificationId) },
      android: { priority: 'high' },
    })
  } catch (error) {
    const code = typeof error.code === 'string' ? error.code : 'fcm_delivery_failed'
    const invalidToken = code === 'messaging/registration-token-not-registered' ||
      code === 'messaging/invalid-registration-token'
    throw pushError(code.replace(/[^a-zA-Z0-9_/-]/g, '_').slice(0, 100), 502, invalidToken)
  }
}

async function getApnsJwt() {
  const teamId = process.env.APNS_TEAM_ID || ''
  const keyId = process.env.APNS_KEY_ID || ''
  const pem = (process.env.APNS_PRIVATE_KEY || '').replace(/\\n/g, '\n')
  if (!teamId || !keyId || !process.env.APNS_BUNDLE_ID || !pem) {
    throw pushError('apns_provider_not_configured')
  }
  const cacheKey = createHash('sha256').update(`${teamId}:${keyId}:${pem}`).digest('hex')
  if (!apnsKeyPromise || apnsJwtCache?.cacheKey !== cacheKey) {
    apnsKeyPromise = importPKCS8(pem, 'ES256').catch((error) => {
      apnsKeyPromise = null
      throw error
    })
    apnsJwtCache = null
  }
  const key = await apnsKeyPromise
  if (apnsJwtCache?.cacheKey === cacheKey && apnsJwtCache.expiresAt > Date.now()) {
    return apnsJwtCache.token
  }
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: 'ES256', kid: keyId })
    .setIssuer(teamId)
    .setIssuedAt()
    .sign(key)
  apnsJwtCache = { cacheKey, token, expiresAt: Date.now() + 45 * 60 * 1000 }
  return token
}

async function sendApns(deviceToken, notificationId) {
  const authorization = await getApnsJwt()
  const host = process.env.APNS_USE_SANDBOX === 'true'
    ? 'https://api.sandbox.push.apple.com'
    : 'https://api.push.apple.com'
  const session = connectHttp2(host)
  const payload = JSON.stringify({
    aps: {
      alert: { title: genericPushTitle, body: genericPushBody },
      sound: 'default',
    },
    notificationId: String(notificationId),
  })
  await new Promise((resolve, reject) => {
    let responseStatus = 0
    let responseBody = ''
    let settled = false
    const finish = (error) => {
      if (settled) return
      settled = true
      clearTimeout(timeout)
      session.close()
      if (error) reject(error)
      else if (responseStatus >= 200 && responseStatus < 300) resolve()
      else {
        let providerReason = `apns_http_${responseStatus || 502}`
        try {
          const parsed = JSON.parse(responseBody)
          if (typeof parsed.reason === 'string' && /^[A-Za-z0-9_]{1,60}$/.test(parsed.reason)) {
            providerReason = `apns_${parsed.reason.toLowerCase()}`
          }
        } catch {
          responseBody = ''
        }
        const invalidToken = responseStatus === 410 ||
          ['apns_baddevicetoken', 'apns_unregistered'].includes(providerReason)
        reject(pushError(providerReason, 502, invalidToken))
      }
    }
    const timeout = setTimeout(() => finish(pushError('apns_request_timeout', 504)), 10_000)
    session.once('error', () => finish(pushError('apns_connection_failed', 502)))
    const stream = session.request({
      ':method': 'POST',
      ':path': `/3/device/${deviceToken}`,
      'apns-topic': process.env.APNS_BUNDLE_ID,
      'apns-push-type': 'alert',
      'apns-priority': '10',
      authorization: `bearer ${authorization}`,
      'content-type': 'application/json',
      'content-length': Buffer.byteLength(payload),
    })
    stream.on('response', (headers) => {
      responseStatus = Number(headers[':status'] ?? 0)
    })
    stream.on('data', (chunk) => {
      if (responseBody.length < 2048) responseBody += chunk.toString('utf8').slice(0, 2048 - responseBody.length)
    })
    stream.once('end', () => finish())
    stream.once('error', () => finish(pushError('apns_request_failed', 502)))
    stream.end(payload)
  })
}

async function sendPush(platform, token, notificationId) {
  if (!pushProviderConfigured(platform)) throw pushError(`${platform}_provider_not_configured`)
  if (platform === 'android') return sendFcm(token, notificationId)
  if (platform === 'ios') return sendApns(token, notificationId)
  throw pushError('unsupported_push_platform', 400)
}

async function claimPendingDeliveries(pool) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query(
      `UPDATE push_delivery_queue
       SET status = 'failed', next_attempt_at = now(),
         last_error_code = 'delivery_worker_recovered', updated_at = now()
       WHERE status = 'sending' AND updated_at < now() - interval '2 minutes'`,
    )
    const configuredPlatforms = ['android', 'ios'].filter(pushProviderConfigured)
    const selected = await client.query(
      `SELECT q.id, q.notification_id AS "notificationId",
         q.push_device_id AS "pushDeviceId", q.attempts,
         d.platform, d.token_ciphertext, d.token_nonce, d.token_auth_tag,
         d.is_active AS "deviceActive"
       FROM push_delivery_queue q
       JOIN push_devices d ON d.id = q.push_device_id
       WHERE q.status IN ('pending', 'failed', 'blocked')
         AND q.next_attempt_at <= now()
         AND q.attempts < $1
         AND (q.status <> 'blocked' OR d.platform = ANY($2::text[]))
       ORDER BY q.next_attempt_at, q.id
       LIMIT 25
       FOR UPDATE OF q SKIP LOCKED`,
      [retryDelaysMs.length + 1, configuredPlatforms],
    )
    const ready = []
    for (const delivery of selected.rows) {
      if (!delivery.deviceActive) {
        await client.query(
          `UPDATE push_delivery_queue SET status = 'invalid_token',
             last_error_code = 'device_inactive', updated_at = now()
           WHERE id = $1`,
          [delivery.id],
        )
        continue
      }
      if (!pushProviderConfigured(delivery.platform)) {
        await client.query(
          `UPDATE push_delivery_queue SET status = 'blocked',
             last_error_code = $2, updated_at = now()
           WHERE id = $1`,
          [delivery.id, isPushTokenEncryptionConfigured()
            ? `${delivery.platform}_provider_not_configured`
            : 'push_token_encryption_not_configured'],
        )
        continue
      }
      await client.query(
        `UPDATE push_delivery_queue SET status = 'sending', attempts = attempts + 1,
           last_error_code = NULL, updated_at = now()
         WHERE id = $1`,
        [delivery.id],
      )
      ready.push(delivery)
    }
    await client.query('COMMIT')
    return ready
  } catch (error) {
    try {
      await client.query('ROLLBACK')
    } catch (rollbackError) {
      logBackgroundFailure('push_claim_rollback', rollbackError)
    }
    throw error
  } finally {
    client.release()
  }
}

async function recordDeliveryResult(pool, delivery, error) {
  if (!error) {
    await pool.query(
      `UPDATE push_delivery_queue
       SET status = 'sent', sent_at = now(), updated_at = now(), last_error_code = NULL
       WHERE id = $1 AND status = 'sending'`,
      [delivery.id],
    )
    return
  }
  if (error.invalidToken) {
    await pool.query(
      `UPDATE push_devices SET is_active = false, invalidated_at = now(), updated_at = now()
       WHERE id = $1`,
      [delivery.pushDeviceId],
    )
  }
  const attempts = delivery.attempts + 1
  const status = error.invalidToken ? 'invalid_token' : 'failed'
  const nextDelay = retryDelaysMs[Math.min(attempts - 1, retryDelaysMs.length - 1)]
  await pool.query(
    `UPDATE push_delivery_queue
     SET status = $2, last_error_code = $3,
       next_attempt_at = now() + ($4::bigint * interval '1 millisecond'),
       updated_at = now()
     WHERE id = $1 AND status = 'sending'`,
    [delivery.id, status, String(error.code || 'push_delivery_failed').slice(0, 100), nextDelay],
  )
}

export async function drainPushDeliveryQueue(pool) {
  if (workerRunning) return
  workerRunning = true
  try {
    const deliveries = await claimPendingDeliveries(pool)
    await Promise.all(deliveries.map(async (delivery) => {
      try {
        const token = decryptPushToken(delivery)
        await sendPush(delivery.platform, token, delivery.notificationId)
        await recordDeliveryResult(pool, delivery, null)
      } catch (error) {
        try {
          await recordDeliveryResult(pool, delivery, error)
        } catch (recordError) {
          logBackgroundFailure('push_record_result', recordError)
        }
        if (error.code !== 'push_token_encryption_not_configured' &&
            !String(error.code || '').endsWith('_provider_not_configured')) {
          logBackgroundFailure('push_delivery', error)
        }
      }
    }))
  } catch (error) {
    logBackgroundFailure('push_queue', error)
  } finally {
    workerRunning = false
  }
}

export function startPushDeliveryWorker(pool) {
  if (workerTimer) return () => clearInterval(workerTimer)
  workerTimer = setInterval(() => void drainPushDeliveryQueue(pool), 15_000)
  workerTimer.unref()
  void drainPushDeliveryQueue(pool)
  return () => {
    if (workerTimer) clearInterval(workerTimer)
    workerTimer = null
  }
}
