import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto'
import express from 'express'
import pg from 'pg'
import cors from 'cors'
import { createServer as createHttpsServer } from 'node:https'
import { mkdir, readFile, realpath, unlink, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import multer from 'multer'
import { createObjectStorage } from './object-storage.mjs'
import { canTransitionOrderStatus, isOrderStatus } from './order-status.mjs'
import { processMedicineAlerts } from './medicine-alerts.mjs'
import { isValidReminderDate } from './reminder-date.mjs'
import { isValidIndianMobileNumber } from './mobile-number.mjs'
import {
  validateMedicineEnquiryImage,
  validateMedicineEnquiryMessage,
} from './medicine-enquiries.mjs'
import {
  createDeliveryCodeVerifier,
  deriveDeliveryCode,
  loadDeliveryCodeKeyRing,
  verifyDeliveryCode,
} from './delivery-code.mjs'
import { assertTestDatabaseIdentity } from './order-test-isolation.mjs'
import { hasCompletePharmacyVerification } from './pharmacy-approval.mjs'
import { createMedicineCatalogueRouter } from './medicine-catalogue-api.mjs'
import {
  encryptPushToken,
  isPushTokenEncryptionConfigured,
  startPushDeliveryWorker,
} from './push-delivery.mjs'
import {
  assertDatabaseSchemaReady,
  DatabaseSchemaNotReadyError,
  databaseMigrations,
} from './database-migrations.mjs'
import {
  assertRuntimeDatabaseIdentity,
  getApiBindHost,
  getApiPort,
  getAllowedOrigins,
  getClamAvEnabled,
  getDatabasePoolOptions,
  getTrustedProxySetting,
  safeErrorDetails,
} from './runtime-config.mjs'

const app = express()
const port = getApiPort()
const signupTermsVersion = '2026-12-14-v3'
const apiBindHost = getApiBindHost()
const mobilePort = Number(process.env.MOBILE_API_PORT || 3002)
const mobileApiBindHost = process.env.MOBILE_API_BIND_HOST || '0.0.0.0'
const mobileLanEnabled = process.env.MOBILE_LAN === '1'
const apiContract = JSON.parse(await readFile(new URL('./api-contract.json', import.meta.url), 'utf8'))
if (typeof apiContract.version !== 'string' || !apiContract.version) {
  throw new Error('The API contract version is missing or invalid.')
}
const apiContractVersion = apiContract.version
const logTestStartup = (stage) => {
  if (process.env.PHARMA_TEST_RUN_ID) console.log(`[order-test-api] ${stage}`)
}
const projectRoot = fileURLToPath(new URL('../', import.meta.url))
const prescriptionStorageDir = resolve(
  process.env.PRESCRIPTION_STORAGE_DIR || join(homedir(), '.pharma-plus', 'private-prescriptions'),
)
const forbiddenPrescriptionDirs = [projectRoot]
const prescriptionStorageKey = process.env.PRESCRIPTION_STORAGE_KEY || ''
const pharmacyVerificationStorageKey = process.env.PHARMACY_VERIFICATION_STORAGE_KEY || ''
const clamScanPath = process.env.CLAMSCAN_PATH || 'clamscan'
const clamAvEnabled = getClamAvEnabled()
logTestStartup('module initialization started')
logTestStartup('loading delivery-code keys')
const deliveryCodeKeyRing = await loadDeliveryCodeKeyRing()
logTestStartup('delivery-code keys loaded')
const productImageDirectory = resolve(
  process.env.PRODUCT_IMAGE_STORAGE_DIR || fileURLToPath(new URL('../uploads/products/', import.meta.url)),
)
const allowedOrigins = getAllowedOrigins()
const trustedProxySetting = getTrustedProxySetting()
const objectStorage = createObjectStorage()
const authSessions = new Map()
const checkoutQuotes = new Map()
if (process.env.NODE_ENV === 'production' && !objectStorage) {
  throw new Error('Configured private S3-compatible object storage is required in production.')
}

if (process.env.NODE_ENV === 'production' && mobileLanEnabled) {
  throw new Error('MOBILE_LAN is for local development and cannot be enabled in production.')
}

if (!clamAvEnabled) {
  console.warn('ClamAV scanning is disabled; uploads that require malware screening will be rejected.')
}

app.set('trust proxy', trustedProxySetting)
const pool = new pg.Pool(getDatabasePoolOptions())
pool.on('error', (error) => console.error('Unexpected database pool client error:', safeErrorDetails(error)))
let databaseSchemaReadyAtStartup = false
const liveNotificationStreams = new Set()
let notificationListenerClient = null
let notificationListenerReconnectTimer = null

const prescriptionUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 2, parts: 3, fieldSize: 8192 },
})
const medicineEnquiryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 2, parts: 3, fieldSize: 8192 },
})
const upiQrUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 1024 * 1024, files: 1, fields: 0, parts: 1 },
})
const subscriptionPaymentProofUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024, files: 1, fields: 0, parts: 1 },
})
const pharmacyEvidenceUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 5, parts: 6, fieldSize: 1024 },
})
const medicineCatalogueUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 4, parts: 5, fieldSize: 1024 },
})

function pharmacyEvidenceEncryptionKey() {
  if (!/^[\da-f]{64}$/i.test(pharmacyVerificationStorageKey)) {
    const error = new Error('Pharmacy verification evidence encryption is not configured.')
    error.status = 503
    throw error
  }
  return Buffer.from(pharmacyVerificationStorageKey, 'hex')
}

function pharmacyEvidenceReady() {
  return clamAvEnabled && Boolean(objectStorage) && /^[\da-f]{64}$/i.test(pharmacyVerificationStorageKey)
}

function pharmacyEvidenceBlocker() {
  if (!clamAvEnabled) return 'Secure evidence upload and approval are unavailable until malware scanning is enabled.'
  if (!objectStorage) return 'Secure evidence upload and approval are unavailable until private object storage is configured.'
  if (!/^[\da-f]{64}$/i.test(pharmacyVerificationStorageKey)) {
    return 'Secure evidence upload and approval are unavailable until the pharmacy evidence encryption key is configured.'
  }
  return null
}

function encryptPharmacyEvidence(buffer) {
  const nonce = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', pharmacyEvidenceEncryptionKey(), nonce)
  const ciphertext = Buffer.concat([cipher.update(buffer), cipher.final()])
  return Buffer.concat([Buffer.from('PPVE1'), nonce, cipher.getAuthTag(), ciphertext])
}

function decryptPharmacyEvidence(buffer) {
  if (buffer.length < 33 || buffer.subarray(0, 5).toString('ascii') !== 'PPVE1') {
    throw new Error('The stored pharmacy evidence has an invalid encrypted format.')
  }
  const nonce = buffer.subarray(5, 17)
  const authTag = buffer.subarray(17, 33)
  const decipher = createDecipheriv('aes-256-gcm', pharmacyEvidenceEncryptionKey(), nonce)
  decipher.setAuthTag(authTag)
  return Buffer.concat([decipher.update(buffer.subarray(33)), decipher.final()])
}

function validatePharmacyEvidenceFile(file) {
  if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
    return 'Choose a verification evidence document to upload.'
  }
  if (file.mimetype === 'application/pdf' &&
      file.buffer.subarray(0, 5).toString('ascii') === '%PDF-') return null
  if (file.mimetype === 'image/png' &&
      file.buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return null
  if (file.mimetype === 'image/jpeg' &&
      file.buffer.length >= 3 && file.buffer[0] === 0xff && file.buffer[1] === 0xd8 && file.buffer[2] === 0xff) return null
  return 'Use a valid PDF, JPEG, or PNG verification document.'
}

function parsePharmacyEvidenceUpload(request, response, next) {
  pharmacyEvidenceUpload.single('file')(request, response, (error) => {
    if (error instanceof multer.MulterError) {
      const tooLarge = error.code === 'LIMIT_FILE_SIZE'
      return response.status(tooLarge ? 413 : 400).json({
        error: tooLarge ? 'Verification evidence must be 5 MB or smaller.' : 'Upload one evidence file with its verification details.',
      })
    }
    if (error) return next(error)
    next()
  })
}

function parseUpiQrUpload(request, response, next) {
  upiQrUpload.single('file')(request, response, (error) => {
    if (error instanceof multer.MulterError) {
      const tooLarge = error.code === 'LIMIT_FILE_SIZE'
      return response.status(tooLarge ? 413 : 400).json({
        error: tooLarge ? 'UPI QR images must be 1 MB or smaller.' : 'Upload one UPI QR image.',
      })
    }
    if (error) return next(error)
    next()
  })
}

function parseSubscriptionPaymentProofUpload(request, response, next) {
  subscriptionPaymentProofUpload.single('file')(request, response, (error) => {
    if (error instanceof multer.MulterError) {
      const tooLarge = error.code === 'LIMIT_FILE_SIZE'
      return response.status(tooLarge ? 413 : 400).json({
        error: tooLarge ? 'Payment screenshots must be 2 MB or smaller.' : 'Upload one payment screenshot.',
      })
    }
    if (error) return next(error)
    next()
  })
}

function parseMedicineEnquiryUpload(request, response, next) {
  medicineEnquiryUpload.single('file')(request, response, (error) => {
    if (error instanceof multer.MulterError) {
      const tooLarge = error.code === 'LIMIT_FILE_SIZE'
      return response.status(tooLarge ? 413 : 400).json({
        error: tooLarge ? 'Enquiry images must be 5 MB or smaller.' : 'Upload one image with a pharmacy and question.',
      })
    }
    if (error) return next(error)
    next()
  })
}

class ApiError extends Error {
  constructor(status, message, code = 'REQUEST_FAILED', details = {}) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }
}

async function rollbackTransaction(client) {
  try {
    await client.query('ROLLBACK')
  } catch (error) {
    console.error('Could not roll back a database transaction:', safeErrorDetails(error))
  }
}

function priceToCents(value) {
  const price = typeof value === 'string' ? Number(value) : value
  if (!Number.isFinite(price) || price < 0) return null
  return Math.round(price * 100)
}

function logApiFailure(operation, request, error) {
  const routePath = request?.route?.path
  const routePaths = Array.isArray(routePath) ? routePath : routePath ? [routePath] : []
  console.error('Pharma Plus API request failed:', {
    requestId: request?.requestId ?? null,
    method: request?.method ?? null,
    route: routePaths.length
      ? routePaths.map((path) => `${request.baseUrl || ''}${path}`).join('|')
      : null,
    operation,
    ...safeErrorDetails(error),
  })
}

function logBackgroundFailure(operation, error) {
  console.error('Pharma Plus background operation failed:', {
    operation,
    ...safeErrorDetails(error),
  })
}

app.use((request, response, next) => {
  request.requestId = randomUUID()
  response.setHeader('X-Request-ID', request.requestId)
  next()
})

app.use('/api', (_request, response, next) => {
  response.setHeader('X-Pharma-API-Version', apiContractVersion)
  next()
})

app.use((request, response, next) => {
  response.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  })
  if (process.env.NODE_ENV === 'production' && !request.secure) {
    return response.status(400).json({ error: 'HTTPS is required.' })
  }
  if (process.env.NODE_ENV === 'production' && request.secure) {
    response.set('Strict-Transport-Security', 'max-age=31536000')
  }
  next()
})

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) return callback(null, true)
    return callback(new ApiError(403, 'This origin is not allowed to access the pharmacy API.', 'ORIGIN_NOT_ALLOWED'))
  },
  allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'],
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
}))
app.use(express.json({ limit: '32kb' }))
app.use((request, response, next) => {
  if (!request.path.startsWith('/api/') ||
      ['/api/health', '/api/health/live', '/api/health/ready'].includes(request.path) ||
      databaseSchemaReadyAtStartup) {
    return next()
  }
  response.status(503).json({
    error: 'The service database schema is incompatible. Restore required objects through the approved schema workflow and restart the API.',
    code: 'DATABASE_SCHEMA_NOT_READY',
    requestId: request.requestId,
  })
})

function productImageExtension(contentType, image) {
  if (
    contentType === 'image/jpeg' &&
    image.length >= 3 &&
    image[0] === 0xff &&
    image[1] === 0xd8 &&
    image[2] === 0xff
  ) return 'jpg'
  if (
    contentType === 'image/png' &&
    image.length >= 8 &&
    image.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))
  ) return 'png'
  if (
    contentType === 'image/webp' &&
    image.length >= 12 &&
    image.toString('ascii', 0, 4) === 'RIFF' &&
    image.toString('ascii', 8, 12) === 'WEBP'
  ) return 'webp'
  return null
}

function publicAccount(row) {
  return {
    id: Number(row.id),
    role: row.role,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    pharmacyId: row.pharmacy_id === null ? null : Number(row.pharmacy_id),
    pharmacyName: row.pharmacy_name,
    pharmacyPhone: row.pharmacy_phone,
    pharmacyAddress: row.pharmacy_address,
    pharmacyCity: row.pharmacy_city,
    pharmacyState: row.pharmacy_state,
    pharmacyPostalCode: row.pharmacy_postal_code,
    drugLicenseNumber: row.drug_license_number,
    staffRole: row.staff_role ?? null,
    mustChangePassword: row.must_change_password === true,
  }
}

async function findAccount(email) {
  const result = await pool.query(
    `SELECT u.id, u.role, u.email, u.full_name, u.phone, u.password_salt, u.password_hash,
       u.pharmacy_id, p.name AS pharmacy_name, p.phone AS pharmacy_phone,
       p.address AS pharmacy_address, p.city AS pharmacy_city,
       p.state AS pharmacy_state, p.postal_code AS pharmacy_postal_code,
       p.drug_license_number, u.must_change_password,
       s.role AS staff_role, s.is_active AS staff_is_active,
       s.session_version AS staff_session_version
     FROM user_accounts u
     LEFT JOIN pharmacies p ON p.id = u.pharmacy_id
     LEFT JOIN staff s ON s.user_account_id = u.id
     WHERE lower(u.email) = lower($1)`,
    [email],
  )
  return result.rows[0]
}

async function findAccountById(id) {
  const result = await pool.query(
    `SELECT u.id, u.role, u.email, u.full_name, u.phone, u.password_salt, u.password_hash,
       u.pharmacy_id, p.name AS pharmacy_name, p.phone AS pharmacy_phone,
       p.address AS pharmacy_address, p.city AS pharmacy_city,
       p.state AS pharmacy_state, p.postal_code AS pharmacy_postal_code,
       p.drug_license_number, u.must_change_password,
       s.role AS staff_role, s.is_active AS staff_is_active,
       s.session_version AS staff_session_version
     FROM user_accounts u
     LEFT JOIN pharmacies p ON p.id = u.pharmacy_id
     LEFT JOIN staff s ON s.user_account_id = u.id
     WHERE u.id = $1`,
    [id],
  )
  return result.rows[0]
}

function hashSessionToken(token) {
  return createHash('sha256').update(token).digest('hex')
}

async function createAccountSession(account) {
  const token = randomBytes(32).toString('hex')
  const expiresAt = Date.now() + 8 * 60 * 60 * 1000
  const user = publicAccount(account)
  const session = {
    user,
    expiresAt,
    staffSessionVersion: account.staff_session_version === null || account.staff_session_version === undefined
      ? null
      : Number(account.staff_session_version),
  }
  authSessions.set(token, session)
  await pool.query(
    `INSERT INTO auth_sessions (token_hash, account_id, expires_at, staff_session_version)
     VALUES ($1, $2, to_timestamp($3 / 1000.0), $4)
     ON CONFLICT (token_hash) DO UPDATE
     SET account_id = EXCLUDED.account_id, expires_at = EXCLUDED.expires_at,
         staff_session_version = EXCLUDED.staff_session_version`,
    [hashSessionToken(token), user.id, expiresAt, session.staffSessionVersion],
  )
  return { token, expiresAt: new Date(expiresAt).toISOString(), user }
}

async function requireAuth(request, response, next) {
  const authorization = request.get('authorization') || ''
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : ''
  let session = authSessions.get(token)
  if (!session && token) {
    try {
      const result = await pool.query(
        `SELECT s.account_id, s.expires_at, s.staff_session_version
         FROM auth_sessions s
         WHERE s.token_hash = $1`,
        [hashSessionToken(token)],
      )
      const persisted = result.rows[0]
      if (persisted && new Date(persisted.expires_at).getTime() > Date.now()) {
        const account = await findAccountById(Number(persisted.account_id))
        if (account) {
          session = {
            user: publicAccount(account),
            expiresAt: new Date(persisted.expires_at).getTime(),
            staffSessionVersion: persisted.staff_session_version === null
              ? null
              : Number(persisted.staff_session_version),
          }
          authSessions.set(token, session)
        }
      } else if (persisted) {
        await pool.query('DELETE FROM auth_sessions WHERE token_hash = $1', [hashSessionToken(token)])
      }
    } catch (error) {
      return next(error)
    }
  }
  if (!session || session.expiresAt <= Date.now()) {
    if (token) {
      authSessions.delete(token)
      await pool.query('DELETE FROM auth_sessions WHERE token_hash = $1', [hashSessionToken(token)]).catch(() => {})
    }
    return response.status(401).json({ error: 'Please sign in to continue.' })
  }
  request.sessionToken = token
  if (session.user.role === 'pharmacy_staff') {
    return pool.query(
      `SELECT s.id::int AS id, s.role, s.credential_status,
          s.pharmacist_registration_number, s.credential_verified_at,
          s.credential_verified_by, s.session_version,
          u.pharmacy_id, u.must_change_password
       FROM staff s
       JOIN user_accounts u ON u.id = s.user_account_id
       WHERE s.user_account_id = $1 AND s.is_active
         AND s.session_version = $2
         AND u.role = 'pharmacy_staff' AND u.pharmacy_id = s.pharmacy_id`,
      [session.user.id, session.staffSessionVersion],
    ).then((result) => {
      const membership = result.rows[0]
      if (!membership) {
        authSessions.delete(token)
        pool.query('DELETE FROM auth_sessions WHERE token_hash = $1', [hashSessionToken(token)]).catch(() => {})
        return response.status(401).json({ error: 'This staff account is inactive or its access has changed. Sign in again or contact the pharmacy owner.' })
      }
      request.staffMembership = membership
      request.user = {
        ...session.user,
        pharmacyId: Number(membership.pharmacy_id),
        staffRole: membership.role,
        mustChangePassword: membership.must_change_password,
      }
      const passwordChangeAllowed = new Set([
        '/api/auth/session',
        '/api/auth/me',
        '/api/auth/logout',
        '/api/auth/password',
      ])
      if (membership.must_change_password && !passwordChangeAllowed.has(request.path)) {
        return response.status(403).json({ error: 'Change your temporary password before using the pharmacy workspace.' })
      }
      next()
    }).catch(next)
  }
  request.user = session.user
  if (session.user.mustChangePassword && request.path !== '/api/auth/password') {
    return response.status(403).json({ error: 'Change your temporary password before using the pharmacy workspace.' })
  }
  next()
}

function requireRole(role) {
  return (request, response, next) => {
    if (request.user.role !== role) {
      return response.status(403).json({ error: `This action requires a ${role.replace('_', ' ')} account.` })
    }
    next()
  }
}

function staffPermissionForRequest(request) {
  const { path, method } = request
  if (path.startsWith('/api/owner/subscription')) {
    return method === 'GET' ? 'inventory_read' : 'owner'
  }
  if (path.startsWith('/api/owner/medicine-enquiries')) return 'pharmacist'
  if (
    path === '/api/owner/pos/prescriptions' ||
    path.startsWith('/api/owner/prescriptions/')
  ) return 'pharmacist'
  if (path === '/api/owner/prescriptions') return 'pharmacist'
  if (path.startsWith('/api/owner/pos/sales')) return 'pos'
  if (path === '/api/owner/product-images') return 'inventory'
  if (path.startsWith('/api/owner/medicine-catalogue')) {
    return method === 'GET' ? 'inventory_read' : 'inventory'
  }
  if (path.startsWith('/api/owner/medicine-catalogue-requests')) {
    return method === 'GET' ? 'inventory_read' : 'inventory'
  }
  if (path === '/api/medicines' && method === 'GET') return 'inventory_read'
  if (path === '/api/owner/alerts' && method === 'GET') return 'inventory_read'
  if (
    path === '/api/medicines' ||
    /^\/api\/medicines\/\d+$/.test(path) ||
    path === '/api/categories'
  ) return 'inventory'
  if (
    path === '/api/owner/medicines' ||
    path === '/api/owner/stock/receipts' ||
    path === '/api/owner/inventory-audits' ||
    /^\/api\/owner\/medicines(?:\/\d+(?:\/(?:batches|deactivate|activate))?)?$/.test(path)
  ) {
    if (method === 'GET') return 'inventory_read'
    return 'inventory'
  }
  if (
    path.startsWith('/api/owner/suppliers') ||
    path.startsWith('/api/owner/stock-movements') ||
    path.startsWith('/api/owner/purchase-orders')
  ) {
    if (/\/(approve|reject|cancel)$/.test(path)) return 'owner'
    return 'inventory'
  }
  return 'owner'
}

const staffPermissions = {
  cashier: new Set(['pos', 'inventory_read']),
  inventory: new Set(['inventory', 'inventory_read']),
  pharmacist: new Set(['pos', 'inventory_read', 'pharmacist']),
}

const requireOwner = (request, response, next) => {
  requireAuth(request, response, () => {
    if (request.user.role !== 'pharmacy_owner') {
      if (request.user.role !== 'pharmacy_staff' || !request.staffMembership) {
        return response.status(403).json({ error: 'This action requires an authorized pharmacy account.' })
      }
      const permission = staffPermissionForRequest(request)
      if (!staffPermissions[request.staffMembership.role]?.has(permission)) {
        return response.status(403).json({ error: 'Your pharmacy staff role does not allow this action.' })
      }
    }
    const subscriptionRoute = request.path.startsWith('/api/owner/subscription') ||
      request.path.startsWith('/api/owner/notifications')
    if (subscriptionRoute) return next()
    pool.query(
      `SELECT valid_until >= CURRENT_DATE AS active
       FROM pharmacy_subscriptions WHERE pharmacy_id = $1`,
      [request.user.pharmacyId],
    ).then((result) => {
      if (!result.rows[0]?.active) {
        return response.status(403).json({
          error: 'This pharmacy workspace is paused until its subscription is renewed.',
          code: 'SUBSCRIPTION_REQUIRED',
        })
      }
      next()
    }).catch(next)
  })
}
const requireCustomer = (request, response, next) => {
  requireAuth(request, response, () => requireRole('customer')(request, response, next))
}
const requireAdmin = (request, response, next) => {
  requireAuth(request, response, () => requireRole('admin')(request, response, next))
}

app.use(createMedicineCatalogueRouter({
  express,
  pool,
  requireAdmin,
  requireOwner,
  upload: medicineCatalogueUpload,
}))

async function pharmacistAuthorizationError(request, executor = pool) {
  if (!Number.isSafeInteger(request.user.pharmacyId) || request.user.pharmacyId < 1) {
    return 'This account is not linked to a pharmacy.'
  }
  if (request.user.role === 'pharmacy_staff') {
    const result = await executor.query(
      `SELECT 1
       FROM pharmacies p
       JOIN staff s ON s.pharmacy_id = p.id
       WHERE p.id = $1 AND p.approval_status = 'approved'
         AND s.user_account_id = $2 AND s.is_active AND s.role = 'pharmacist'
         AND s.credential_status = 'verified'
         AND NULLIF(btrim(s.pharmacist_registration_number), '') IS NOT NULL
         AND s.credential_verified_at IS NOT NULL
         AND s.credential_verified_by IS NOT NULL`,
      [request.user.pharmacyId, request.user.id],
    )
    return result.rowCount
      ? null
      : 'Prescription review requires an active pharmacist whose registration has been verified by the pharmacy owner.'
  }
  const result = await executor.query(
      `SELECT 1
       FROM pharmacies p
       JOIN LATERAL (
         SELECT decision, authorized_pharmacist_name, authorized_pharmacist_registration
         FROM pharmacy_verifications
         WHERE pharmacy_id = p.id
         ORDER BY submitted_at DESC
         LIMIT 1
       ) v ON true
       WHERE p.id = $1 AND p.approval_status = 'approved'
         AND v.decision = 'approved'
         AND NULLIF(btrim(v.authorized_pharmacist_registration), '') IS NOT NULL
         AND lower(btrim(v.authorized_pharmacist_name)) = lower(btrim($2))`,
      [request.user.pharmacyId, request.user.fullName],
    )
  return result.rowCount
    ? null
    : 'Prescription review is limited to the pharmacist named in this pharmacy’s approved verification.'
}

async function requireAuthorizedPharmacist(request, response, next) {
  try {
    const authorizationError = await pharmacistAuthorizationError(request)
    if (authorizationError) return response.status(403).json({ error: authorizationError })
    next()
  } catch (error) {
    next(error)
  }
}

function prescriptionEncryptionKey() {
  if (!/^[\da-f]{64}$/i.test(prescriptionStorageKey)) {
    const error = new Error('Prescription storage is not configured. Set PRESCRIPTION_STORAGE_KEY to a random 32-byte hex key.')
    error.status = 503
    throw error
  }
  return Buffer.from(prescriptionStorageKey, 'hex')
}

function encryptPrescription(buffer) {
  const nonce = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', prescriptionEncryptionKey(), nonce)
  const ciphertext = Buffer.concat([cipher.update(buffer), cipher.final()])
  return Buffer.concat([Buffer.from('PPPR1'), nonce, cipher.getAuthTag(), ciphertext])
}

function decryptPrescription(buffer) {
  if (buffer.length < 33 || buffer.subarray(0, 5).toString('ascii') !== 'PPPR1') {
    throw new Error('The stored prescription document has an invalid encrypted format.')
  }
  const nonce = buffer.subarray(5, 17)
  const authTag = buffer.subarray(17, 33)
  const decipher = createDecipheriv('aes-256-gcm', prescriptionEncryptionKey(), nonce)
  decipher.setAuthTag(authTag)
  return Buffer.concat([decipher.update(buffer.subarray(33)), decipher.final()])
}

function prescriptionStoragePath(storageKey) {
  if (!/^[\da-f-]{36}\.bin$/i.test(storageKey)) {
    throw new Error('The prescription storage key is invalid.')
  }
  if (forbiddenPrescriptionDirs.some((forbiddenDir) => {
    const relativePath = relative(forbiddenDir, prescriptionStorageDir)
    return relativePath === '' || (!relativePath.startsWith(`..${sep}`) && relativePath !== '..' && !isAbsolute(relativePath))
  })) {
    const error = new Error('Prescription storage must be outside the project and its public frontend assets.')
    error.status = 503
    throw error
  }
  return join(prescriptionStorageDir, storageKey)
}

async function ensurePrivatePrescriptionStorage(storageKey) {
  prescriptionStoragePath(storageKey)
  await mkdir(prescriptionStorageDir, { recursive: true, mode: 0o700 })
  const actualDirectory = await realpath(prescriptionStorageDir)
  if (forbiddenPrescriptionDirs.some((forbiddenDir) => {
    const relativePath = relative(forbiddenDir, actualDirectory)
    return relativePath === '' || (!relativePath.startsWith(`..${sep}`) && relativePath !== '..' && !isAbsolute(relativePath))
  })) {
    const error = new Error('Prescription storage resolves inside the project and is not safe to use.')
    error.status = 503
    throw error
  }
  return join(actualDirectory, storageKey)
}

function validatePrescriptionFile(file) {
  if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
    return 'Choose a prescription document to upload.'
  }
  if (file.mimetype === 'application/pdf' &&
      file.buffer.subarray(0, 5).toString('ascii') === '%PDF-') return null
  if (file.mimetype === 'image/png' &&
      file.buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return null
  if (file.mimetype === 'image/jpeg' &&
      file.buffer.length >= 3 && file.buffer[0] === 0xff && file.buffer[1] === 0xd8 && file.buffer[2] === 0xff) return null
  return 'Use a valid PDF, JPEG, or PNG prescription document.'
}

function validateUpiQrFile(file) {
  if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
    return 'Choose a UPI QR image to upload.'
  }
  if (file.mimetype === 'image/png' &&
      file.buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return null
  if (file.mimetype === 'image/jpeg' &&
      file.buffer.length >= 3 && file.buffer[0] === 0xff && file.buffer[1] === 0xd8 && file.buffer[2] === 0xff) return null
  if (file.mimetype === 'image/webp' && file.buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      file.buffer.subarray(8, 12).toString('ascii') === 'WEBP') return null
  return 'Use a valid PNG, JPEG, or WebP UPI QR image.'
}

function validateSubscriptionPaymentProofFile(file) {
  if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
    return 'Choose a payment screenshot to upload.'
  }
  if (file.mimetype === 'image/png' &&
      file.buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return null
  if (file.mimetype === 'image/jpeg' &&
      file.buffer.length >= 3 && file.buffer[0] === 0xff && file.buffer[1] === 0xd8 && file.buffer[2] === 0xff) return null
  if (file.mimetype === 'image/webp' && file.buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      file.buffer.subarray(8, 12).toString('ascii') === 'WEBP') return null
  return 'Use a valid PNG, JPEG, or WebP payment screenshot.'
}

app.get('/api/uploads/products/:pharmacyId/:fileName', async (request, response, next) => {
  if (!objectStorage) return next()
  const pharmacyId = Number(request.params.pharmacyId)
  const fileName = request.params.fileName
  const extension = fileName.endsWith('.jpg') ? 'jpg'
    : fileName.endsWith('.png') ? 'png'
      : fileName.endsWith('.webp') ? 'webp' : null
  if (!Number.isSafeInteger(pharmacyId) || pharmacyId < 1 ||
      !/^[\da-f-]{36}\.(jpg|png|webp)$/i.test(fileName) || !extension) {
    return response.status(404).json({ error: 'The requested product image was not found.' })
  }
  try {
    const pharmacy = await pool.query(
      `SELECT 1 FROM pharmacies p
       JOIN pharmacy_subscriptions ss
         ON ss.pharmacy_id = p.id AND ss.valid_until >= CURRENT_DATE
       WHERE p.id = $1 AND p.approval_status = 'approved'`,
      [pharmacyId],
    )
    if (!pharmacy.rowCount) return response.status(404).json({ error: 'The requested product image was not found.' })
    if (!objectStorage) return next()
    const image = await objectStorage.get(`product-images/${pharmacyId}/${fileName}`)
    response.set({
      'Content-Type': { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[extension],
      'Cache-Control': 'no-store',
      'Content-Length': String(image.length),
    })
    response.send(image)
  } catch (error) {
    if (error.name === 'NoSuchKey' || error.name === 'NotFound' ||
        error.$metadata?.httpStatusCode === 404) return next()
    next(error)
  }
})

app.use('/api/uploads/products', express.static(productImageDirectory, {
  fallthrough: false,
  index: false,
  setHeaders: (response) => response.setHeader('Cache-Control', 'no-store'),
}))

function malwareScannerDisabledError() {
  const error = new Error('File uploads are disabled until malware scanning is enabled.')
  error.status = 503
  return error
}

function requireMalwareScanner(_request, response, next) {
  if (clamAvEnabled) return next()
  return response.status(503).json({ error: 'File uploads are disabled until malware scanning is enabled.' })
}

function requireMalwareScannerForFile(request, response, next) {
  if (!request.file || clamAvEnabled) return next()
  return response.status(503).json({
    error: 'Image attachments are unavailable until malware scanning is enabled. Remove the image to send your text enquiry.',
  })
}

function scanUploadedBuffer(buffer) {
  if (!clamAvEnabled) return Promise.reject(malwareScannerDisabledError())
  return new Promise((resolveScan, rejectScan) => {
    const scannerArgs = ['--no-summary']
    if (process.env.CLAMAV_DATABASE_DIR) {
      scannerArgs.push('--database', process.env.CLAMAV_DATABASE_DIR)
    }
    scannerArgs.push('-')
    const scanner = spawn(clamScanPath, scannerArgs, { stdio: ['pipe', 'pipe', 'pipe'] })
    let output = ''
    let settled = false
    const timeout = setTimeout(() => {
      scanner.kill()
      if (!settled) {
        settled = true
        const error = new Error('Malware screening timed out. The file was not saved.')
        error.status = 503
        rejectScan(error)
      }
    }, 30000)
    const collect = (chunk) => {
      output = `${output}${chunk.toString()}`.slice(-8192)
    }
    scanner.stdout.on('data', collect)
    scanner.stderr.on('data', collect)
    scanner.on('error', (cause) => {
      clearTimeout(timeout)
      if (settled) return
      settled = true
      const error = new Error(cause.code === 'ENOENT'
        ? 'Malware screening is unavailable. Install ClamAV or set CLAMSCAN_PATH; uploads remain disabled until scanning works.'
        : 'Malware screening could not start. The file was not saved.')
      error.status = 503
      rejectScan(error)
    })
    scanner.on('close', (code) => {
      clearTimeout(timeout)
      if (settled) return
      settled = true
      if (code === 0) return resolveScan()
      if (code === 1 && /FOUND/i.test(output)) {
        const error = new Error('Malware screening rejected this file.')
        error.status = 400
        return rejectScan(error)
      }
      const error = new Error(`Malware screening failed (exit ${code ?? 'unknown'}). The file was not saved.`)
      error.status = 503
      rejectScan(error)
    })
    scanner.stdin.on('error', (error) => {
      if (error.code !== 'EPIPE') {
        clearTimeout(timeout)
        if (!settled) {
          settled = true
          const scanError = new Error('Malware screening could not read the document.')
          scanError.status = 503
          rejectScan(scanError)
        }
      }
    })
    scanner.stdin.end(buffer)
  })
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

function isValidIndianPostalCode(value) {
  return /^[1-9]\d{5}$/.test(value)
}

async function ensureAdminAccount() {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase()
  const password = process.env.ADMIN_PASSWORD || ''
  const fullName = (process.env.ADMIN_NAME || 'Pharma Plus Admin').trim()
  if (!email && !password) return
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 6 || password.length > 128) {
    throw new Error('ADMIN_EMAIL and an ADMIN_PASSWORD between 6 and 128 characters are required to create an admin account.')
  }
  const salt = randomBytes(16)
  const passwordHash = scryptSync(password, salt, 64)
  await pool.query(
    `INSERT INTO user_accounts (role, email, full_name, password_salt, password_hash)
     VALUES ('admin', $1, $2, $3, $4) ON CONFLICT (email) DO NOTHING`,
    [email, fullName, salt, passwordHash],
  )
}

app.post('/api/auth/signup', async (request, response, next) => {
  const body = request.body ?? {}
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : ''
  const phone = typeof body.phone === 'string' ? body.phone.trim() || null : null
  const role = body.role
  if (role !== 'customer' && role !== 'pharmacy_owner') {
    return response.status(400).json({ error: 'Choose a customer or pharmacy owner account.' })
  }
  if (body.termsAccepted !== true || body.termsVersion !== signupTermsVersion) {
    return response.status(400).json({
      error: 'Review and accept the current Terms and Conditions before creating an account.',
      code: 'TERMS_ACCEPTANCE_REQUIRED',
      termsVersion: signupTermsVersion,
    })
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return response.status(400).json({ error: 'Enter a valid email address.' })
  }
  if (fullName.length < 2 || fullName.length > 120) {
    return response.status(400).json({ error: 'Enter a name between 2 and 120 characters.' })
  }
  if (password.length < 6 || password.length > 128) {
    return response.status(400).json({ error: 'Use a password between 6 and 128 characters.' })
  }

  if (Object.hasOwn(body, 'postalCode') && typeof body.postalCode !== 'string') {
    return response.status(400).json({ error: 'Enter a valid 6-digit Indian PIN code.' })
  }
  const postalCode = typeof body.postalCode === 'string' ? body.postalCode.trim() : ''
  if (postalCode && !isValidIndianPostalCode(postalCode)) {
    return response.status(400).json({ error: 'Enter a valid 6-digit Indian PIN code.' })
  }

  const pharmacyName = typeof body.pharmacyName === 'string' ? body.pharmacyName.trim() : ''
  if (role === 'pharmacy_owner' && (pharmacyName.length < 2 || pharmacyName.length > 120)) {
    return response.status(400).json({ error: 'Enter a pharmacy name between 2 and 120 characters.' })
  }
  if (role === 'pharmacy_owner' && !phone) {
    return response.status(400).json({ error: 'Enter the pharmacy owner’s phone number.' })
  }
  if (role === 'customer' && !phone) {
    return response.status(400).json({ error: 'Enter your phone number.' })
  }
  if (phone && !isValidIndianMobileNumber(phone)) {
    return response.status(400).json({ error: 'Enter a 10-digit Indian mobile number without the +91 country code.' })
  }

  const salt = randomBytes(16)
  const passwordHash = scryptSync(password, salt, 64)
  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    let pharmacyId = null
    if (role === 'pharmacy_owner') {
      const pharmacyResult = await client.query(
        `INSERT INTO pharmacies (name, phone, email, address, city, state, postal_code, drug_license_number)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id`,
        [
          pharmacyName,
          phone,
          email,
          typeof body.pharmacyAddress === 'string' ? body.pharmacyAddress.trim() || null : null,
          typeof body.city === 'string' ? body.city.trim() || null : null,
          typeof body.state === 'string' ? body.state.trim() || null : null,
          postalCode || null,
          typeof body.drugLicenseNumber === 'string' ? body.drugLicenseNumber.trim() || null : null,
        ],
      )
      pharmacyId = pharmacyResult.rows[0].id
      await client.query(
        `UPDATE pharmacies SET approval_status = 'pending' WHERE id = $1`,
        [pharmacyId],
      )
    }

    const accountResult = await client.query(
      `INSERT INTO user_accounts
         (role, email, full_name, phone, password_salt, password_hash, pharmacy_id,
          terms_accepted_at, terms_accepted_version)
       VALUES ($1, $2, $3, $4, $5, $6, $7, now(), $8)
       RETURNING id, role, email, full_name, phone, pharmacy_id`,
      [role, email, fullName, phone, salt, passwordHash, pharmacyId, signupTermsVersion],
    )
    const account = accountResult.rows[0]
    if (role === 'customer') {
      await client.query(
        `INSERT INTO customers (full_name, phone, email, user_account_id)
         VALUES ($1, $2, $3, $4)`,
        [fullName, phone, email, account.id],
      )
      const address = typeof body.address === 'string' ? body.address.trim() : ''
      if (address) {
        await client.query(
          `INSERT INTO customer_addresses (user_account_id, address, city, state, postal_code, is_default)
           VALUES ($1, $2, $3, $4, $5, true)`,
          [
            account.id,
            address,
            typeof body.city === 'string' ? body.city.trim() || null : null,
            typeof body.state === 'string' ? body.state.trim() || null : null,
            postalCode || null,
          ],
        )
      }
    }
    await client.query('COMMIT')
    const completeAccount = await findAccount(email)
    response.set('Cache-Control', 'no-store')
    response.status(201).json(await createAccountSession(completeAccount))
  } catch (error) {
    if (client) await client.query('ROLLBACK')
    if (error.code === '23505') {
      return response.status(409).json({ error: 'An account already uses this email or phone number.' })
    }
    next(error)
  } finally {
    client?.release()
  }
})

app.post('/api/auth/login', async (request, response, next) => {
  const body = request.body ?? {}
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  const role = body.role
  try {
    const account = await findAccount(email)
    const candidate = account
      ? scryptSync(password, account.password_salt, 64)
      : scryptSync(password || 'invalid', Buffer.alloc(16), 64)
    if (
      !account ||
      !timingSafeEqual(candidate, account.password_hash) ||
      (role && account.role !== role) ||
      (account.role === 'pharmacy_staff' && account.staff_is_active !== true)
    ) {
      return response.status(401).json({ error: 'Email or password is incorrect.' })
    }
    if (account.role === 'admin') {
      await pool.query(
        `INSERT INTO audit_events (actor, actor_user_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, 'admin_login', 'admin', $2, '{}'::jsonb)`,
        [account.email, account.id],
      )
    }
    response.set('Cache-Control', 'no-store')
    response.json(await createAccountSession(account))
  } catch (error) {
    next(error)
  }
})

app.get('/api/auth/session', requireAuth, (request, response) => {
  response.set('Cache-Control', 'no-store')
  response.json({ user: request.user })
})

// Compatibility endpoint for clients that use the conventional /auth/me contract.
app.get('/api/auth/me', requireAuth, (request, response) => {
  response.set('Cache-Control', 'no-store')
  response.json({ user: request.user })
})

app.post('/api/auth/logout', requireAuth, async (request, response, next) => {
  const body = request.body ?? {}
  const deviceInstanceId = body.deviceInstanceId
  if (Object.keys(body).some((key) => key !== 'deviceInstanceId') ||
      (deviceInstanceId !== undefined &&
        (typeof deviceInstanceId !== 'string' ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(deviceInstanceId)))) {
    return response.status(400).json({ error: 'Invalid logout request.' })
  }
  const scope = deviceInstanceId === undefined ? null : pushRecipientScope(request)
  if (deviceInstanceId !== undefined && !scope) {
    return response.status(400).json({ error: 'This account has no push-device scope.' })
  }
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    if (deviceInstanceId !== undefined) {
      const migration = await client.query(
        `SELECT to_regclass('public.push_devices') IS NOT NULL AS ready`,
      )
      if (!migration.rows[0].ready) {
        await client.query('ROLLBACK')
        return response.status(503).json({ error: 'Push-device storage is not available yet.' })
      }
      await client.query(
        `UPDATE push_devices
         SET is_active = false, invalidated_at = now(), updated_at = now()
         WHERE user_account_id = $1 AND recipient_role = $2
           AND pharmacy_id IS NOT DISTINCT FROM $3
           AND device_instance_id = $4 AND is_active`,
        [request.user.id, scope.role, scope.pharmacyId, deviceInstanceId],
      )
    }
    await client.query('DELETE FROM auth_sessions WHERE token_hash = $1', [hashSessionToken(request.sessionToken)])
    await client.query('COMMIT')
    authSessions.delete(request.sessionToken)
    response.status(204).end()
  } catch (error) {
    await rollbackTransaction(client)
    next(error)
  } finally {
    client.release()
  }
})

app.post('/api/auth/password', requireAuth, async (request, response, next) => {
  const body = request.body ?? {}
  const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : ''
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : ''
  if (
    Object.keys(body).some((key) => !['currentPassword', 'newPassword'].includes(key)) ||
    currentPassword.length < 1 ||
    newPassword.length < 6 ||
    newPassword.length > 128 ||
    currentPassword === newPassword
  ) {
    return response.status(400).json({ error: 'Enter your current password and a different new password of 6 to 128 characters.' })
  }
  try {
    const accountResult = await pool.query(
      'SELECT password_salt, password_hash FROM user_accounts WHERE id = $1',
      [request.user.id],
    )
    const account = accountResult.rows[0]
    const candidate = account
      ? scryptSync(currentPassword, account.password_salt, 64)
      : scryptSync(currentPassword || 'invalid', Buffer.alloc(16), 64)
    if (!account || !timingSafeEqual(candidate, account.password_hash)) {
      return response.status(401).json({ error: 'Current password is incorrect.' })
    }
    const salt = randomBytes(16)
    const passwordHash = scryptSync(newPassword, salt, 64)
    await pool.query(
      `UPDATE user_accounts
       SET password_salt = $2, password_hash = $3, must_change_password = false, updated_at = now()
       WHERE id = $1`,
      [request.user.id, salt, passwordHash],
    )
    const session = authSessions.get(request.sessionToken)
    if (session) session.user.mustChangePassword = false
    request.user.mustChangePassword = false
    response.set('Cache-Control', 'no-store')
    response.json({ user: request.user })
  } catch (error) {
    next(error)
  }
})

function pharmacyStaffRecord(row) {
  return {
    id: Number(row.id),
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    role: row.role,
    isActive: row.is_active,
    pharmacistRegistrationNumber: row.pharmacist_registration_number,
    credentialStatus: row.credential_status,
    credentialVerifiedAt: row.credential_verified_at,
    credentialVerificationNote: row.credential_verification_note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

const pharmacyStaffSelect = `
  SELECT s.id, s.full_name, s.email, s.phone, s.role, s.is_active,
    s.pharmacist_registration_number, s.credential_status,
    s.credential_verified_at, s.credential_verification_note,
    s.created_at, s.updated_at
  FROM staff s
`

app.get('/api/owner/staff', requireOwner, async (request, response, next) => {
  try {
    const result = await pool.query(
      `${pharmacyStaffSelect}
       WHERE s.pharmacy_id = $1
       ORDER BY s.is_active DESC, s.full_name, s.id`,
      [request.user.pharmacyId],
    )
    response.set('Cache-Control', 'no-store')
    response.json(result.rows.map(pharmacyStaffRecord))
  } catch (error) {
    next(error)
  }
})

app.post('/api/owner/staff', requireOwner, async (request, response, next) => {
  const body = request.body ?? {}
  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : ''
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const phone = typeof body.phone === 'string' ? body.phone.trim() || null : null
  const password = typeof body.password === 'string' ? body.password : ''
  const role = body.role
  const registration = typeof body.pharmacistRegistrationNumber === 'string'
    ? body.pharmacistRegistrationNumber.trim()
    : ''
  const allowedFields = new Set([
    'fullName', 'email', 'phone', 'password', 'role', 'pharmacistRegistrationNumber',
  ])
  if (Object.keys(body).some((key) => !allowedFields.has(key))) {
    return response.status(400).json({ error: 'The staff account includes unsupported fields.' })
  }
  if (fullName.length < 2 || fullName.length > 120) {
    return response.status(400).json({ error: 'Enter a staff name between 2 and 120 characters.' })
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return response.status(400).json({ error: 'Enter a valid staff email address.' })
  }
  if (phone && phone.length > 40) return response.status(400).json({ error: 'Phone numbers must be 40 characters or fewer.' })
  if (password.length < 6 || password.length > 128) {
    return response.status(400).json({ error: 'Set a temporary password between 6 and 128 characters.' })
  }
  if (!['cashier', 'inventory', 'pharmacist'].includes(role)) {
    return response.status(400).json({ error: 'Choose cashier, inventory, or pharmacist.' })
  }
  if (role === 'pharmacist' && (registration.length < 2 || registration.length > 120)) {
    return response.status(400).json({ error: 'Enter the pharmacist registration number before adding a pharmacist.' })
  }
  if (role !== 'pharmacist' && registration) {
    return response.status(400).json({ error: 'A pharmacist registration number is only valid for a pharmacist role.' })
  }

  const salt = randomBytes(16)
  const passwordHash = scryptSync(password, salt, 64)
  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const account = await client.query(
      `INSERT INTO user_accounts
         (role, email, full_name, phone, password_salt, password_hash, pharmacy_id, must_change_password)
       VALUES ('pharmacy_staff', $1, $2, $3, $4, $5, $6, true)
       RETURNING id`,
      [email, fullName, phone, salt, passwordHash, request.user.pharmacyId],
    )
    const staff = await client.query(
      `INSERT INTO staff
         (full_name, role, phone, email, is_active, pharmacy_id, user_account_id,
          pharmacist_registration_number, credential_status, created_by_user_id)
       VALUES ($1, $2, $3, $4, true, $5, $6, $7, $8, $9)
       RETURNING id`,
      [fullName, role, phone, email, request.user.pharmacyId, account.rows[0].id,
        role === 'pharmacist' ? registration : null, role === 'pharmacist' ? 'pending' : 'not_required',
        request.user.id],
    )
    await client.query(
      `INSERT INTO audit_events (actor, actor_user_id, action, entity_type, entity_id, details)
       VALUES ($1, $2, 'pharmacy_staff_created', 'staff', $3, $4::jsonb)`,
      [request.user.email, request.user.id, staff.rows[0].id, JSON.stringify({
        pharmacyId: request.user.pharmacyId,
        role,
        credentialStatus: role === 'pharmacist' ? 'pending' : 'not_required',
      })],
    )
    const result = await client.query(
      `${pharmacyStaffSelect} WHERE s.id = $1 AND s.pharmacy_id = $2`,
      [staff.rows[0].id, request.user.pharmacyId],
    )
    await client.query('COMMIT')
    response.set('Cache-Control', 'no-store')
    response.status(201).json(pharmacyStaffRecord(result.rows[0]))
  } catch (error) {
    if (client) await client.query('ROLLBACK')
    if (error.code === '23505') {
      return response.status(409).json({ error: 'An account already uses this email address.' })
    }
    next(error)
  } finally {
    client?.release()
  }
})

app.patch('/api/owner/staff/:id', requireOwner, async (request, response, next) => {
  const staffId = Number(request.params.id)
  if (!Number.isSafeInteger(staffId) || staffId < 1) {
    return response.status(400).json({ error: 'Invalid staff account ID.' })
  }
  const body = request.body ?? {}
  const allowedFields = new Set([
    'fullName', 'email', 'phone', 'role', 'isActive',
    'pharmacistRegistrationNumber', 'credentialDecision', 'credentialVerificationNote',
  ])
  if (Object.keys(body).some((key) => !allowedFields.has(key))) {
    return response.status(400).json({ error: 'The staff update includes unsupported fields.' })
  }
  if (!Object.keys(body).length) return response.status(400).json({ error: 'Provide at least one staff update.' })
  const supplied = (key) => Object.hasOwn(body, key)
  const fullName = supplied('fullName') && typeof body.fullName === 'string'
    ? body.fullName.trim()
    : undefined
  const email = supplied('email') && typeof body.email === 'string'
    ? body.email.trim().toLowerCase()
    : undefined
  const phone = supplied('phone')
    ? (typeof body.phone === 'string' ? body.phone.trim() || null : body.phone === null ? null : undefined)
    : undefined
  const role = supplied('role') ? body.role : undefined
  const isActive = supplied('isActive') ? body.isActive : undefined
  const registration = supplied('pharmacistRegistrationNumber')
    ? (typeof body.pharmacistRegistrationNumber === 'string'
      ? body.pharmacistRegistrationNumber.trim()
      : body.pharmacistRegistrationNumber === null ? '' : undefined)
    : undefined
  const credentialDecision = supplied('credentialDecision') ? body.credentialDecision : undefined
  const credentialNote = supplied('credentialVerificationNote') &&
    typeof body.credentialVerificationNote === 'string'
    ? body.credentialVerificationNote.trim()
    : undefined
  if (fullName !== undefined && (fullName.length < 2 || fullName.length > 120)) {
    return response.status(400).json({ error: 'Enter a staff name between 2 and 120 characters.' })
  }
  if (email !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return response.status(400).json({ error: 'Enter a valid staff email address.' })
  }
  if (phone === undefined && supplied('phone')) return response.status(400).json({ error: 'Enter a valid phone number or null.' })
  if (phone && phone.length > 40) return response.status(400).json({ error: 'Phone numbers must be 40 characters or fewer.' })
  if (role !== undefined && !['cashier', 'inventory', 'pharmacist'].includes(role)) {
    return response.status(400).json({ error: 'Choose cashier, inventory, or pharmacist.' })
  }
  if (isActive !== undefined && typeof isActive !== 'boolean') {
    return response.status(400).json({ error: 'Staff active status must be true or false.' })
  }
  if (registration === undefined && supplied('pharmacistRegistrationNumber')) {
    return response.status(400).json({ error: 'Enter a valid pharmacist registration number or null.' })
  }
  if (registration !== undefined && registration.length > 120) {
    return response.status(400).json({ error: 'Pharmacist registration numbers must be 120 characters or fewer.' })
  }
  if (credentialDecision !== undefined && !['verified', 'rejected'].includes(credentialDecision)) {
    return response.status(400).json({ error: 'Choose verified or rejected for the pharmacist credential decision.' })
  }
  if (
    supplied('credentialVerificationNote') &&
    (credentialNote === undefined || credentialNote.length > 500)
  ) return response.status(400).json({ error: 'Credential verification notes must be 500 characters or fewer.' })
  if (supplied('credentialVerificationNote') && !credentialDecision) {
    return response.status(400).json({ error: 'Provide a credential decision with its verification note.' })
  }
  if (credentialDecision && (!credentialNote || credentialNote.length < 5)) {
    return response.status(400).json({ error: 'Record at least 5 characters explaining the credential verification decision.' })
  }

  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const currentResult = await client.query(
      `SELECT * FROM staff WHERE id = $1 AND pharmacy_id = $2 FOR UPDATE`,
      [staffId, request.user.pharmacyId],
    )
    const current = currentResult.rows[0]
    if (!current || !current.user_account_id) {
      await client.query('ROLLBACK')
      return response.status(404).json({ error: 'Staff account was not found for this pharmacy.' })
    }
    const nextFullName = fullName ?? current.full_name
    const nextEmail = email ?? current.email
    const nextPhone = phone === undefined ? current.phone : phone
    const nextRole = role ?? current.role
    const nextActive = isActive ?? current.is_active
    const nextRegistration = nextRole === 'pharmacist'
      ? registration ?? current.pharmacist_registration_number ?? ''
      : ''
    if (nextRole === 'pharmacist' && (nextRegistration.length < 2 || nextRegistration.length > 120)) {
      await client.query('ROLLBACK')
      return response.status(400).json({ error: 'Enter the pharmacist registration number before enabling the pharmacist role.' })
    }
    if (credentialDecision && nextRole !== 'pharmacist') {
      await client.query('ROLLBACK')
      return response.status(400).json({ error: 'Only a pharmacist role can receive a credential decision.' })
    }
    const credentialIdentityChanged = nextRole !== current.role ||
      nextRegistration !== (current.pharmacist_registration_number ?? '') ||
      nextFullName !== current.full_name
    let credentialStatus = nextRole === 'pharmacist' ? current.credential_status : 'not_required'
    let verifiedAt = current.credential_verified_at
    let verifiedBy = current.credential_verified_by
    let verificationNote = current.credential_verification_note
    if (nextRole !== 'pharmacist') {
      verifiedAt = null
      verifiedBy = null
      verificationNote = null
    } else if (credentialIdentityChanged || credentialStatus === 'not_required') {
      credentialStatus = 'pending'
      verifiedAt = null
      verifiedBy = null
      verificationNote = null
    }
    if (credentialDecision) {
      credentialStatus = credentialDecision
      verifiedAt = credentialDecision === 'verified' ? new Date() : null
      verifiedBy = credentialDecision === 'verified' ? request.user.id : null
      verificationNote = credentialNote
    }
    const changedFields = []
    if (nextFullName !== current.full_name) changedFields.push('fullName')
    if (nextEmail !== current.email) changedFields.push('email')
    if (nextPhone !== current.phone) changedFields.push('phone')
    if (nextRole !== current.role) changedFields.push('role')
    if (nextActive !== current.is_active) changedFields.push('isActive')
    if (nextRegistration !== (current.pharmacist_registration_number ?? '')) {
      changedFields.push('pharmacistRegistrationNumber')
    }
    if (credentialDecision) changedFields.push('credentialDecision')

    await client.query(
      `UPDATE user_accounts
       SET email = $2, full_name = $3, phone = $4, updated_at = now()
       WHERE id = $1 AND pharmacy_id = $5 AND role = 'pharmacy_staff'`,
      [current.user_account_id, nextEmail, nextFullName, nextPhone, request.user.pharmacyId],
    )
    await client.query(
      `UPDATE staff
       SET full_name = $2, email = $3, phone = $4, role = $5, is_active = $6,
           pharmacist_registration_number = $7, credential_status = $8,
           credential_verified_at = $9, credential_verified_by = $10,
           credential_verification_note = $11, session_version = session_version + 1,
           updated_at = now()
       WHERE id = $1 AND pharmacy_id = $12`,
      [staffId, nextFullName, nextEmail, nextPhone, nextRole, nextActive,
        nextRole === 'pharmacist' ? nextRegistration : null, credentialStatus,
        verifiedAt, verifiedBy, verificationNote, request.user.pharmacyId],
    )
    await client.query(
      `INSERT INTO audit_events (actor, actor_user_id, action, entity_type, entity_id, details)
       VALUES ($1, $2, 'pharmacy_staff_updated', 'staff', $3, $4::jsonb)`,
      [request.user.email, request.user.id, staffId, JSON.stringify({
        pharmacyId: request.user.pharmacyId,
        changedFields,
        role: nextRole,
        isActive: nextActive,
        credentialStatus,
      })],
    )
    if (credentialDecision) {
      await client.query(
        `INSERT INTO audit_events (actor, actor_user_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, $3, 'staff', $4, $5::jsonb)`,
        [request.user.email, request.user.id, `pharmacist_credential_${credentialDecision}`, staffId,
          JSON.stringify({
            pharmacyId: request.user.pharmacyId,
            registrationNumber: nextRegistration,
            note: credentialNote,
          })],
      )
    }
    if (nextRole !== current.role) {
      await client.query(
        `INSERT INTO audit_events (actor, actor_user_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, 'pharmacy_staff_role_changed', 'staff', $3, $4::jsonb)`,
        [request.user.email, request.user.id, staffId, JSON.stringify({
          pharmacyId: request.user.pharmacyId, from: current.role, to: nextRole,
        })],
      )
    }
    if (nextActive !== current.is_active) {
      await client.query(
        `INSERT INTO audit_events (actor, actor_user_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, $3, 'staff', $4, $5::jsonb)`,
        [request.user.email, request.user.id,
          nextActive ? 'pharmacy_staff_reactivated' : 'pharmacy_staff_deactivated',
          staffId, JSON.stringify({ pharmacyId: request.user.pharmacyId })],
      )
    }
    const updated = await client.query(
      `${pharmacyStaffSelect} WHERE s.id = $1 AND s.pharmacy_id = $2`,
      [staffId, request.user.pharmacyId],
    )
    await client.query('COMMIT')
    response.set('Cache-Control', 'no-store')
    response.json(pharmacyStaffRecord(updated.rows[0]))
  } catch (error) {
    if (client) await client.query('ROLLBACK')
    if (error.code === '23505') {
      return response.status(409).json({ error: 'An account already uses this email address.' })
    }
    next(error)
  } finally {
    client?.release()
  }
})

app.get('/api/me/profile', requireCustomer, async (request, response, next) => {
  try {
    const account = await findAccount(request.user.email)
    if (!account || account.role !== 'customer') return response.status(404).json({ error: 'Customer profile was not found.' })
    response.json({ user: publicAccount(account) })
  } catch (error) {
    next(error)
  }
})

app.patch('/api/me/profile', requireCustomer, async (request, response, next) => {
  const fullName = typeof request.body?.fullName === 'string' ? request.body.fullName.trim() : ''
  const phone = typeof request.body?.phone === 'string' ? request.body.phone.trim() || null : null
  if (fullName.length < 2 || fullName.length > 120) {
    return response.status(400).json({ error: 'Enter a name between 2 and 120 characters.' })
  }
  if (Object.hasOwn(request.body ?? {}, 'phone') && request.body.phone !== null && typeof request.body.phone !== 'string') {
    return response.status(400).json({ error: 'Enter a valid phone number.' })
  }
  if (phone && !isValidIndianMobileNumber(phone)) {
    return response.status(400).json({ error: 'Enter a 10-digit Indian mobile number without the +91 country code.' })
  }

  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const updated = await client.query(
      `UPDATE user_accounts SET full_name = $2, phone = $3, updated_at = now()
       WHERE id = $1 AND role = 'customer' RETURNING email`,
      [request.user.id, fullName, phone],
    )
    if (!updated.rowCount) {
      await client.query('ROLLBACK')
      return response.status(404).json({ error: 'Customer profile was not found.' })
    }
    await client.query(
      `UPDATE customers SET full_name = $2, phone = $3 WHERE user_account_id = $1`,
      [request.user.id, fullName, phone],
    )
    await client.query('COMMIT')
    const account = await findAccount(updated.rows[0].email)
    const user = publicAccount(account)
    authSessions.get(request.sessionToken).user = user
    response.json({ user })
  } catch (error) {
    if (client) await client.query('ROLLBACK')
    if (error.code === '23505') return response.status(409).json({ error: 'That phone number is already in use.' })
    next(error)
  } finally {
    client?.release()
  }
})

function customerSettingsRow(row) {
  return {
    language: row.language,
    theme: row.theme,
    textScale: Number(row.textScale),
    orderNotificationsEnabled: row.orderNotificationsEnabled,
    refillRemindersEnabled: row.refillRemindersEnabled,
    stockAlertsEnabled: row.stockAlertsEnabled,
    updatedAt: row.updatedAt,
  }
}

const customerSettingsSelect = `
  SELECT language, theme, text_scale::float8 AS "textScale",
    order_notifications_enabled AS "orderNotificationsEnabled",
    refill_reminders_enabled AS "refillRemindersEnabled",
    stock_alerts_enabled AS "stockAlertsEnabled",
    updated_at AS "updatedAt"
  FROM customer_settings WHERE user_account_id = $1
`

app.get('/api/me/settings', requireCustomer, async (request, response, next) => {
  try {
    await pool.query(
      `INSERT INTO customer_settings (user_account_id) VALUES ($1)
       ON CONFLICT (user_account_id) DO NOTHING`,
      [request.user.id],
    )
    const result = await pool.query(customerSettingsSelect, [request.user.id])
    if (!result.rowCount) return response.status(404).json({ error: 'Customer settings were not found.' })
    response.json({ settings: customerSettingsRow(result.rows[0]) })
  } catch (error) {
    next(error)
  }
})

app.patch('/api/me/settings', requireCustomer, async (request, response, next) => {
  const body = request.body ?? {}
  const allowedFields = new Set([
    'language',
    'theme',
    'textScale',
    'orderNotificationsEnabled',
    'refillRemindersEnabled',
    'stockAlertsEnabled',
  ])
  const unknownFields = Object.keys(body).filter((key) => !allowedFields.has(key))
  if (unknownFields.length) return response.status(400).json({ error: 'One or more settings are not supported.' })
  if (!Object.keys(body).length) return response.status(400).json({ error: 'Choose at least one setting to update.' })
  if (Object.hasOwn(body, 'language') && body.language !== 'en') {
    return response.status(400).json({ error: 'That language is not available yet.' })
  }
  if (Object.hasOwn(body, 'theme') && !['system', 'light', 'dark'].includes(body.theme)) {
    return response.status(400).json({ error: 'Choose system, light, or dark theme.' })
  }
  if (
    Object.hasOwn(body, 'textScale') &&
    (typeof body.textScale !== 'number' || !Number.isFinite(body.textScale) || body.textScale < 0.9 || body.textScale > 1.2)
  ) {
    return response.status(400).json({ error: 'Text size must be between 90% and 120%.' })
  }
  for (const field of ['orderNotificationsEnabled', 'refillRemindersEnabled', 'stockAlertsEnabled']) {
    if (Object.hasOwn(body, field) && typeof body[field] !== 'boolean') {
      const label = field === 'orderNotificationsEnabled'
        ? 'order updates'
        : field === 'refillRemindersEnabled'
          ? 'refill reminders'
          : 'stock alerts'
      return response.status(400).json({ error: `Choose whether ${label} are enabled.` })
    }
  }

  try {
    const result = await pool.query(
      `INSERT INTO customer_settings
         (user_account_id, language, theme, text_scale,
          order_notifications_enabled, refill_reminders_enabled, stock_alerts_enabled)
       VALUES ($1, COALESCE($2, 'en'), COALESCE($3, 'system'), COALESCE($4::numeric, 1),
          COALESCE($5, true), COALESCE($6, true), COALESCE($7, true))
       ON CONFLICT (user_account_id) DO UPDATE SET
         language = COALESCE($2, customer_settings.language),
         theme = COALESCE($3, customer_settings.theme),
         text_scale = COALESCE($4::numeric, customer_settings.text_scale),
         order_notifications_enabled = COALESCE($5, customer_settings.order_notifications_enabled),
         refill_reminders_enabled = COALESCE($6, customer_settings.refill_reminders_enabled),
         stock_alerts_enabled = COALESCE($7, customer_settings.stock_alerts_enabled),
         updated_at = now()
       RETURNING language, theme, text_scale::float8 AS "textScale",
         order_notifications_enabled AS "orderNotificationsEnabled",
         refill_reminders_enabled AS "refillRemindersEnabled",
         stock_alerts_enabled AS "stockAlertsEnabled",
         updated_at AS "updatedAt"`,
      [
        request.user.id,
        Object.hasOwn(body, 'language') ? body.language : null,
        Object.hasOwn(body, 'theme') ? body.theme : null,
        Object.hasOwn(body, 'textScale') ? body.textScale : null,
        Object.hasOwn(body, 'orderNotificationsEnabled') ? body.orderNotificationsEnabled : null,
        Object.hasOwn(body, 'refillRemindersEnabled') ? body.refillRemindersEnabled : null,
        Object.hasOwn(body, 'stockAlertsEnabled') ? body.stockAlertsEnabled : null,
      ],
    )
    response.json({ settings: customerSettingsRow(result.rows[0]) })
  } catch (error) {
    next(error)
  }
})

function familyProfileStatus(row) {
  if (row.removedAt) return 'removed'
  if (row.authorizationRevokedAt) return 'revoked'
  return 'active'
}

function familyProfileRow(row) {
  return {
    id: row.id,
    displayName: row.displayName,
    relationship: row.relationship,
    memberType: row.memberType,
    authorizationType: row.authorizationType,
    authorizationVersion: row.authorizationVersion,
    authorizationConfirmedAt: row.authorizationConfirmedAt,
    authorizationRevokedAt: row.authorizationRevokedAt,
    removedAt: row.removedAt,
    status: familyProfileStatus(row),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

const familyProfileSelect = `
  SELECT id::int AS id, display_name AS "displayName", relationship,
    member_type AS "memberType", authorization_type AS "authorizationType",
    authorization_policy_version AS "authorizationVersion",
    authorization_confirmed_at AS "authorizationConfirmedAt",
    authorization_revoked_at AS "authorizationRevokedAt", removed_at AS "removedAt",
    created_at AS "createdAt", updated_at AS "updatedAt"
  FROM family_profiles
`

async function recordFamilyProfileEvent(client, profileId, actorUserId, action, details = {}) {
  await client.query(
    `INSERT INTO family_profile_audit_events
       (family_profile_id, actor_user_id, action, details)
     VALUES ($1, $2, $3, $4::jsonb)`,
    [profileId, actorUserId, action, JSON.stringify(details)],
  )
}

app.get('/api/me/family', requireCustomer, async (request, response, next) => {
  try {
    const result = await pool.query(
      `${familyProfileSelect}
       WHERE owner_user_id = $1
       ORDER BY created_at, id`,
      [request.user.id],
    )
    response.json({ familyProfiles: result.rows.map(familyProfileRow) })
  } catch (error) {
    next(error)
  }
})

app.post('/api/me/family', requireCustomer, async (request, response, next) => {
  const body = request.body ?? {}
  const allowedFields = new Set(['displayName', 'relationship', 'memberType', 'authorizationConfirmed'])
  if (Object.keys(body).some((key) => !allowedFields.has(key))) {
    return response.status(400).json({ error: 'Only a name, relationship, member type, and authorization confirmation may be saved.' })
  }
  const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : ''
  const relationship = typeof body.relationship === 'string' ? body.relationship.trim() : ''
  const memberType = body.memberType
  if (displayName.length < 2 || displayName.length > 120) {
    return response.status(400).json({ error: 'Enter a family member name between 2 and 120 characters.' })
  }
  if (!relationship || relationship.length > 40) {
    return response.status(400).json({ error: 'Enter a relationship up to 40 characters.' })
  }
  if (!['adult', 'minor'].includes(memberType)) {
    return response.status(400).json({ error: 'Choose whether this family member is an adult or a minor.' })
  }
  if (body.authorizationConfirmed !== true) {
    return response.status(400).json({ error: 'Confirm that the adult has consented or that you are authorized to manage this minor.' })
  }

  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const authorizationType = memberType === 'adult' ? 'adult_consent' : 'guardian_authorization'
    const result = await client.query(
      `INSERT INTO family_profiles
         (owner_user_id, display_name, relationship, member_type, authorization_type)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id::int AS id, display_name AS "displayName", relationship,
         member_type AS "memberType", authorization_type AS "authorizationType",
         authorization_policy_version AS "authorizationVersion",
         authorization_confirmed_at AS "authorizationConfirmedAt",
         authorization_revoked_at AS "authorizationRevokedAt", removed_at AS "removedAt",
         created_at AS "createdAt", updated_at AS "updatedAt"`,
      [request.user.id, displayName, relationship, memberType, authorizationType],
    )
    const profile = result.rows[0]
    await recordFamilyProfileEvent(client, profile.id, request.user.id, 'created', {
      memberType,
      authorizationType,
      authorizationVersion: 'v1',
    })
    await client.query('COMMIT')
    response.status(201).json(familyProfileRow(profile))
  } catch (error) {
    if (client) await client.query('ROLLBACK')
    next(error)
  } finally {
    client?.release()
  }
})

app.patch('/api/me/family/:id', requireCustomer, async (request, response, next) => {
  const profileId = Number(request.params.id)
  if (!Number.isSafeInteger(profileId) || profileId < 1) return response.status(400).json({ error: 'Invalid family profile ID.' })
  const body = request.body ?? {}
  const allowedFields = new Set(['displayName', 'relationship'])
  if (!Object.keys(body).length || Object.keys(body).some((key) => !allowedFields.has(key))) {
    return response.status(400).json({ error: 'Update only the family member name or relationship.' })
  }
  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const existing = await client.query(
      `${familyProfileSelect}
       WHERE id = $1 AND owner_user_id = $2
       FOR UPDATE`,
      [profileId, request.user.id],
    )
    if (!existing.rowCount) {
      await client.query('ROLLBACK')
      return response.status(404).json({ error: 'Family profile was not found.' })
    }
    if (existing.rows[0].removedAt || existing.rows[0].authorizationRevokedAt) {
      await client.query('ROLLBACK')
      return response.status(409).json({ error: 'A removed or revoked family profile cannot be edited.' })
    }
    const displayName = Object.hasOwn(body, 'displayName')
      ? typeof body.displayName === 'string' ? body.displayName.trim() : ''
      : existing.rows[0].displayName
    const relationship = Object.hasOwn(body, 'relationship')
      ? typeof body.relationship === 'string' ? body.relationship.trim() : ''
      : existing.rows[0].relationship
    if (displayName.length < 2 || displayName.length > 120) {
      await client.query('ROLLBACK')
      return response.status(400).json({ error: 'Enter a family member name between 2 and 120 characters.' })
    }
    if (!relationship || relationship.length > 40) {
      await client.query('ROLLBACK')
      return response.status(400).json({ error: 'Enter a relationship up to 40 characters.' })
    }
    const updated = await client.query(
      `UPDATE family_profiles SET display_name = $3, relationship = $4, updated_at = now()
       WHERE id = $1 AND owner_user_id = $2
       RETURNING id::int AS id, display_name AS "displayName", relationship,
         member_type AS "memberType", authorization_type AS "authorizationType",
         authorization_policy_version AS "authorizationVersion",
         authorization_confirmed_at AS "authorizationConfirmedAt",
         authorization_revoked_at AS "authorizationRevokedAt", removed_at AS "removedAt",
         created_at AS "createdAt", updated_at AS "updatedAt"`,
      [profileId, request.user.id, displayName, relationship],
    )
    await recordFamilyProfileEvent(client, profileId, request.user.id, 'updated', {
      changedFields: Object.keys(body),
    })
    await client.query('COMMIT')
    response.json(familyProfileRow(updated.rows[0]))
  } catch (error) {
    if (client) await client.query('ROLLBACK')
    next(error)
  } finally {
    client?.release()
  }
})

app.post('/api/me/family/:id/revoke', requireCustomer, async (request, response, next) => {
  const profileId = Number(request.params.id)
  if (!Number.isSafeInteger(profileId) || profileId < 1) return response.status(400).json({ error: 'Invalid family profile ID.' })
  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const existing = await client.query(
      `${familyProfileSelect}
       WHERE id = $1 AND owner_user_id = $2
       FOR UPDATE`,
      [profileId, request.user.id],
    )
    if (!existing.rowCount || existing.rows[0].removedAt) {
      await client.query('ROLLBACK')
      return response.status(404).json({ error: 'Family profile was not found.' })
    }
    if (existing.rows[0].authorizationRevokedAt) {
      await client.query('COMMIT')
      return response.json(familyProfileRow(existing.rows[0]))
    }
    const updated = await client.query(
      `UPDATE family_profiles SET authorization_revoked_at = now(), updated_at = now()
       WHERE id = $1 AND owner_user_id = $2
       RETURNING id::int AS id, display_name AS "displayName", relationship,
         member_type AS "memberType", authorization_type AS "authorizationType",
         authorization_policy_version AS "authorizationVersion",
         authorization_confirmed_at AS "authorizationConfirmedAt",
         authorization_revoked_at AS "authorizationRevokedAt", removed_at AS "removedAt",
         created_at AS "createdAt", updated_at AS "updatedAt"`,
      [profileId, request.user.id],
    )
    await recordFamilyProfileEvent(client, profileId, request.user.id, 'authorization_revoked')
    await client.query('COMMIT')
    response.json(familyProfileRow(updated.rows[0]))
  } catch (error) {
    if (client) await client.query('ROLLBACK')
    next(error)
  } finally {
    client?.release()
  }
})

app.delete('/api/me/family/:id', requireCustomer, async (request, response, next) => {
  const profileId = Number(request.params.id)
  if (!Number.isSafeInteger(profileId) || profileId < 1) return response.status(400).json({ error: 'Invalid family profile ID.' })
  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const existing = await client.query(
      `${familyProfileSelect}
       WHERE id = $1 AND owner_user_id = $2
       FOR UPDATE`,
      [profileId, request.user.id],
    )
    if (!existing.rowCount) {
      await client.query('ROLLBACK')
      return response.status(404).json({ error: 'Family profile was not found.' })
    }
    if (existing.rows[0].removedAt) {
      await client.query('COMMIT')
      return response.json(familyProfileRow(existing.rows[0]))
    }
    const removed = await client.query(
      `UPDATE family_profiles
       SET display_name = 'Removed profile', relationship = 'removed',
         authorization_revoked_at = COALESCE(authorization_revoked_at, now()),
         removed_at = now(), updated_at = now()
       WHERE id = $1 AND owner_user_id = $2
       RETURNING id::int AS id, display_name AS "displayName", relationship,
         member_type AS "memberType", authorization_type AS "authorizationType",
         authorization_policy_version AS "authorizationVersion",
         authorization_confirmed_at AS "authorizationConfirmedAt",
         authorization_revoked_at AS "authorizationRevokedAt", removed_at AS "removedAt",
         created_at AS "createdAt", updated_at AS "updatedAt"`,
      [profileId, request.user.id],
    )
    await recordFamilyProfileEvent(client, profileId, request.user.id, 'removed')
    await client.query('COMMIT')
    response.json(familyProfileRow(removed.rows[0]))
  } catch (error) {
    if (client) await client.query('ROLLBACK')
    next(error)
  } finally {
    client?.release()
  }
})

app.get('/api/me/addresses', requireCustomer, async (request, response, next) => {
  try {
    const result = await pool.query(
      `SELECT id::int AS id, label, contact_phone AS "contactPhone", address, city, state,
        postal_code AS "postalCode", latitude, longitude, is_default AS "isDefault"
       FROM customer_addresses WHERE user_account_id = $1
       ORDER BY is_default DESC, id`,
      [request.user.id],
    )
    response.json({ addresses: result.rows })
  } catch (error) {
    next(error)
  }
})

function parseSavedAddress(body, existing = null) {
  const value = (key, fallback = '') => Object.hasOwn(body, key) ? body[key] : fallback
  const labelValue = value('label', existing?.label ?? '')
  if (typeof labelValue !== 'string') return { error: 'Enter a valid address label.' }
  const label = labelValue.trim()
  const contactPhoneValue = value('contactPhone', existing?.contactPhone ?? null)
  if (contactPhoneValue !== null && typeof contactPhoneValue !== 'string') {
    return { error: 'Enter a valid contact number.' }
  }
  const contactPhone = typeof contactPhoneValue === 'string' ? contactPhoneValue.trim() || null : null
  const addressValue = value('address', existing?.address ?? null)
  if (addressValue !== null && typeof addressValue !== 'string') return { error: 'Enter a valid street address.' }
  const streetAddress = typeof addressValue === 'string' ? addressValue.trim() : ''
  const localityValue = value('locality', '')
  if (typeof localityValue !== 'string') return { error: 'Enter a valid locality.' }
  const locality = localityValue.trim()
  const address = [streetAddress, locality].filter(Boolean).join(', ') || null
  const cityValue = value('city', existing?.city ?? null)
  if (cityValue !== null && typeof cityValue !== 'string') return { error: 'Enter a valid city.' }
  const city = typeof cityValue === 'string' ? cityValue.trim() || null : null
  const stateValue = value('state', existing?.state ?? null)
  if (stateValue !== null && typeof stateValue !== 'string') return { error: 'Enter a valid state.' }
  const state = typeof stateValue === 'string' ? stateValue.trim() || null : null
  const postalCodeValue = value('postalCode', existing?.postalCode ?? null)
  if (postalCodeValue !== null && typeof postalCodeValue !== 'string') return { error: 'Enter a valid postal code.' }
  const postalCode = typeof postalCodeValue === 'string' ? postalCodeValue.trim() || null : null
  if (postalCode && !isValidIndianPostalCode(postalCode)) {
    return { error: 'Enter a valid 6-digit Indian PIN code.' }
  }
  const latitude = value('latitude', existing?.latitude ?? null)
  const longitude = value('longitude', existing?.longitude ?? null)
  const isDefault = value('isDefault', existing?.isDefault ?? false)
  if (!label || label.length > 60) return { error: 'Enter an address label up to 60 characters.' }
  if (locality.length > 120 || (address?.length ?? 0) > 500 || (city?.length ?? 0) > 120 || (state?.length ?? 0) > 120 || (postalCode?.length ?? 0) > 30) {
    return { error: 'Address details exceed the allowed length.' }
  }
  if (contactPhone && !isValidIndianMobileNumber(contactPhone)) {
    return { error: 'Enter a 10-digit Indian mobile number without the +91 country code.' }
  }
  if ((latitude === null) !== (longitude === null) ||
      (latitude !== null && (typeof latitude !== 'number' || !Number.isFinite(latitude) || latitude < -90 || latitude > 90)) ||
      (longitude !== null && (typeof longitude !== 'number' || !Number.isFinite(longitude) || longitude < -180 || longitude > 180))) {
    return { error: 'Enter valid latitude and longitude coordinates.' }
  }
  if (!address && (latitude === null || longitude === null)) {
    return { error: 'Enter a street address or use GPS to save coordinates.' }
  }
  if (typeof isDefault !== 'boolean') return { error: 'Choose whether this is your default address.' }
  return { value: { label, contactPhone, address, streetAddress, locality, city, state, postalCode, latitude, longitude, isDefault } }
}

app.post('/api/me/addresses', requireCustomer, async (request, response, next) => {
  const parsed = parseSavedAddress(request.body ?? {})
  if (parsed.error) return response.status(400).json({ error: parsed.error })
  if (!parsed.value.streetAddress || !parsed.value.locality || !parsed.value.city ||
      !isValidIndianPostalCode(parsed.value.postalCode ?? '')) {
    return response.status(400).json({ error: 'Enter a street address, locality, city, and valid 6-digit PIN code.' })
  }
  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    await client.query('SELECT id FROM user_accounts WHERE id = $1 FOR UPDATE', [request.user.id])
    const hasDefault = await client.query(
      'SELECT 1 FROM customer_addresses WHERE user_account_id = $1 AND is_default LIMIT 1',
      [request.user.id],
    )
    const address = parsed.value
    const isDefault = address.isDefault || !hasDefault.rowCount
    if (isDefault) {
      await client.query('UPDATE customer_addresses SET is_default = false WHERE user_account_id = $1', [request.user.id])
    }
    const result = await client.query(
      `INSERT INTO customer_addresses
        (user_account_id, label, contact_phone, address, city, state, postal_code,
         latitude, longitude, is_default)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id::int AS id, label, contact_phone AS "contactPhone", address, city, state,
         postal_code AS "postalCode", latitude, longitude, is_default AS "isDefault"`,
      [request.user.id, address.label, address.contactPhone, address.address, address.city,
        address.state, address.postalCode, address.latitude, address.longitude, isDefault],
    )
    await client.query('COMMIT')
    response.status(201).json(result.rows[0])
  } catch (error) {
    if (client) await client.query('ROLLBACK')
    next(error)
  } finally {
    client?.release()
  }
})

app.patch('/api/me/addresses/:id', requireCustomer, async (request, response, next) => {
  const addressId = Number(request.params.id)
  if (!Number.isSafeInteger(addressId) || addressId < 1) return response.status(400).json({ error: 'Invalid address ID.' })
  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    await client.query('SELECT id FROM user_accounts WHERE id = $1 FOR UPDATE', [request.user.id])
    const existing = await client.query(
      `SELECT id::int AS id, label, contact_phone AS "contactPhone", address, city, state,
        postal_code AS "postalCode", latitude, longitude, is_default AS "isDefault"
       FROM customer_addresses WHERE id = $1 AND user_account_id = $2 FOR UPDATE`,
      [addressId, request.user.id],
    )
    if (!existing.rowCount) {
      await client.query('ROLLBACK')
      return response.status(404).json({ error: 'Saved address was not found.' })
    }
    const parsed = parseSavedAddress(request.body ?? {}, existing.rows[0])
    if (parsed.error) {
      await client.query('ROLLBACK')
      return response.status(400).json({ error: parsed.error })
    }
    const address = parsed.value
    if (address.isDefault) {
      await client.query(
        'UPDATE customer_addresses SET is_default = false WHERE user_account_id = $1 AND id <> $2',
        [request.user.id, addressId],
      )
    }
    const updated = await client.query(
      `UPDATE customer_addresses SET label = $3, contact_phone = $4, address = $5,
        city = $6, state = $7, postal_code = $8, latitude = $9, longitude = $10,
        is_default = $11
       WHERE id = $1 AND user_account_id = $2
       RETURNING id::int AS id, label, contact_phone AS "contactPhone", address, city, state,
         postal_code AS "postalCode", latitude, longitude, is_default AS "isDefault"`,
      [addressId, request.user.id, address.label, address.contactPhone, address.address,
        address.city, address.state, address.postalCode, address.latitude, address.longitude, address.isDefault],
    )
    await client.query('COMMIT')
    response.json(updated.rows[0])
  } catch (error) {
    if (client) await client.query('ROLLBACK')
    next(error)
  } finally {
    client?.release()
  }
})

app.get('/api/customer/profile', requireCustomer, async (request, response, next) => {
  try {
    const result = await pool.query(
      `SELECT id, label, address, city, state, postal_code AS "postalCode", latitude, longitude
       FROM customer_addresses WHERE user_account_id = $1
       ORDER BY is_default DESC, id`,
      [request.user.id],
    )
    response.json({ user: request.user, addresses: result.rows })
  } catch (error) {
    next(error)
  }
})

app.put('/api/customer/profile', requireCustomer, async (request, response, next) => {
  const body = request.body ?? {}
  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : ''
  const phone = typeof body.phone === 'string' ? body.phone.trim() || null : null
  const address = typeof body.address === 'string' ? body.address.trim() : ''
  const city = typeof body.city === 'string' ? body.city.trim() : ''
  const state = typeof body.state === 'string' ? body.state.trim() : ''
  if (Object.hasOwn(body, 'postalCode') && typeof body.postalCode !== 'string') {
    return response.status(400).json({ error: 'Enter a valid 6-digit Indian PIN code.' })
  }
  const postalCode = typeof body.postalCode === 'string' ? body.postalCode.trim() : ''
  if (postalCode && !isValidIndianPostalCode(postalCode)) {
    return response.status(400).json({ error: 'Enter a valid 6-digit Indian PIN code.' })
  }
  const locationProvided = Object.hasOwn(body, 'latitude') || Object.hasOwn(body, 'longitude')
  const latitude = body.latitude ?? null
  const longitude = body.longitude ?? null
  if (fullName.length < 2 || fullName.length > 120) {
    return response.status(400).json({ error: 'Enter a name between 2 and 120 characters.' })
  }
  if (phone && !isValidIndianMobileNumber(phone)) {
    return response.status(400).json({ error: 'Enter a 10-digit Indian mobile number without the +91 country code.' })
  }
  if (
    locationProvided &&
    ((latitude === null) !== (longitude === null) ||
      (latitude !== null && (typeof latitude !== 'number' || !Number.isFinite(latitude) || latitude < -90 || latitude > 90)) ||
      (longitude !== null && (typeof longitude !== 'number' || !Number.isFinite(longitude) || longitude < -180 || longitude > 180)))
  ) {
    return response.status(400).json({ error: 'Enter valid latitude and longitude coordinates.' })
  }

  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const accountResult = await client.query(
      `UPDATE user_accounts SET full_name = $2, phone = $3, updated_at = now()
       WHERE id = $1 AND role = 'customer'
       RETURNING id, role, email, full_name, phone, pharmacy_id`,
      [request.user.id, fullName, phone],
    )
    await client.query(
      `UPDATE customers SET full_name = $2, phone = $3
       WHERE user_account_id = $1`,
      [request.user.id, fullName, phone],
    )
    const hasLocation = latitude !== null && longitude !== null
    const hasManualAddress = Boolean(address || city || state || postalCode)
    if (hasLocation || hasManualAddress) {
      const existing = await client.query(
        `UPDATE customer_addresses SET address = $2, city = $3, state = $4, postal_code = $5,
           latitude = CASE WHEN $6 THEN $7 ELSE latitude END,
           longitude = CASE WHEN $6 THEN $8 ELSE longitude END
         WHERE user_account_id = $1 AND is_default
         RETURNING id`,
        [
          request.user.id,
          address,
          city || null,
          state || null,
          postalCode || null,
          locationProvided,
          latitude,
          longitude,
        ],
      )
      if (!existing.rowCount) {
        await client.query(
          `INSERT INTO customer_addresses (user_account_id, address, city, state, postal_code, latitude, longitude, is_default)
           VALUES ($1, $2, $3, $4, $5, $6, $7, true)`,
          [
            request.user.id,
            address,
            city || null,
            state || null,
            postalCode || null,
            locationProvided ? latitude : null,
            locationProvided ? longitude : null,
          ],
        )
      }
    } else if (locationProvided) {
      await client.query(
        'DELETE FROM customer_addresses WHERE user_account_id = $1 AND is_default',
        [request.user.id],
      )
    }
    await client.query('COMMIT')
    const account = await findAccount(accountResult.rows[0].email)
    const user = publicAccount(account)
    authSessions.get(request.sessionToken).user = user
    const addresses = await pool.query(
      `SELECT id, label, address, city, state, postal_code AS "postalCode", latitude, longitude
       FROM customer_addresses WHERE user_account_id = $1
       ORDER BY is_default DESC, id`,
      [request.user.id],
    )
    response.json({ user, addresses: addresses.rows })
  } catch (error) {
    if (client) await client.query('ROLLBACK')
    if (error.code === '23505') {
      return response.status(409).json({ error: 'That phone number is already in use.' })
    }
    next(error)
  } finally {
    client?.release()
  }
})

const inventoryTodayExpression = "(now() AT TIME ZONE 'UTC')::date"

const availableStockExpression = `CASE
  WHEN EXISTS (SELECT 1 FROM inventory_batches ib WHERE ib.medicine_id = m.id)
    THEN LEAST(m.stock, COALESCE((
      SELECT SUM(ib.quantity_remaining - ib.quantity_blocked)::int
      FROM inventory_batches ib
      WHERE ib.medicine_id = m.id
        AND ib.quantity_remaining > ib.quantity_blocked
        AND (ib.expiry_date IS NULL OR ib.expiry_date >= ${inventoryTodayExpression})
    ), 0))
  WHEN m.expiry_date IS NOT NULL AND m.expiry_date < ${inventoryTodayExpression} THEN 0
  ELSE m.stock
END`

const medicineQuery = `
  SELECT
    m.id::int AS id, m.pharmacy_id::int AS "pharmacyId", p.name AS "pharmacyName",
    m.name, COALESCE(c.name, 'Uncategorized') AS category,
    m.catalogue_product_id::int AS "catalogueProductId",
    m.brand_name AS "brandName", m.generic_name AS "genericName", m.composition,
    m.barcode, m.strength,
    m.dosage_form AS "dosageForm", m.pack_quantity AS "packQuantity", m.pack_unit AS "packUnit",
    m.pack, m.price::float8 AS price, m.mrp::float8 AS mrp, m.stock,
    ${availableStockExpression}::int AS "availableQuantity", m.reorder_level AS "reorderLevel",
    to_char(m.expiry_date, 'YYYY-MM-DD') AS expiry, m.sku,
    m.manufacturer, m.batch_number AS "batchNumber", m.gst_rate::float8 AS "gstRate",
    m.hsn_code AS "hsnCode", m.prescription_required AS "prescriptionRequired",
    m.description, m.image_url AS "imageUrl",
    m.customer_listing_status AS "customerListingStatus",
    m.customer_listing_review_reason AS "customerListingReviewReason",
    m.customer_listing_submitted_at AS "customerListingSubmittedAt",
    m.is_active AS "isActive", m.is_active AS available
  FROM medicines m
  LEFT JOIN categories c ON c.id = m.category_id
  JOIN pharmacies p ON p.id = m.pharmacy_id
`

function medicineInput(body, { includeInventory = true } = {}) {
  const input = body && typeof body === 'object' && !Array.isArray(body) ? body : {}
  const catalogueProductId = input.catalogueProductId === undefined || input.catalogueProductId === null || input.catalogueProductId === ''
    ? null
    : Number(input.catalogueProductId)
  if (catalogueProductId !== null && (!Number.isSafeInteger(catalogueProductId) || catalogueProductId < 1)) {
    return { error: 'Choose a valid approved catalogue product.' }
  }
  const name = typeof input.name === 'string' ? input.name.trim() : ''
  const category = typeof input.category === 'string' ? input.category.trim() : ''
  const pack = typeof input.pack === 'string' ? input.pack.trim() : ''
  const brandName = typeof input.brandName === 'string' ? input.brandName.trim() || name : name
  const genericName = typeof input.genericName === 'string' ? input.genericName.trim() : ''
  const strength = typeof input.strength === 'string' ? input.strength.trim() : ''
  const dosageForm = typeof input.dosageForm === 'string' ? input.dosageForm.trim() : ''
  const packQuantity = Number(input.packQuantity)
  const packUnit = typeof input.packUnit === 'string' ? input.packUnit.trim() : ''
  const price = Number(input.price)
  const stock = includeInventory ? Number(input.stock) : undefined
  const reorderLevel = input.reorderLevel === undefined
    ? includeInventory ? 10 : undefined
    : Number(input.reorderLevel)
  const expiry = input.expiry ? String(input.expiry).slice(0, 10) : null
  const sku = typeof input.sku === 'string' ? input.sku.trim() : ''
  const batchNumber = typeof input.batchNumber === 'string' ? input.batchNumber.trim() : ''
  const hsnCode = typeof input.hsnCode === 'string' ? input.hsnCode.trim() : ''
  const imageUrl = typeof input.imageUrl === 'string' ? input.imageUrl.trim() : ''
  const composition = typeof input.composition === 'string' ? input.composition.trim() : ''
  const barcode = typeof input.barcode === 'string' ? input.barcode.trim() : ''
  const mrp = input.mrp === undefined || input.mrp === null || input.mrp === '' ? null : Number(input.mrp)
  const purchasePrice = input.purchasePrice === undefined || input.purchasePrice === null || input.purchasePrice === ''
    ? null
    : Number(input.purchasePrice)
  const manufacturingDate = input.manufacturingDate ? String(input.manufacturingDate).slice(0, 10) : null

  if (!catalogueProductId && (!name || !category || !pack || !brandName || !genericName || !strength || !dosageForm || !packUnit)) {
    return { error: 'Name, category, pack label, product identity, strength, dosage form, and pack unit are required.' }
  }
  if ([name, category, pack, brandName, genericName, strength, dosageForm, packUnit].some((value) => value.length > 200)) {
    return { error: 'Medicine details must be 200 characters or fewer.' }
  }
  if (!catalogueProductId && (!Number.isSafeInteger(packQuantity) || packQuantity < 1 || packQuantity > 100000)) {
    return { error: 'Pack quantity must be a whole number between 1 and 100000.' }
  }
  if (!Number.isFinite(price) || price <= 0 || price > 9999999999.99 ||
      Math.abs(price * 100 - Math.round(price * 100)) > 0.000001) {
    return { error: 'Price must be greater than zero with no more than two decimal places.' }
  }
  if (includeInventory && (!Number.isSafeInteger(stock) || stock < 0 || stock > 2147483647)) {
    return { error: 'Stock must be a non-negative whole number within the supported range.' }
  }
  if (includeInventory && stock > 0 && !batchNumber) {
    return { error: 'Enter the actual batch number when recording opening stock.' }
  }
  if (includeInventory && stock > 0 && !expiry) {
    return { error: 'Enter the expiry date when recording opening stock.' }
  }
  if (reorderLevel !== undefined && (!Number.isSafeInteger(reorderLevel) || reorderLevel < 0 || reorderLevel > 2147483647)) {
    return { error: 'Reorder level must be a non-negative whole number within the supported range.' }
  }
  if (input.prescriptionRequired !== undefined && typeof input.prescriptionRequired !== 'boolean') {
    return { error: 'Prescription-required status must be a boolean.' }
  }
  if (input.isActive !== undefined && typeof input.isActive !== 'boolean') {
    return { error: 'Listing status must be a boolean.' }
  }
  if (sku && (sku.length > 100 || !/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(sku))) {
    return { error: 'SKU must start with a letter or number and contain only letters, numbers, dots, underscores, slashes, or hyphens.' }
  }
  if (batchNumber && (batchNumber.length > 100 || !/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(batchNumber))) {
    return { error: 'Batch number must start with a letter or number and contain only letters, numbers, dots, underscores, slashes, or hyphens.' }
  }
  if (hsnCode && !/^(?:\d{4}|\d{6}|\d{8})$/.test(hsnCode)) {
    return { error: 'HSN code must contain 4, 6, or 8 digits.' }
  }
  if (composition.length > 500) return { error: 'Composition must be 500 characters or fewer.' }
  if (barcode && (barcode.length > 100 || !/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(barcode))) {
    return { error: 'Barcode must start with a letter or number and contain only letters, numbers, dots, underscores, slashes, or hyphens.' }
  }
  if (mrp !== null && (!Number.isFinite(mrp) || mrp < price || mrp > 9999999999.99 ||
      Math.abs(mrp * 100 - Math.round(mrp * 100)) > 0.000001)) {
    return { error: 'MRP must be at least the sale price and have no more than two decimal places.' }
  }
  if (purchasePrice !== null && (!Number.isFinite(purchasePrice) || purchasePrice < 0 ||
      purchasePrice > 9999999999.99 ||
      Math.abs(purchasePrice * 100 - Math.round(purchasePrice * 100)) > 0.000001)) {
    return { error: 'Purchase cost must be a non-negative amount with no more than two decimal places.' }
  }
  const parsedManufacturingDate = manufacturingDate
    ? new Date(`${manufacturingDate}T00:00:00.000Z`)
    : null
  if (manufacturingDate &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(manufacturingDate) ||
       Number.isNaN(parsedManufacturingDate?.getTime()) ||
       parsedManufacturingDate?.toISOString().slice(0, 10) !== manufacturingDate ||
       (expiry && manufacturingDate > expiry))) {
    return { error: 'Manufacturing date must be valid and no later than the expiry date.' }
  }
  if (imageUrl.length > 2048 ||
      (imageUrl && !isValidProductImageUrl(imageUrl))) {
    return { error: 'Image URL must be a secure HTTPS URL or a valid application image path.' }
  }
  const parsedExpiry = expiry ? new Date(`${expiry}T00:00:00.000Z`) : null
  if (
    expiry &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(expiry) ||
      Number.isNaN(parsedExpiry?.getTime()) ||
      parsedExpiry?.toISOString().slice(0, 10) !== expiry)
  ) {
    return { error: 'Expiry date must be a valid YYYY-MM-DD date.' }
  }

  return {
    value: {
      catalogueProductId,
      name,
      category,
      pack,
      brandName,
      genericName,
      strength,
      dosageForm,
      packQuantity,
      packUnit,
      price,
      stock,
      reorderLevel,
      expiry,
      sku: sku || null,
      manufacturer: typeof input.manufacturer === 'string' ? input.manufacturer.trim() || null : null,
      composition: composition || null,
      barcode: barcode || null,
      mrp,
      purchasePrice,
      manufacturingDate,
      batchNumber: batchNumber || null,
      gstRate: Number(input.gstRate ?? 0),
      hsnCode: hsnCode || null,
      prescriptionRequired: input.prescriptionRequired === true,
      description: typeof input.description === 'string' ? input.description.trim() || null : null,
      imageUrl: imageUrl || null,
      isActive: typeof input.isActive === 'boolean' ? input.isActive : null,
    },
  }
}

function isValidProductImageUrl(imageUrl) {
  if (imageUrl.startsWith('/') && !imageUrl.startsWith('//') && !imageUrl.includes('\\')) {
    return !imageUrl.split('/').includes('..')
  }
  try {
    const url = new URL(imageUrl)
    return url.protocol === 'https:' && !url.username && !url.password
  } catch {
    return false
  }
}

async function loadApprovedCatalogueProduct(executor, catalogueProductId) {
  const result = await executor.query(
    `SELECT cp.id::int AS id, cp.name, cp.brand_name AS "brandName",
       cp.generic_name AS "genericName", cp.composition, cp.barcode,
       cp.reference_image_url AS "referenceImageUrl", cp.strength, f.name AS "dosageForm",
       cp.pack_quantity AS "packQuantity", cp.pack_unit AS "packUnit",
       cp.manufacturer, cp.prescription_required AS "prescriptionRequired",
       c.name AS category
     FROM medicine_catalogue_products cp
     JOIN categories c ON c.id = cp.category_id AND c.is_active
     JOIN medicine_dosage_forms f ON f.id = cp.dosage_form_id AND f.is_active
     WHERE cp.id = $1 AND cp.status = 'approved'
       AND NOT EXISTS (SELECT 1 FROM categories child WHERE child.parent_id = c.id AND child.is_active)
       AND NOT EXISTS (SELECT 1 FROM medicine_dosage_forms child WHERE child.parent_id = f.id AND child.is_active)`,
    [catalogueProductId],
  )
  return result.rows[0] ?? null
}

function medicineIdFromRoute(rawId) {
  if (typeof rawId !== 'string' || !/^[1-9]\d*$/.test(rawId)) return null
  const id = Number(rawId)
  return Number.isSafeInteger(id) ? id : null
}

function stockReceiptInput(body) {
  const input = body && typeof body === 'object' && !Array.isArray(body) ? body : {}
  const medicineId = input.medicineId
  const supplierName = typeof input.supplierName === 'string' ? input.supplierName.trim() : ''
  const batchNumber = typeof input.batchNumber === 'string' ? input.batchNumber.trim() : ''
  const quantityReceived = typeof input.quantityReceived === 'number' ||
    (typeof input.quantityReceived === 'string' && input.quantityReceived.trim() !== '')
    ? Number(input.quantityReceived)
    : Number.NaN
  const purchasePrice = typeof input.purchasePrice === 'number' ||
    (typeof input.purchasePrice === 'string' && input.purchasePrice.trim() !== '')
    ? Number(input.purchasePrice)
    : Number.NaN
  const manufacturingDate = typeof input.manufacturingDate === 'string' ? input.manufacturingDate.trim() : ''
  const parsedManufacturingDate = manufacturingDate
    ? new Date(`${manufacturingDate}T00:00:00.000Z`)
    : null
  const expiryDate = typeof input.expiryDate === 'string' ? input.expiryDate.trim() : ''
  const parsedExpiry = expiryDate ? new Date(`${expiryDate}T00:00:00.000Z`) : null

  if (!Number.isSafeInteger(medicineId) || medicineId < 1) {
    return { error: 'Choose a valid medicine for this receipt.' }
  }
  if (!supplierName || supplierName.length > 200) {
    return { error: 'Supplier name is required and must be 200 characters or fewer.' }
  }
  if (batchNumber.length > 100 || !/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(batchNumber)) {
    return { error: 'Lot number must start with a letter or number and contain only letters, numbers, dots, underscores, slashes, or hyphens.' }
  }
  if (!Number.isSafeInteger(quantityReceived) || quantityReceived < 1 || quantityReceived > 2147483647) {
    return { error: 'Received quantity must be a positive whole number within the supported range.' }
  }
  if (!Number.isFinite(purchasePrice) || purchasePrice < 0 || purchasePrice > 9999999999.99 ||
      Math.abs(purchasePrice * 100 - Math.round(purchasePrice * 100)) > 0.000001) {
    return { error: 'Purchase price must be a non-negative amount with no more than two decimal places.' }
  }
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate) ||
    Number.isNaN(parsedExpiry?.getTime()) ||
    parsedExpiry?.toISOString().slice(0, 10) !== expiryDate
  ) {
    return { error: 'Expiry date must be a valid YYYY-MM-DD date.' }
  }
  if (manufacturingDate &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(manufacturingDate) ||
       Number.isNaN(parsedManufacturingDate?.getTime()) ||
       parsedManufacturingDate?.toISOString().slice(0, 10) !== manufacturingDate ||
       manufacturingDate > expiryDate)) {
    return { error: 'Manufacturing date must be a valid date no later than the expiry date.' }
  }

  return {
    value: {
      medicineId,
      supplierName,
      batchNumber,
      quantityReceived,
      purchasePrice,
      manufacturingDate: manufacturingDate || null,
      expiryDate,
    },
  }
}

function inventoryAuditInput(body) {
  const input = body && typeof body === 'object' && !Array.isArray(body) ? body : {}
  const reason = typeof input.reason === 'string' ? input.reason.trim() : ''
  const mode = input.mode === undefined ? 'count' : input.mode
  if (!['count', 'adjustment'].includes(mode)) {
    return { error: 'Choose a supported inventory count or adjustment mode.' }
  }
  if (reason.length < 3 || reason.length > 1000) {
    return { error: 'Provide an inventory count reason between 3 and 1000 characters.' }
  }
  if (!Array.isArray(input.items) || input.items.length < 1 || input.items.length > 100) {
    return { error: 'Count between 1 and 100 inventory batches per session.' }
  }

  const items = input.items.map((item) => mode === 'adjustment'
    ? {
        medicineId: item?.medicineId,
        batchId: item?.batchId,
        quantity: item?.quantity,
        direction: item?.direction,
        stockCondition: item?.stockCondition,
      }
    : {
        medicineId: item?.medicineId,
        batchId: item?.batchId,
        countedQuantity: item?.countedQuantity,
        countedSellableQuantity: item?.countedSellableQuantity,
      })
  if (mode === 'count' && items.some((item) =>
    !Number.isSafeInteger(item.medicineId) || item.medicineId < 1 ||
    !Number.isSafeInteger(item.batchId) || item.batchId < 1 ||
    !Number.isSafeInteger(item.countedQuantity) || item.countedQuantity < 0 || item.countedQuantity > 2147483647 ||
    !Number.isSafeInteger(item.countedSellableQuantity) || item.countedSellableQuantity < 0 ||
    item.countedSellableQuantity > item.countedQuantity
  )) {
    return { error: 'Each counted batch needs valid non-negative physical and sellable quantities.' }
  }
  if (mode === 'adjustment' && items.some((item) =>
    !Number.isSafeInteger(item.medicineId) || item.medicineId < 1 ||
    !Number.isSafeInteger(item.batchId) || item.batchId < 1 ||
    !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 2147483647 ||
    !['increase', 'decrease'].includes(item.direction) ||
    !['sellable', 'non_sellable'].includes(item.stockCondition)
  )) {
    return { error: 'Each adjustment needs a positive whole quantity, direction, and supported stock condition.' }
  }
  if (new Set(items.map((item) => item.batchId)).size !== items.length) {
    return { error: 'A batch can appear only once in an inventory count session.' }
  }

  return { value: { mode, reason, items } }
}

async function categoryId(client, name) {
  const result = await client.query(
    `SELECT category.id FROM categories category
     WHERE lower(btrim(category.name)) = lower(btrim($1))
       AND category.is_active
       AND NOT EXISTS (
         SELECT 1 FROM categories child
         WHERE child.parent_id = category.id AND child.is_active
       )
     LIMIT 1`,
    [name],
  )
  return result.rows[0]?.id ?? null
}

function supplierInput(body, { allowActive = false } = {}) {
  const allowedFields = new Set([
    'name', 'contactName', 'phone', 'email', 'address', 'gstin',
    ...(allowActive ? ['isActive'] : []),
  ])
  if (
    !body || typeof body !== 'object' || Array.isArray(body) ||
    Object.keys(body).some((key) => !allowedFields.has(key))
  ) return { error: 'The supplier includes unsupported fields.' }

  const name = typeof body.name === 'string' ? body.name.trim() : ''
  const contactName = typeof body.contactName === 'string' ? body.contactName.trim() || null : null
  const phone = typeof body.phone === 'string' ? body.phone.trim() || null : null
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() || null : null
  const address = typeof body.address === 'string' ? body.address.trim() || null : null
  const gstin = typeof body.gstin === 'string' ? body.gstin.trim().toUpperCase() || null : null
  if (!name || name.length > 160) return { error: 'Supplier name is required and must be 160 characters or fewer.' }
  if (contactName && contactName.length > 120) return { error: 'Contact name must be 120 characters or fewer.' }
  if (address && address.length > 500) return { error: 'Supplier address must be 500 characters or fewer.' }
  if (phone && (!/^[+()\d .-]{7,24}$/.test(phone) || phone.replace(/\D/g, '').length < 7 ||
      phone.replace(/\D/g, '').length > 15)) {
    return { error: 'Enter a valid supplier phone number.' }
  }
  if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    return { error: 'Enter a valid supplier email address.' }
  }
  if (!phone && !email) return { error: 'Enter at least one supplier contact method: phone or email.' }
  if (gstin && !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin)) {
    return { error: 'Enter a valid 15-character GSTIN.' }
  }
  if (allowActive && body.isActive !== undefined && typeof body.isActive !== 'boolean') {
    return { error: 'Supplier active status must be true or false.' }
  }
  return {
    value: {
      name, contactName, phone, email, address, gstin,
      isActive: body.isActive ?? true,
    },
  }
}

function purchaseOrderInput(body) {
  if (
    !body || typeof body !== 'object' || Array.isArray(body) ||
    Object.keys(body).some((key) => !['supplierId', 'lines'].includes(key))
  ) return { error: 'The purchase order includes unsupported fields.' }
  if (!Number.isSafeInteger(body.supplierId) || body.supplierId < 1) {
    return { error: 'Choose a valid supplier.' }
  }
  if (!Array.isArray(body.lines) || body.lines.length < 1 || body.lines.length > 100) {
    return { error: 'Add between 1 and 100 medicine lines to the purchase order.' }
  }
  const lines = []
  let orderTotalCents = 0
  for (const line of body.lines) {
    const unitCostCents = priceToCents(line?.quotedUnitCost)
    if (
      !line || typeof line !== 'object' || Array.isArray(line) ||
      Object.keys(line).some((key) => !['medicineId', 'orderedQuantity', 'quotedUnitCost'].includes(key)) ||
      !Number.isSafeInteger(line.medicineId) || line.medicineId < 1 ||
      !Number.isSafeInteger(line.orderedQuantity) || line.orderedQuantity < 1 ||
      line.orderedQuantity > 1000000 || unitCostCents === null || unitCostCents > 999999999999
    ) return { error: 'Each line needs a valid medicine, quantity, and non-negative quoted unit cost.' }
    const lineTotalCents = line.orderedQuantity * unitCostCents
    if (!Number.isSafeInteger(lineTotalCents) || lineTotalCents > 999999999999) {
      return { error: 'A purchase-order line total exceeds the supported amount.' }
    }
    orderTotalCents += lineTotalCents
    if (!Number.isSafeInteger(orderTotalCents) || orderTotalCents > 999999999999) {
      return { error: 'The purchase-order total exceeds the supported amount.' }
    }
    lines.push({
      medicineId: line.medicineId,
      orderedQuantity: line.orderedQuantity,
      quotedUnitCostCents: unitCostCents,
    })
  }
  if (new Set(lines.map((line) => line.medicineId)).size !== lines.length) {
    return { error: 'Each medicine can appear only once in a purchase order.' }
  }
  return { value: { supplierId: body.supplierId, lines } }
}

function parseIsoDate(value, { allowNull = false } = {}) {
  if (allowNull && (value === null || value === undefined || value === '')) return null
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const parsed = new Date(`${value}T00:00:00.000Z`)
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value ? null : value
}

function purchaseReceiptInput(body) {
  const allowedFields = new Set([
    'supplierInvoiceNumber', 'supplierInvoiceDate', 'supplierInvoiceTotal',
    'otherCharges', 'reconciliationNote', 'lines',
  ])
  if (
    !body || typeof body !== 'object' || Array.isArray(body) ||
    Object.keys(body).some((key) => !allowedFields.has(key))
  ) return { error: 'The stock receipt includes unsupported fields.' }

  const supplierInvoiceNumber = typeof body.supplierInvoiceNumber === 'string'
    ? body.supplierInvoiceNumber.trim()
    : ''
  const supplierInvoiceDate = parseIsoDate(body.supplierInvoiceDate)
  const invoiceTotalCents = priceToCents(body.supplierInvoiceTotal)
  const otherChargesCents = priceToCents(body.otherCharges ?? 0)
  const reconciliationNote = typeof body.reconciliationNote === 'string'
    ? body.reconciliationNote.trim() || null
    : null
  if (!supplierInvoiceNumber || supplierInvoiceNumber.length > 120) {
    return { error: 'Enter a supplier invoice number up to 120 characters.' }
  }
  if (!supplierInvoiceDate || supplierInvoiceDate > new Date().toISOString().slice(0, 10)) {
    return { error: 'Enter a valid supplier invoice date that is not in the future.' }
  }
  if (invoiceTotalCents === null || invoiceTotalCents > 999999999999 ||
      otherChargesCents === null || otherChargesCents > 999999999999) {
    return { error: 'Invoice total and other charges must be valid non-negative amounts.' }
  }
  if (reconciliationNote && reconciliationNote.length > 500) {
    return { error: 'The reconciliation note must be 500 characters or fewer.' }
  }
  if (!Array.isArray(body.lines) || body.lines.length < 1 || body.lines.length > 100) {
    return { error: 'Add at least one received purchase-order line.' }
  }
  const lines = []
  for (const line of body.lines) {
    const unitCostCents = priceToCents(line?.unitCost)
    const expiryDate = parseIsoDate(line?.expiryDate)
    if (
      !line || typeof line !== 'object' || Array.isArray(line) ||
      Object.keys(line).some((key) => !['purchaseOrderItemId', 'quantity', 'batchNumber', 'expiryDate', 'unitCost'].includes(key)) ||
      !Number.isSafeInteger(line.purchaseOrderItemId) || line.purchaseOrderItemId < 1 ||
      !Number.isSafeInteger(line.quantity) || line.quantity < 1 || line.quantity > 1000000 ||
      typeof line.batchNumber !== 'string' || !line.batchNumber.trim() || line.batchNumber.trim().length > 100 ||
      !expiryDate || expiryDate < new Date().toISOString().slice(0, 10) ||
      unitCostCents === null || unitCostCents > 999999999999
    ) return { error: 'Each received line needs a valid order line, quantity, batch number, future expiry date, and unit cost.' }
    lines.push({
      purchaseOrderItemId: line.purchaseOrderItemId,
      quantity: line.quantity,
      batchNumber: line.batchNumber.trim(),
      expiryDate,
      unitCostCents,
    })
  }
  if (new Set(lines.map((line) => line.purchaseOrderItemId)).size !== lines.length) {
    return { error: 'Each purchase-order line can be received only once per receipt.' }
  }
  if (new Set(lines.map((line) => line.batchNumber.toLowerCase())).size !== lines.length) {
    return { error: 'Use a distinct batch number for each received line.' }
  }
  return {
    value: {
      supplierInvoiceNumber,
      supplierInvoiceDate,
      invoiceTotalCents,
      otherChargesCents,
      reconciliationNote,
      lines,
    },
  }
}

function purchaseReceiptCorrectionInput(body) {
  const allowedFields = new Set(['lines', 'supplierInvoiceTotal', 'otherCharges', 'reconciliationNote'])
  if (
    !body || typeof body !== 'object' || Array.isArray(body) ||
    Object.keys(body).some((key) => !allowedFields.has(key))
  ) return { error: 'The receipt correction includes unsupported fields.' }
  const reconciliationNote = typeof body.reconciliationNote === 'string'
    ? body.reconciliationNote.trim()
    : ''
  if (!reconciliationNote || reconciliationNote.length > 500) {
    return { error: 'A correction reason up to 500 characters is required.' }
  }
  if (!Array.isArray(body.lines) || body.lines.length < 1 || body.lines.length > 100) {
    return { error: 'Specify at least one receipt line to correct.' }
  }
  const lines = []
  for (const line of body.lines) {
    if (
      !line || typeof line !== 'object' || Array.isArray(line) ||
      Object.keys(line).some((key) => !['receiptItemId', 'quantity'].includes(key)) ||
      !Number.isSafeInteger(line.receiptItemId) || line.receiptItemId < 1 ||
      !Number.isSafeInteger(line.quantity) || line.quantity < 0 || line.quantity > 1000000
    ) return { error: 'Each correction needs a valid receipt line and a non-negative whole quantity.' }
    lines.push({ receiptItemId: line.receiptItemId, quantity: line.quantity })
  }
  if (new Set(lines.map((line) => line.receiptItemId)).size !== lines.length) {
    return { error: 'Each receipt line can be corrected only once per request.' }
  }
  const supplierInvoiceTotalCents = body.supplierInvoiceTotal === undefined
    ? null
    : priceToCents(body.supplierInvoiceTotal)
  const otherChargesCents = body.otherCharges === undefined
    ? null
    : priceToCents(body.otherCharges)
  if (
    (body.supplierInvoiceTotal !== undefined &&
      (supplierInvoiceTotalCents === null || supplierInvoiceTotalCents > 999999999999)) ||
    (body.otherCharges !== undefined && (otherChargesCents === null || otherChargesCents > 999999999999))
  ) return { error: 'Corrected invoice amounts must be valid non-negative amounts.' }
  return {
    value: { lines, supplierInvoiceTotalCents, otherChargesCents, reconciliationNote },
  }
}

async function createInventoryBatch(client, medicineId, item, quantity, batchNumber) {
  if (quantity <= 0) return null
  const result = await client.query(
    `INSERT INTO inventory_batches
      (medicine_id, batch_number, quantity_received, quantity_remaining, purchase_price,
       purchase_cost_known, manufacturing_date, expiry_date)
     VALUES ($1, $2, $3, $3, COALESCE($4, 0), $5, $6, $7)
     RETURNING id::int AS id`,
    [medicineId, batchNumber, quantity, item.purchasePrice, item.purchasePrice !== null,
      item.manufacturingDate, item.expiry],
  )
  return result.rows[0].id
}

async function checkReadiness() {
  await assertDatabaseSchemaReady(pool)
  if (!databaseSchemaReadyAtStartup) {
    throw new DatabaseSchemaNotReadyError(
      'DATABASE_SCHEMA_NOT_READY',
      'The API must be restarted after its database migrations have been applied.',
    )
  }
  await pool.query('SELECT 1')
  if (objectStorage) await objectStorage.checkReady()
}

app.get('/api/health/live', (_request, response) => {
  response.set('Cache-Control', 'no-store')
  response.json({ status: 'ok', apiContractVersion })
})

app.get(['/api/health', '/api/health/ready'], async (request, response) => {
  response.set('Cache-Control', 'no-store')
  try {
    await checkReadiness()
    response.json({
      status: 'ok',
      apiContractVersion,
      schemaVersion: databaseMigrations.at(-1)?.version ?? null,
      database: 'ok',
      objectStorage: objectStorage ? 'ok' : 'not-configured',
    })
  } catch (error) {
    logApiFailure('database_readiness', request, error)
    response.status(503).json({
      status: 'unavailable',
      apiContractVersion,
      schemaVersion: databaseMigrations.at(-1)?.version ?? null,
      code: error.code === 'DATABASE_SCHEMA_NOT_READY' ? error.code : 'SERVICE_NOT_READY',
      requestId: request.requestId,
    })
  }
})

app.get('/api/owner/subscription', requireOwner, async (request, response, next) => {
  try {
    const result = await pool.query(
      `SELECT p.id::int AS "pharmacyId", p.name AS "pharmacyName",
          s.valid_until::text AS "validUntil",
          COALESCE(s.valid_until >= CURRENT_DATE, false) AS active,
          EXISTS (SELECT 1 FROM platform_subscription_qr WHERE id = 1) AS "qrAvailable",
          latest.id::int AS "paymentRequestId",
          latest.status AS "paymentRequestStatus",
          latest.requested_at AS "paymentRequestedAt",
          COALESCE(latest.has_payment_proof, false) AS "hasPaymentProof"
       FROM pharmacies p
       LEFT JOIN pharmacy_subscriptions s ON s.pharmacy_id = p.id
       LEFT JOIN LATERAL (
         SELECT id, status, requested_at,
                payment_proof_data IS NOT NULL AS has_payment_proof
         FROM subscription_payment_requests
         WHERE pharmacy_id = p.id
         ORDER BY requested_at DESC, id DESC
         LIMIT 1
       ) latest ON true
       WHERE p.id = $1`,
      [request.user.pharmacyId],
    )
    if (!result.rowCount) return response.status(404).json({ error: 'Pharmacy was not found.' })
    response.set('Cache-Control', 'no-store')
    response.json(result.rows[0])
  } catch (error) {
    next(error)
  }
})

app.get('/api/owner/subscription/qr', requireOwner, async (_request, response, next) => {
  try {
    const result = await pool.query(
      'SELECT mime_type, image_data FROM platform_subscription_qr WHERE id = 1',
    )
    if (!result.rowCount) return response.status(404).json({ error: 'Subscription payment QR is not configured yet.' })
    response.set('Cache-Control', 'no-store')
    response.json({
      mimeType: result.rows[0].mime_type,
      dataUrl: `data:${result.rows[0].mime_type};base64,${result.rows[0].image_data.toString('base64')}`,
    })
  } catch (error) {
    next(error)
  }
})

app.post(
  '/api/owner/subscription/payment-request',
  requireOwner,
  (request, response, next) => {
    if (request.user.role !== 'pharmacy_owner') {
      return response.status(403).json({ error: 'Only the pharmacy owner can submit a subscription payment request.' })
    }
    next()
  },
  requireMalwareScanner,
  parseSubscriptionPaymentProofUpload,
  async (request, response, next) => {
    const fileError = validateSubscriptionPaymentProofFile(request.file)
    if (fileError) return response.status(400).json({ error: fileError })
    if (Object.keys(request.body ?? {}).length) {
      return response.status(400).json({ error: 'This request does not accept additional fields.' })
    }
    try {
      await scanUploadedBuffer(request.file.buffer)
    } catch (error) {
      return next(error)
    }
    let client
    try {
      client = await pool.connect()
      await client.query('BEGIN')
      const pharmacy = await client.query(
        'SELECT id FROM pharmacies WHERE id = $1 FOR UPDATE',
        [request.user.pharmacyId],
      )
      if (!pharmacy.rowCount) {
        await client.query('ROLLBACK')
        return response.status(404).json({ error: 'Pharmacy was not found.' })
      }
      const qr = await client.query('SELECT 1 FROM platform_subscription_qr WHERE id = 1')
      if (!qr.rowCount) {
        await client.query('ROLLBACK')
        return response.status(503).json({ error: 'Subscription payment is not available yet. Please contact support.' })
      }
      const inserted = await client.query(
        `INSERT INTO subscription_payment_requests
           (pharmacy_id, requested_by_user_account_id, payment_proof_mime_type, payment_proof_data)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (pharmacy_id) WHERE status = 'pending' DO UPDATE SET
           requested_by_user_account_id = EXCLUDED.requested_by_user_account_id,
           requested_at = now(),
           payment_proof_mime_type = EXCLUDED.payment_proof_mime_type,
           payment_proof_data = EXCLUDED.payment_proof_data
         RETURNING id::int AS id, status, requested_at AS "requestedAt"`,
        [request.user.pharmacyId, request.user.id, request.file.mimetype, request.file.buffer],
      )
      const paymentRequest = inserted.rows[0]
      await client.query(
        `INSERT INTO pharmacy_subscription_audit_events
           (pharmacy_id, actor_user_account_id, payment_request_id, action, note)
         VALUES ($1, $2, $3, 'payment_requested', 'Pharmacy submitted payment for review with a screenshot.')`,
        [request.user.pharmacyId, request.user.id, paymentRequest.id],
      )
      await client.query('COMMIT')
      response.set('Cache-Control', 'no-store')
      response.status(201).json({ ...paymentRequest, hasPaymentProof: true })
    } catch (error) {
      if (client) await client.query('ROLLBACK')
      next(error)
    } finally {
      client?.release()
    }
  },
)

app.get('/api/admin/subscriptions/:pharmacyId/payment-requests/:requestId/proof', requireAdmin, async (request, response, next) => {
  const pharmacyId = Number(request.params.pharmacyId)
  const requestId = Number(request.params.requestId)
  if (!Number.isSafeInteger(pharmacyId) || pharmacyId < 1 ||
      !Number.isSafeInteger(requestId) || requestId < 1) {
    return response.status(400).json({ error: 'Enter valid pharmacy and payment request identifiers.' })
  }
  try {
    const result = await pool.query(
      `SELECT payment_proof_mime_type, payment_proof_data
       FROM subscription_payment_requests
       WHERE id = $1 AND pharmacy_id = $2`,
      [requestId, pharmacyId],
    )
    if (!result.rowCount || !result.rows[0].payment_proof_data) {
      return response.status(404).json({ error: 'Payment screenshot was not found for this request.' })
    }
    response.set({
      'Cache-Control': 'no-store',
      'Content-Disposition': 'inline; filename="payment-proof"',
      'X-Content-Type-Options': 'nosniff',
    })
    response.type(result.rows[0].payment_proof_mime_type).send(result.rows[0].payment_proof_data)
  } catch (error) {
    next(error)
  }
})

app.get('/api/admin/subscriptions', requireAdmin, async (_request, response, next) => {
  try {
    const result = await pool.query(
      `SELECT p.id::int AS "pharmacyId", p.name AS "pharmacyName",
          p.email, p.city, p.state, p.approval_status AS "approvalStatus",
          s.valid_until::text AS "validUntil",
          COALESCE(s.valid_until >= CURRENT_DATE, false) AS active,
          latest.id::int AS "paymentRequestId",
          latest.status AS "paymentRequestStatus",
          latest.requested_at AS "paymentRequestedAt",
          latest.resolution_note AS "paymentResolutionNote",
          COALESCE(latest.has_payment_proof, false) AS "hasPaymentProof"
       FROM pharmacies p
       LEFT JOIN pharmacy_subscriptions s ON s.pharmacy_id = p.id
       LEFT JOIN LATERAL (
         SELECT id, status, requested_at, resolution_note,
                payment_proof_data IS NOT NULL AS has_payment_proof
         FROM subscription_payment_requests
         WHERE pharmacy_id = p.id
         ORDER BY requested_at DESC, id DESC
         LIMIT 1
       ) latest ON true
       ORDER BY (latest.status = 'pending') DESC, p.name, p.id`,
    )
    response.set('Cache-Control', 'no-store')
    response.json({
      qrAvailable: Boolean((await pool.query('SELECT 1 FROM platform_subscription_qr WHERE id = 1')).rowCount),
      items: result.rows,
    })
  } catch (error) {
    next(error)
  }
})

app.get('/api/admin/subscriptions/:pharmacyId/details', requireAdmin, async (request, response, next) => {
  const pharmacyId = Number(request.params.pharmacyId)
  if (!Number.isSafeInteger(pharmacyId) || pharmacyId < 1) {
    return response.status(400).json({ error: 'Enter a valid pharmacy identifier.' })
  }
  try {
    const pharmacy = await pool.query(
      `SELECT p.id::int AS id, p.name, p.email, p.phone, p.address, p.city, p.state,
          p.postal_code AS "postalCode", p.gstin, p.drug_license_number AS "drugLicenseNumber",
          p.approval_status AS "approvalStatus", p.created_at AS "createdAt",
          owner.full_name AS "ownerName", owner.email AS "ownerEmail", owner.phone AS "ownerPhone",
          v.registration_number AS "registrationNumber", v.license_number AS "licenseNumber",
          to_char(v.license_expiry_date, 'YYYY-MM-DD') AS "licenseExpiryDate"
       FROM pharmacies p
       LEFT JOIN LATERAL (
         SELECT full_name, email, phone
         FROM user_accounts
         WHERE pharmacy_id = p.id AND role = 'pharmacy_owner'
         ORDER BY created_at, id
         LIMIT 1
       ) owner ON true
       LEFT JOIN LATERAL (
         SELECT registration_number, license_number, license_expiry_date
         FROM pharmacy_verifications
         WHERE pharmacy_id = p.id
         ORDER BY submitted_at DESC, id DESC
         LIMIT 1
       ) v ON true
       WHERE p.id = $1`,
      [pharmacyId],
    )
    if (!pharmacy.rowCount) return response.status(404).json({ error: 'Pharmacy was not found.' })

    const [products, revenue, topProducts] = await Promise.all([
      pool.query(
        `SELECT COUNT(*)::int AS "totalProducts",
            COUNT(*) FILTER (WHERE is_active)::int AS "listedProducts"
         FROM medicines WHERE pharmacy_id = $1`,
        [pharmacyId],
      ),
      pool.query(
        `SELECT
           COALESCE(SUM(subtotal - discount_amount)
             FILTER (WHERE created_at >= date_trunc('day', now())), 0)::float8 AS today,
           COALESCE(SUM(subtotal - discount_amount)
             FILTER (WHERE created_at >= date_trunc('day', now()) - INTERVAL '6 days'), 0)::float8 AS week,
           COALESCE(SUM(subtotal - discount_amount)
             FILTER (WHERE created_at >= date_trunc('day', now()) - INTERVAL '29 days'), 0)::float8 AS month,
           COUNT(*) FILTER (
             WHERE created_at >= date_trunc('day', now()) - INTERVAL '29 days'
           )::int AS "paidOrdersLast30Days"
         FROM sales_orders
         WHERE pharmacy_id = $1 AND payment_status = 'paid'
           AND status NOT IN ('cancelled', 'declined')`,
        [pharmacyId],
      ),
      pool.query(
        `SELECT COALESCE(m.name, i.medicine_name) AS name,
            SUM(i.quantity)::int AS "unitsSold",
            COUNT(DISTINCT o.id)::int AS orders
         FROM sales_orders o
         JOIN sales_order_items i ON i.order_id = o.id
         LEFT JOIN medicines m ON m.id = i.medicine_id AND m.pharmacy_id = o.pharmacy_id
         WHERE o.pharmacy_id = $1 AND o.payment_status = 'paid'
           AND o.status NOT IN ('cancelled', 'declined')
         GROUP BY COALESCE(m.id, -i.id), COALESCE(m.name, i.medicine_name)
         ORDER BY SUM(i.quantity) DESC, COUNT(DISTINCT o.id) DESC, name
         LIMIT 5`,
        [pharmacyId],
      ),
    ])
    response.set('Cache-Control', 'no-store')
    response.json({
      pharmacy: pharmacy.rows[0],
      products: products.rows[0],
      revenue: revenue.rows[0],
      topProducts: topProducts.rows,
      revenueDefinition: 'Paid merchandise revenue after discounts, excluding tax and delivery. Daily is today; weekly and monthly are the last 7 and 30 calendar days.',
    })
  } catch (error) {
    next(error)
  }
})

app.get('/api/admin/subscriptions/qr', requireAdmin, async (_request, response, next) => {
  try {
    const result = await pool.query(
      'SELECT mime_type, image_data FROM platform_subscription_qr WHERE id = 1',
    )
    if (!result.rowCount) return response.status(404).json({ error: 'No subscription QR has been uploaded.' })
    response.set('Cache-Control', 'no-store')
    response.json({
      mimeType: result.rows[0].mime_type,
      dataUrl: `data:${result.rows[0].mime_type};base64,${result.rows[0].image_data.toString('base64')}`,
    })
  } catch (error) {
    next(error)
  }
})

app.post('/api/admin/subscriptions/qr', requireAdmin, requireMalwareScanner, parseUpiQrUpload, async (request, response, next) => {
  const fileError = validateUpiQrFile(request.file)
  if (fileError) return response.status(400).json({ error: fileError })
  try {
    await scanUploadedBuffer(request.file.buffer)
    await pool.query(
      `INSERT INTO platform_subscription_qr (id, mime_type, image_data, uploaded_by_user_account_id, updated_at)
       VALUES (1, $1, $2, $3, now())
       ON CONFLICT (id) DO UPDATE SET
         mime_type = EXCLUDED.mime_type,
         image_data = EXCLUDED.image_data,
         uploaded_by_user_account_id = EXCLUDED.uploaded_by_user_account_id,
         updated_at = now()`,
      [request.file.mimetype, request.file.buffer, request.user.id],
    )
    response.json({ qrAvailable: true })
  } catch (error) {
    next(error)
  }
})

app.delete('/api/admin/subscriptions/qr', requireAdmin, async (_request, response, next) => {
  try {
    await pool.query('DELETE FROM platform_subscription_qr WHERE id = 1')
    response.status(204).end()
  } catch (error) {
    next(error)
  }
})

app.post('/api/admin/subscriptions/:pharmacyId/grant', requireAdmin, async (request, response, next) => {
  const pharmacyId = Number(request.params.pharmacyId)
  const reason = typeof request.body?.reason === 'string' ? request.body.reason.trim() : ''
  if (!Number.isSafeInteger(pharmacyId) || pharmacyId < 1 ||
      reason.length < 3 || reason.length > 500 ||
      Object.keys(request.body ?? {}).some((key) => key !== 'reason')) {
    return response.status(400).json({ error: 'Enter a grant reason between 3 and 500 characters. Subscription access lasts 30 days from the grant date.' })
  }
  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const pharmacy = await client.query(
      'SELECT id FROM pharmacies WHERE id = $1 FOR UPDATE',
      [pharmacyId],
    )
    if (!pharmacy.rowCount) {
      await client.query('ROLLBACK')
      return response.status(404).json({ error: 'Pharmacy was not found.' })
    }
    const grantDate = await client.query('SELECT (CURRENT_DATE + 30)::text AS "validUntil"')
    const validUntil = grantDate.rows[0].validUntil
    const previous = await client.query(
      'SELECT valid_until::text AS "validUntil" FROM pharmacy_subscriptions WHERE pharmacy_id = $1 FOR UPDATE',
      [pharmacyId],
    )
    const pending = await client.query(
      `SELECT id FROM subscription_payment_requests
       WHERE pharmacy_id = $1 AND status = 'pending' FOR UPDATE`,
      [pharmacyId],
    )
    await client.query(
      `INSERT INTO pharmacy_subscriptions
         (pharmacy_id, valid_until, granted_by_user_account_id, grant_reason, updated_at)
       VALUES ($1, $2::date, $3, $4, now())
       ON CONFLICT (pharmacy_id) DO UPDATE SET
         valid_until = EXCLUDED.valid_until,
         granted_by_user_account_id = EXCLUDED.granted_by_user_account_id,
         grant_reason = EXCLUDED.grant_reason,
         updated_at = now()`,
      [pharmacyId, validUntil, request.user.id, reason],
    )
    if (pending.rowCount) {
      await client.query(
        `UPDATE subscription_payment_requests
         SET status = 'approved', resolved_at = now(), resolved_by_user_account_id = $2,
             resolution_note = $3
         WHERE id = $1`,
        [pending.rows[0].id, request.user.id, reason],
      )
    }
    await client.query(
      `INSERT INTO pharmacy_subscription_audit_events
         (pharmacy_id, actor_user_account_id, payment_request_id, action,
          previous_valid_until, new_valid_until, note)
       VALUES ($1, $2, $3, $4, $5::date, $6::date, $7)`,
      [pharmacyId, request.user.id, pending.rows[0]?.id ?? null,
        pending.rowCount ? 'payment_approved' : 'access_granted',
        previous.rows[0]?.validUntil ?? null, validUntil, reason],
    )
    await client.query('COMMIT')
    response.json({ pharmacyId, validUntil, active: true })
  } catch (error) {
    if (client) await client.query('ROLLBACK')
    next(error)
  } finally {
    client?.release()
  }
})

app.post('/api/admin/subscriptions/:pharmacyId/reject', requireAdmin, async (request, response, next) => {
  const pharmacyId = Number(request.params.pharmacyId)
  const reason = typeof request.body?.reason === 'string' ? request.body.reason.trim() : ''
  if (!Number.isSafeInteger(pharmacyId) || pharmacyId < 1 || reason.length < 3 || reason.length > 500 ||
      Object.keys(request.body ?? {}).some((key) => key !== 'reason')) {
    return response.status(400).json({ error: 'Enter a rejection reason between 3 and 500 characters.' })
  }
  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const pending = await client.query(
      `SELECT id FROM subscription_payment_requests
       WHERE pharmacy_id = $1 AND status = 'pending'
       ORDER BY requested_at DESC, id DESC
       LIMIT 1 FOR UPDATE`,
      [pharmacyId],
    )
    if (!pending.rowCount) {
      await client.query('ROLLBACK')
      return response.status(404).json({ error: 'No pending payment request was found for this pharmacy.' })
    }
    const updated = await client.query(
      `UPDATE subscription_payment_requests
       SET status = 'rejected', resolved_at = now(), resolved_by_user_account_id = $2,
           resolution_note = $3
       WHERE id = $1 AND status = 'pending'
       RETURNING id`,
      [pending.rows[0].id, request.user.id, reason],
    )
    if (!updated.rowCount) {
      await client.query('ROLLBACK')
      return response.status(404).json({ error: 'No pending payment request was found for this pharmacy.' })
    }
    await client.query(
      `INSERT INTO pharmacy_subscription_audit_events
         (pharmacy_id, actor_user_account_id, payment_request_id, action, note)
       VALUES ($1, $2, $3, 'payment_rejected', $4)`,
      [pharmacyId, request.user.id, updated.rows[0].id, reason],
    )
    const owners = await client.query(
      `SELECT id FROM user_accounts
       WHERE role = 'pharmacy_owner' AND pharmacy_id = $1`,
      [pharmacyId],
    )
    for (const owner of owners.rows) {
      await client.query(
        `INSERT INTO notifications
           (recipient_user_id, recipient_role, pharmacy_id, type, reference_type,
            reference_id, title, message, dedupe_key)
         VALUES ($1, 'pharmacy_owner', $2, 'subscription_review',
                 'subscription_payment_request', $3, 'Subscription payment needs attention', $4, $5)
         ON CONFLICT DO NOTHING`,
        [
          owner.id,
          pharmacyId,
          updated.rows[0].id,
          reason,
          `subscription-payment-rejected:${updated.rows[0].id}:${owner.id}`,
        ],
      )
    }
    await client.query('COMMIT')
    response.json({ pharmacyId, paymentRequestStatus: 'rejected' })
  } catch (error) {
    if (client) await client.query('ROLLBACK')
    next(error)
  } finally {
    client?.release()
  }
})

app.get('/api/admin/overview', requireAdmin, async (_request, response, next) => {
  try {
    const [accounts, pharmacies, pharmacyStatuses, orders, lowStock, recentOrders, reviewQueue, incompleteVerifications] = await Promise.all([
      pool.query(`SELECT role, COUNT(*)::int AS count FROM user_accounts GROUP BY role`),
      pool.query(`SELECT COUNT(*)::int AS count FROM pharmacies`),
      pool.query(`SELECT approval_status AS status, COUNT(*)::int AS count FROM pharmacies GROUP BY approval_status`),
      pool.query(`SELECT COUNT(*)::int AS count, COALESCE(SUM(total), 0)::float8 AS "deliveredOrderValue" FROM sales_orders WHERE status = 'delivered'`),
      pool.query(`SELECT m.id::int AS id, m.name, m.stock, m.reorder_level AS "reorderLevel", p.name AS "pharmacyName" FROM medicines m JOIN pharmacies p ON p.id = m.pharmacy_id WHERE m.is_active AND m.stock <= m.reorder_level ORDER BY m.stock ASC LIMIT 8`),
      pool.query(`SELECT o.id::int AS id, o.order_number AS "orderNumber", o.status, o.total::float8 AS total, p.name AS "pharmacyName", o.created_at AS "createdAt" FROM sales_orders o JOIN pharmacies p ON p.id = o.pharmacy_id ORDER BY o.created_at DESC LIMIT 8`),
      pool.query(`SELECT COUNT(DISTINCT p.id)::int AS count
        FROM pharmacies p JOIN pharmacy_verifications v ON v.pharmacy_id = p.id
        WHERE p.approval_status = 'pending' AND v.submitted_at IS NOT NULL`),
      pool.query(`SELECT COUNT(*)::int AS count
        FROM pharmacies p
        WHERE p.approval_status = 'pending'
          AND NOT EXISTS (
            SELECT 1 FROM pharmacy_verifications v
            WHERE v.pharmacy_id = p.id AND v.submitted_at IS NOT NULL
          )`),
    ])
    const statusCounts = Object.fromEntries(pharmacyStatuses.rows.map((row) => [row.status, row.count]))
    response.set('Cache-Control', 'no-store')
    response.json({
      accounts: Object.fromEntries(accounts.rows.map((row) => [row.role, row.count])),
      pharmacies: pharmacies.rows[0].count,
      pharmacyStatuses: statusCounts,
      reviewQueueCount: reviewQueue.rows[0].count,
      incompleteVerificationCount: incompleteVerifications.rows[0].count,
      deliveredOrders: orders.rows[0].count,
      deliveredOrderValue: orders.rows[0].deliveredOrderValue,
      lowStock: lowStock.rows,
      recentOrders: recentOrders.rows,
      evidenceApprovalAvailable: pharmacyEvidenceReady(),
      evidenceApprovalBlocker: pharmacyEvidenceBlocker(),
    })
  } catch (error) { next(error) }
})

app.get('/api/owner/pharmacy/verification', requireOwner, async (request, response, next) => {
  try {
    const result = await pool.query(
      `SELECT p.name, p.approval_status AS "approvalStatus",
          p.rejection_reason AS "rejectionReason",
          p.approved_at AS "approvedAt",
          COALESCE(v.license_number, p.drug_license_number) AS "licenseNumber",
          to_char(v.license_expiry_date, 'YYYY-MM-DD') AS "licenseExpiryDate",
          v.authorized_pharmacist_name AS "authorizedPharmacistName",
          v.authorized_pharmacist_registration AS "authorizedPharmacistRegistration",
          v.submitted_at AS "submittedAt",
          v.reviewed_at AS "reviewedAt",
          v.rejection_reason AS "verificationRejectionReason"
       FROM pharmacies p
       LEFT JOIN LATERAL (
         SELECT license_number, license_expiry_date, authorized_pharmacist_name,
           authorized_pharmacist_registration, submitted_at, reviewed_at, rejection_reason
         FROM pharmacy_verifications
         WHERE pharmacy_id = p.id
         ORDER BY submitted_at DESC
         LIMIT 1
       ) v ON true
       WHERE p.id = $1`,
      [request.user.pharmacyId],
    )
    if (!result.rowCount) return response.status(404).json({ error: 'Pharmacy was not found.' })
    const row = result.rows[0]
    response.set('Cache-Control', 'no-store')
    response.json({
      pharmacy: {
        name: row.name,
        approvalStatus: row.approvalStatus,
        rejectionReason: row.rejectionReason,
      },
      application: {
        licenseNumber: row.licenseNumber,
        licenseExpiryDate: row.licenseExpiryDate,
        authorizedPharmacistName: row.authorizedPharmacistName,
        authorizedPharmacistRegistration: row.authorizedPharmacistRegistration,
        submittedAt: row.submittedAt,
      },
      review: row.reviewedAt || row.approvedAt || ['approved', 'rejected', 'revoked'].includes(row.approvalStatus)
        ? {
            status: row.approvalStatus,
            reviewedAt: row.reviewedAt ?? row.approvedAt,
            rejectionReason: row.verificationRejectionReason ?? row.rejectionReason,
          }
        : null,
      evidenceUploadAvailable: pharmacyEvidenceReady(),
      evidenceUploadBlocker: pharmacyEvidenceBlocker(),
    })
  } catch (error) {
    next(error)
  }
})

app.post('/api/owner/pharmacy/onboard', requireOwner, parsePharmacyEvidenceUpload, async (request, response, next) => {
  const body = request.body ?? {}
  const allowedFields = new Set([
    'registrationNumber',
    'licenseNumber',
    'licenseExpiryDate',
    'authorizedPharmacistName',
    'authorizedPharmacistRegistration',
  ])
  if (Object.keys(body).some((field) => !allowedFields.has(field))) {
    return response.status(400).json({ error: 'External evidence links and unsupported verification fields are not accepted. Upload a document directly.' })
  }
  const fields = ['registrationNumber', 'licenseNumber', 'licenseExpiryDate', 'authorizedPharmacistName', 'authorizedPharmacistRegistration']
  const values = fields.map((field) => typeof body[field] === 'string' ? body[field].trim() : '')
  if (values.some((value) => !value || value.length > 120)) {
    return response.status(400).json({ error: 'Pharmacy registration, drug license, license expiry date, and authorized pharmacist details are required.' })
  }
  if (!validDate(values[2])) {
    return response.status(400).json({ error: 'Enter a valid license expiry date.' })
  }
  let uploadedStorageKey
  let client
  try {
    const expiry = await pool.query('SELECT $1::date >= CURRENT_DATE AS valid', [values[2]])
    if (!expiry.rows[0]?.valid) {
      return response.status(400).json({ error: 'The drug license must not be expired.' })
    }
    if (!pharmacyEvidenceReady()) {
      return response.status(503).json({
        error: pharmacyEvidenceBlocker(),
        code: 'VERIFICATION_EVIDENCE_UNAVAILABLE',
      })
    }
    const fileError = validatePharmacyEvidenceFile(request.file)
    if (fileError) return response.status(400).json({ error: fileError })
    const file = request.file
    try {
      await scanUploadedBuffer(file.buffer)
    } catch (error) {
      return response.status(error.status || 503).json({
        error: error.message,
        code: error.status === 503 ? 'VERIFICATION_EVIDENCE_UNAVAILABLE' : 'VERIFICATION_EVIDENCE_REJECTED',
      })
    }

    const storageKey = `pharmacy-verification/${request.user.pharmacyId}/${randomUUID()}.bin`
    try {
      await objectStorage.put(storageKey, encryptPharmacyEvidence(file.buffer), {
        contentType: 'application/octet-stream',
        cacheControl: 'no-store',
      })
      uploadedStorageKey = storageKey
    } catch (error) {
      console.error('Pharmacy verification evidence could not be stored:', safeErrorDetails(error))
      return response.status(503).json({
        error: 'Private evidence storage is unavailable. The application was not submitted.',
        code: 'VERIFICATION_EVIDENCE_UNAVAILABLE',
      })
    }

    client = await pool.connect()
    await client.query('BEGIN')
    const discardUploadedEvidence = async () => {
      if (!uploadedStorageKey || !objectStorage) return
      const storageKeyToDelete = uploadedStorageKey
      uploadedStorageKey = undefined
      try {
        await objectStorage.delete(storageKeyToDelete)
      } catch (cleanupError) {
        console.error('Unreferenced pharmacy evidence could not be removed:', safeErrorDetails(cleanupError))
      }
    }
    const pharmacy = await client.query(
      'SELECT approval_status FROM pharmacies WHERE id = $1 FOR UPDATE',
      [request.user.pharmacyId],
    )
    if (!pharmacy.rowCount) {
      await client.query('ROLLBACK')
      await discardUploadedEvidence()
      return response.status(404).json({ error: 'Pharmacy was not found.' })
    }
    if (pharmacy.rows[0].approval_status === 'approved') {
      await client.query('ROLLBACK')
      await discardUploadedEvidence()
      return response.status(409).json({ error: 'An approved pharmacy cannot replace its verification through this submission flow.' })
    }
    const fileHash = createHash('sha256').update(file.buffer).digest('hex')
    const verification = await client.query(
      `INSERT INTO pharmacy_verifications
        (pharmacy_id, registration_number, license_number, license_expiry_date,
         authorized_pharmacist_name, authorized_pharmacist_registration,
         evidence_storage_key, evidence_mime_type, evidence_file_size, evidence_sha256,
         evidence_scan_status, evidence_scanned_at, decision)
       VALUES ($1, $2, $3, $4::date, $5, $6, $7, $8, $9, $10, 'clean', now(), 'pending')
       RETURNING id::int AS id, submitted_at AS "submittedAt"`,
      [
        request.user.pharmacyId,
        values[0],
        values[1],
        values[2],
        values[3],
        values[4],
        storageKey,
        file.mimetype,
        file.size,
        fileHash,
      ],
    )
    await client.query(
      `UPDATE pharmacies
       SET approval_status = 'pending', rejection_reason = NULL, onboarding_submitted_at = now()
       WHERE id = $1`,
      [request.user.pharmacyId],
    )
    await client.query(
      `INSERT INTO audit_events (actor, actor_user_id, action, entity_type, entity_id, details)
       VALUES ($1, $2, 'pharmacy_verification_submitted', 'pharmacy', $3, $4::jsonb)`,
      [
        request.user.email,
        request.user.id,
        request.user.pharmacyId,
        JSON.stringify({ evidenceMimeType: file.mimetype, evidenceFileSize: file.size, evidenceScanStatus: 'clean' }),
      ],
    )
    await client.query('COMMIT')
    uploadedStorageKey = undefined
    response.set('Cache-Control', 'no-store')
    response.status(201).json({ verificationId: verification.rows[0].id, submittedAt: verification.rows[0].submittedAt })
  } catch (error) {
    if (client) await rollbackTransaction(client)
    if (uploadedStorageKey && objectStorage) {
      try {
        await objectStorage.delete(uploadedStorageKey)
      } catch (cleanupError) {
        console.error('Unreferenced pharmacy evidence could not be removed:', safeErrorDetails(cleanupError))
      }
    }
    next(error)
  } finally {
    client?.release()
  }
})

const adminPharmacySelect = `SELECT
    p.id::int AS id, p.name, p.email, p.phone, p.address, p.city, p.state,
    p.postal_code AS "postalCode", p.drug_license_number AS "drugLicenseNumber",
    p.approval_status AS "approvalStatus", p.rejection_reason AS "rejectionReason",
    p.onboarding_submitted_at AS "onboardingSubmittedAt",
    v.id::int AS "verificationId", v.registration_number AS "registrationNumber",
    v.license_number AS "licenseNumber", to_char(v.license_expiry_date, 'YYYY-MM-DD') AS "licenseExpiryDate",
    v.authorized_pharmacist_name AS "authorizedPharmacistName",
    v.authorized_pharmacist_registration AS "authorizedPharmacistRegistration",
    v.evidence_storage_key AS "evidenceStorageKey", v.evidence_mime_type AS "evidenceMimeType",
    v.evidence_file_size AS "evidenceFileSize", v.evidence_sha256 AS "evidenceSha256",
    v.evidence_scan_status AS "evidenceScanStatus", v.evidence_scanned_at AS "evidenceScannedAt",
    v.submitted_at AS "submittedAt"
  FROM pharmacies p
  LEFT JOIN LATERAL (
    SELECT * FROM pharmacy_verifications
    WHERE pharmacy_id = p.id
    ORDER BY submitted_at DESC, id DESC
    LIMIT 1
  ) v ON true`

async function loadAdminPharmacy(id) {
  const [result, dateResult] = await Promise.all([
    pool.query(`${adminPharmacySelect} WHERE p.id = $1`, [id]),
    pool.query('SELECT CURRENT_DATE::text AS today'),
  ])
  if (!result.rowCount) return null
  return mapAdminPharmacy(result.rows[0], dateResult.rows[0].today)
}

function mapAdminPharmacy(row, today) {
  const evidenceAvailable = Boolean(row.evidenceStorageKey && row.evidenceScanStatus === 'clean')
  const verificationSubmitted = Boolean(row.submittedAt)
  const approvalEligible = verificationSubmitted && pharmacyEvidenceReady() && hasCompletePharmacyVerification(row, today)
  let approvalBlocker = !verificationSubmitted
    ? 'The pharmacy has registered but has not submitted verification details for review.'
    : pharmacyEvidenceBlocker()
  if (verificationSubmitted && !approvalBlocker && !approvalEligible) {
    approvalBlocker = 'Approval requires current licensing details and a clean, privately stored evidence document.'
  }
  const {
    evidenceStorageKey: _storageKey,
    evidenceSha256: _sha256,
    ...publicRow
  } = row
  return { ...publicRow, verificationSubmitted, evidenceAvailable, approvalEligible, approvalBlocker }
}

async function listAdminPharmacies(request, response, next) {
  try {
    const legacyQueuePath = request.path.endsWith('/pending')
    const pathStatus = legacyQueuePath ? 'open' : 'all'
    const status = typeof request.query.status === 'string' ? request.query.status : pathStatus
    if (!['all', 'open', 'incomplete', 'pending', 'approved', 'rejected', 'revoked'].includes(status)) {
      return response.status(400).json({ error: 'Choose a supported pharmacy status filter.' })
    }
    const search = typeof request.query.search === 'string' ? request.query.search.trim().slice(0, 120) : ''
    const limitValue = Number(request.query.limit ?? 50)
    const offsetValue = Number(request.query.offset ?? 0)
    if (!Number.isInteger(limitValue) || limitValue < 1 || limitValue > 100 ||
        !Number.isInteger(offsetValue) || offsetValue < 0 || offsetValue > 10000) {
      return response.status(400).json({ error: 'Use a page size from 1 to 100 and a non-negative offset.' })
    }
    const values = []
    let where = `WHERE (
      $1 = 'all'
      OR ($1 = 'open' AND p.approval_status IN ('pending', 'rejected', 'revoked') AND v.submitted_at IS NOT NULL)
      OR ($1 = 'incomplete' AND p.approval_status = 'pending' AND v.submitted_at IS NULL)
      OR (p.approval_status = $1 AND ($1 <> 'pending' OR v.submitted_at IS NOT NULL))
    )`
    values.push(status)
    values.push(`%${search}%`)
    where += ` AND ($2 = '%%' OR p.name ILIKE $2 OR COALESCE(p.city, '') ILIKE $2 OR COALESCE(p.email, '') ILIKE $2)`
    values.push(limitValue, offsetValue)
    const [result, dateResult] = await Promise.all([
      pool.query(
        `${adminPharmacySelect} ${where}
         ORDER BY p.onboarding_submitted_at DESC NULLS LAST, p.id DESC
         LIMIT $3 OFFSET $4`,
        values,
      ),
      pool.query('SELECT CURRENT_DATE::text AS today'),
    ])
    response.set('Cache-Control', 'no-store')
    const items = result.rows.map((row) => mapAdminPharmacy(row, dateResult.rows[0].today))
    response.json(legacyQueuePath ? items : {
      items,
      status,
      search,
      limit: limitValue,
      offset: offsetValue,
    })
  } catch (error) {
    next(error)
  }
}

app.get(['/api/admin/pharmacies', '/api/admin/pharmacies/pending'], requireAdmin, listAdminPharmacies)

app.get('/api/admin/pharmacy-product-reviews', requireAdmin, async (request, response, next) => {
  const status = typeof request.query.status === 'string' ? request.query.status : 'pending'
  const search = typeof request.query.search === 'string' ? request.query.search.trim() : ''
  if (!['pending', 'approved', 'rejected', 'all'].includes(status) || search.length > 120) {
    return response.status(400).json({ error: 'Choose a supported product status and search up to 120 characters.' })
  }
  try {
    const result = await pool.query(
      `SELECT m.id::int AS id, m.pharmacy_id::int AS "pharmacyId",
          p.name AS "pharmacyName", p.email AS "pharmacyEmail",
          p.approval_status AS "pharmacyApprovalStatus",
          verification.license_number AS "licenseNumber",
          verification.license_expiry_date::text AS "licenseExpiryDate",
          m.name, m.brand_name AS "brandName", m.generic_name AS "genericName",
          m.composition, m.strength, m.dosage_form AS "dosageForm",
          m.pack_quantity AS "packQuantity", m.pack_unit AS "packUnit",
          COALESCE(c.name, 'Uncategorized') AS category, m.manufacturer,
          m.prescription_required AS "prescriptionRequired", m.description,
          m.image_url AS "imageUrl", m.price::float8 AS price, m.mrp::float8 AS mrp,
          m.stock, m.is_active AS "isActive", m.customer_listing_status AS status,
          m.customer_listing_review_reason AS "reviewReason",
          m.customer_listing_submitted_at AS "submittedAt",
          m.customer_listing_reviewed_at AS "reviewedAt",
          COALESCE(reviewer.full_name, reviewer.email) AS "reviewedBy"
       FROM medicines m
       JOIN pharmacies p ON p.id = m.pharmacy_id
       LEFT JOIN categories c ON c.id = m.category_id
       LEFT JOIN LATERAL (
         SELECT license_number, license_expiry_date
         FROM pharmacy_verifications
         WHERE pharmacy_id = p.id
         ORDER BY submitted_at DESC NULLS LAST, id DESC
         LIMIT 1
       ) verification ON true
       LEFT JOIN user_accounts reviewer
         ON reviewer.id = m.customer_listing_reviewed_by_user_account_id
       WHERE ($1 = 'all' OR m.customer_listing_status = $1)
         AND ($2 = '' OR m.name ILIKE '%' || $2 || '%'
           OR m.brand_name ILIKE '%' || $2 || '%'
           OR m.generic_name ILIKE '%' || $2 || '%'
           OR p.name ILIKE '%' || $2 || '%')
       ORDER BY CASE WHEN m.customer_listing_status = 'pending' THEN 0 ELSE 1 END,
         m.customer_listing_submitted_at DESC, m.id DESC
       LIMIT 100`,
      [status, search],
    )
    response.set('Cache-Control', 'no-store')
    response.json({ items: result.rows, status, search })
  } catch (error) {
    next(error)
  }
})

app.post('/api/admin/pharmacy-product-reviews/:id/decision', requireAdmin, async (request, response, next) => {
  const medicineId = medicineIdFromRoute(request.params.id)
  const decision = request.body?.decision
  const reason = typeof request.body?.reason === 'string' ? request.body.reason.trim() : ''
  if (medicineId === null || !['approved', 'rejected'].includes(decision) ||
      Object.keys(request.body ?? {}).some((key) => !['decision', 'reason'].includes(key))) {
    return response.status(400).json({ error: 'Choose an approved or rejected product decision.' })
  }
  if (decision === 'rejected' && (reason.length < 3 || reason.length > 500)) {
    return response.status(400).json({ error: 'A rejection reason between 3 and 500 characters is required.' })
  }

  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const listing = await client.query(
      `SELECT m.customer_listing_status AS status, m.pharmacy_id AS "pharmacyId",
          p.approval_status AS "pharmacyApprovalStatus"
       FROM medicines m
       JOIN pharmacies p ON p.id = m.pharmacy_id
       WHERE m.id = $1
       FOR UPDATE OF m, p`,
      [medicineId],
    )
    if (!listing.rowCount) {
      await client.query('ROLLBACK')
      return response.status(404).json({ error: 'Pharmacy product listing was not found.' })
    }
    if (listing.rows[0].status !== 'pending') {
      await client.query('ROLLBACK')
      return response.status(409).json({ error: 'Only pending pharmacy product listings can be reviewed.' })
    }
    if (decision === 'approved' && listing.rows[0].pharmacyApprovalStatus !== 'approved') {
      await client.query('ROLLBACK')
      return response.status(409).json({ error: 'Approve the pharmacy verification before approving its products.' })
    }

    const updated = await client.query(
      `UPDATE medicines
       SET customer_listing_status = $2,
           customer_listing_review_reason = $3,
           customer_listing_reviewed_at = now(),
           customer_listing_reviewed_by_user_account_id = $4
       WHERE id = $1
       RETURNING id::int AS id, customer_listing_status AS status,
         customer_listing_review_reason AS "reviewReason",
         customer_listing_reviewed_at AS "reviewedAt"`,
      [medicineId, decision, decision === 'rejected' ? reason : null, request.user.id],
    )
    await client.query(
      `INSERT INTO audit_events (actor, actor_user_id, action, entity_type, entity_id, details)
       VALUES ($1, $2, $3, 'medicine', $4, $5::jsonb)`,
      [request.user.email, request.user.id,
        `medicine_customer_listing_${decision}`, medicineId,
        JSON.stringify({
          pharmacyId: listing.rows[0].pharmacyId,
          ...(decision === 'rejected' ? { reason } : {}),
        })],
    )
    await client.query('COMMIT')
    response.json(updated.rows[0])
  } catch (error) {
    if (client) await rollbackTransaction(client)
    next(error)
  } finally {
    client?.release()
  }
})

app.get('/api/admin/pharmacies/:id', requireAdmin, async (request, response, next) => {
  const pharmacyId = Number(request.params.id)
  if (!Number.isSafeInteger(pharmacyId) || pharmacyId < 1) {
    return response.status(400).json({ error: 'Enter a valid pharmacy identifier.' })
  }
  try {
    const pharmacy = await loadAdminPharmacy(pharmacyId)
    if (!pharmacy) return response.status(404).json({ error: 'Pharmacy was not found.' })
    response.set('Cache-Control', 'no-store')
    response.json(pharmacy)
  } catch (error) {
    next(error)
  }
})

app.get('/api/admin/pharmacies/:id/evidence', requireAdmin, async (request, response, _next) => {
  const pharmacyId = Number(request.params.id)
  if (!Number.isSafeInteger(pharmacyId) || pharmacyId < 1) {
    return response.status(400).json({ error: 'Enter a valid pharmacy identifier.' })
  }
  try {
    const result = await pool.query(
      `SELECT evidence_storage_key AS "storageKey", evidence_mime_type AS "mimeType",
          evidence_sha256 AS "sha256", evidence_scan_status AS "scanStatus"
       FROM pharmacy_verifications
       WHERE pharmacy_id = $1
       ORDER BY submitted_at DESC, id DESC
       LIMIT 1`,
      [pharmacyId],
    )
    const evidence = result.rows[0]
    if (!evidence || evidence.scanStatus !== 'clean' || !evidence.storageKey ||
        !['application/pdf', 'image/jpeg', 'image/png'].includes(evidence.mimeType)) {
      return response.status(404).json({ error: 'No verified evidence document is available.' })
    }
    if (!objectStorage || !/^[\da-f]{64}$/i.test(pharmacyVerificationStorageKey)) {
      return response.status(503).json({ error: 'Private evidence storage is unavailable.' })
    }
    const encrypted = await objectStorage.get(evidence.storageKey)
    const document = decryptPharmacyEvidence(encrypted)
    const file = { mimetype: evidence.mimeType, buffer: document }
    if (validatePharmacyEvidenceFile(file) ||
        createHash('sha256').update(document).digest('hex') !== evidence.sha256) {
      return response.status(409).json({ error: 'The stored evidence failed integrity validation.' })
    }
    await pool.query(
      `INSERT INTO audit_events (actor, actor_user_id, action, entity_type, entity_id, details)
       VALUES ($1, $2, 'pharmacy_evidence_viewed', 'pharmacy', $3, '{}'::jsonb)`,
      [request.user.email, request.user.id, pharmacyId],
    )
    response.set({
      'Cache-Control': 'no-store',
      'Content-Type': evidence.mimeType,
      'Content-Disposition': `attachment; filename="pharmacy-verification-evidence.${evidence.mimeType === 'application/pdf' ? 'pdf' : evidence.mimeType === 'image/png' ? 'png' : 'jpg'}"`,
      'Content-Length': String(document.length),
      'X-Content-Type-Options': 'nosniff',
    })
    response.send(document)
  } catch (error) {
    if (error.status === 503) {
      return response.status(503).json({ error: error.message })
    }
    console.error('Private pharmacy evidence could not be read:', safeErrorDetails(error))
    response.status(503).json({ error: 'Private evidence storage is unavailable.' })
  }
})

app.get('/api/admin/audit', requireAdmin, async (request, response, next) => {
  const type = typeof request.query.type === 'string' ? request.query.type : 'all'
  const limit = Number(request.query.limit ?? 50)
  const offset = Number(request.query.offset ?? 0)
  if (!['all', 'reviews', 'access'].includes(type) ||
      !Number.isInteger(limit) || limit < 1 || limit > 100 ||
      !Number.isInteger(offset) || offset < 0 || offset > 10000) {
    return response.status(400).json({ error: 'Choose a supported audit filter and pagination range.' })
  }
  const reviewActions = [
    'pharmacy_verification_submitted',
    'pharmacy_approved',
    'pharmacy_rejected',
    'pharmacy_revoked',
    'pharmacy_evidence_rejected',
    'medicine_customer_listing_approved',
    'medicine_customer_listing_rejected',
  ]
  const accessActions = ['admin_login', 'pharmacy_evidence_viewed']
  const actions = type === 'reviews' ? reviewActions : type === 'access' ? accessActions : [...reviewActions, ...accessActions]
  try {
    const result = await pool.query(
      `SELECT e.id::int AS id, e.action, e.entity_type AS "entityType",
          p.id::int AS "pharmacyId", p.name AS "pharmacyName",
          COALESCE(u.full_name, 'System') AS "actorName", e.created_at AS "createdAt",
          COUNT(*) OVER()::int AS "totalCount"
       FROM audit_events e
       LEFT JOIN pharmacies p ON p.id = CASE
         WHEN e.entity_type = 'pharmacy' THEN e.entity_id
         WHEN e.entity_type = 'medicine' THEN (
           SELECT m.pharmacy_id FROM medicines m WHERE m.id = e.entity_id
         )
       END
       LEFT JOIN user_accounts u ON u.id = e.actor_user_id
       WHERE e.action = ANY($1::text[])
       ORDER BY e.created_at DESC, e.id DESC
       LIMIT $2 OFFSET $3`,
      [actions, limit, offset],
    )
    const total = result.rows[0]?.totalCount ?? 0
    response.set('Cache-Control', 'no-store')
    response.json({
      events: result.rows.map(({ totalCount: _totalCount, ...event }) => event),
      total,
      type,
      limit,
      offset,
    })
  } catch (error) {
    next(error)
  }
})

app.post('/api/admin/pharmacies/:id/decision', requireAdmin, async (request, response, next) => {
  const pharmacyId = Number(request.params.id)
  const decision = request.body?.decision
  const reason = typeof request.body?.reason === 'string' ? request.body.reason.trim() : null
  if (!Number.isSafeInteger(pharmacyId) || pharmacyId < 1 ||
      !['approved', 'rejected', 'revoked'].includes(decision) ||
      Object.keys(request.body ?? {}).some((key) => !['decision', 'reason'].includes(key))) {
    return response.status(400).json({ error: 'Choose an approved, rejected, or revoked decision.' })
  }
  if (decision !== 'approved' && (!reason || reason.length < 3 || reason.length > 500)) {
    return response.status(400).json({ error: 'A decision reason between 3 and 500 characters is required.' })
  }
  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const pharmacy = await client.query(
      `SELECT id, approval_status,
          EXISTS (
            SELECT 1 FROM pharmacy_verifications v
            WHERE v.pharmacy_id = pharmacies.id AND v.submitted_at IS NOT NULL
          ) AS "verificationSubmitted"
       FROM pharmacies WHERE id = $1 FOR UPDATE`,
      [pharmacyId],
    )
    if (!pharmacy.rowCount) {
      await client.query('ROLLBACK')
      return response.status(404).json({ error: 'Pharmacy was not found.' })
    }
    if (!pharmacy.rows[0].verificationSubmitted) {
      await client.query('ROLLBACK')
      return response.status(409).json({
        error: 'This pharmacy has not submitted verification details for review.',
        code: 'VERIFICATION_NOT_SUBMITTED',
      })
    }
    if (decision === 'approved' && !pharmacyEvidenceReady()) {
      await client.query('ROLLBACK')
      return response.status(503).json({
        error: pharmacyEvidenceBlocker(),
        code: 'VERIFICATION_EVIDENCE_UNAVAILABLE',
      })
    }
    if (decision === 'approved') {
      const verification = await client.query(
        `SELECT id::int AS id, registration_number AS "registrationNumber",
           license_number AS "licenseNumber",
           to_char(license_expiry_date, 'YYYY-MM-DD') AS "licenseExpiryDate",
           authorized_pharmacist_name AS "authorizedPharmacistName",
           authorized_pharmacist_registration AS "authorizedPharmacistRegistration",
           evidence_storage_key AS "evidenceStorageKey",
           evidence_mime_type AS "evidenceMimeType",
           evidence_file_size AS "evidenceFileSize",
           evidence_sha256 AS "evidenceSha256",
           evidence_scan_status AS "evidenceScanStatus",
           evidence_scanned_at AS "evidenceScannedAt"
         FROM pharmacy_verifications
         WHERE pharmacy_id = $1
         ORDER BY submitted_at DESC, id DESC
         LIMIT 1
         FOR UPDATE`,
        [pharmacyId],
      )
      const todayResult = await client.query('SELECT CURRENT_DATE::text AS today')
      const verificationRow = verification.rows[0]
      if (!hasCompletePharmacyVerification(verificationRow, todayResult.rows[0].today)) {
        await client.query('ROLLBACK')
        return response.status(409).json({
          error: 'Current licensing details and clean, privately stored evidence are required before approval.',
        })
      }
      let document
      try {
        document = decryptPharmacyEvidence(await objectStorage.get(verificationRow.evidenceStorageKey))
      } catch (error) {
        console.error('Pharmacy verification evidence could not be loaded for approval:', safeErrorDetails(error))
        await client.query('ROLLBACK')
        return response.status(503).json({
          error: 'Private evidence could not be verified. The pharmacy was not approved.',
          code: 'VERIFICATION_EVIDENCE_UNAVAILABLE',
        })
      }
      const file = { mimetype: verificationRow.evidenceMimeType, buffer: document }
      if (validatePharmacyEvidenceFile(file) ||
          createHash('sha256').update(document).digest('hex') !== verificationRow.evidenceSha256) {
        await client.query('ROLLBACK')
        return response.status(409).json({ error: 'Stored evidence failed integrity validation. The pharmacy was not approved.' })
      }
      try {
        await scanUploadedBuffer(document)
      } catch (error) {
        if (error.status === 400) {
          await client.query(
            `UPDATE pharmacy_verifications SET evidence_scan_status = 'infected', evidence_scanned_at = now()
             WHERE id = $1`,
            [verificationRow.id],
          )
          await client.query(
            `INSERT INTO audit_events (actor, actor_user_id, action, entity_type, entity_id, details)
             VALUES ($1, $2, 'pharmacy_evidence_rejected', 'pharmacy', $3, '{}'::jsonb)`,
            [request.user.email, request.user.id, pharmacyId],
          )
          await client.query('COMMIT')
          return response.status(409).json({ error: 'Malware screening rejected the evidence. The pharmacy was not approved.' })
        }
        await client.query('ROLLBACK')
        return response.status(503).json({
          error: error.message || 'Malware screening is unavailable. The pharmacy was not approved.',
          code: 'VERIFICATION_EVIDENCE_UNAVAILABLE',
        })
      }
      await client.query(
        `UPDATE pharmacy_verifications SET evidence_scan_status = 'clean', evidence_scanned_at = now()
         WHERE id = $1`,
        [verificationRow.id],
      )
    }
    const result = await client.query(
      `UPDATE pharmacies SET approval_status = $2, rejection_reason = $3,
         approved_at = CASE WHEN $2 = 'approved' THEN now() ELSE NULL END,
         approved_by = CASE WHEN $2 = 'approved' THEN $4::bigint ELSE NULL END
       WHERE id = $1
       RETURNING id::int AS id, approval_status AS "approvalStatus",
         rejection_reason AS "rejectionReason"`,
      [pharmacyId, decision, reason, request.user.id],
    )
    await client.query(
      `UPDATE pharmacy_verifications
       SET decision = $2, reviewed_at = now(), reviewed_by = $3, rejection_reason = $4
       WHERE id = (
         SELECT id FROM pharmacy_verifications
         WHERE pharmacy_id = $1
         ORDER BY submitted_at DESC, id DESC
         LIMIT 1
       )`,
      [pharmacyId, decision, request.user.id, reason],
    )
    await client.query(
      `INSERT INTO audit_events (actor, actor_user_id, action, entity_type, entity_id, details)
       VALUES ($1, $2, $3, 'pharmacy', $4, $5::jsonb)`,
      [request.user.email, request.user.id, `pharmacy_${decision}`, pharmacyId, JSON.stringify({ reason })],
    )
    await client.query('COMMIT')
    response.set('Cache-Control', 'no-store')
    response.json(result.rows[0])
  } catch (error) {
    if (client) await rollbackTransaction(client)
    next(error)
  } finally {
    client?.release()
  }
})

app.get('/api/categories', async (_request, response, next) => {
  try {
    const result = await pool.query('SELECT id, name, description FROM categories ORDER BY name')
    response.json(result.rows)
  } catch (error) {
    next(error)
  }
})

app.get('/api/catalog/pharmacies', async (request, response, next) => {
  try {
    const search = typeof request.query.search === 'string' ? request.query.search.trim() : ''
    const result = await pool.query(
      `SELECT p.id::int AS id, p.name, p.address, p.city, p.state,
        p.latitude::float8 AS latitude, p.longitude::float8 AS longitude,
        COALESCE((ps.setting_value->>'pickupAvailable')::boolean, true) AS "pickupAvailable",
        CASE WHEN jsonb_typeof(ps.setting_value->'deliveryFee') = 'number'
          THEN (ps.setting_value->>'deliveryFee')::float8 ELSE NULL END AS "deliveryFee",
        CASE WHEN jsonb_typeof(ps.setting_value->'deliveryAvailable') = 'boolean'
          THEN (ps.setting_value->>'deliveryAvailable')::boolean
          ELSE COALESCE(jsonb_typeof(ps.setting_value->'deliveryFee') = 'number', false)
        END AS "deliveryAvailable"
       FROM pharmacies p
       LEFT JOIN pharmacy_settings ps ON ps.setting_key = 'marketplace:' || p.id::text
       WHERE p.approval_status = 'approved'
         AND EXISTS (SELECT 1 FROM pharmacy_subscriptions ss
           WHERE ss.pharmacy_id = p.id AND ss.valid_until >= CURRENT_DATE)
         AND ($1 = '' OR p.name ILIKE '%' || $1 || '%' OR p.city ILIKE '%' || $1 || '%')
       ORDER BY p.name`,
      [search],
    )
    response.json(result.rows)
  } catch (error) {
    next(error)
  }
})

function validCoordinatePair(latitude, longitude) {
  return (latitude === null && longitude === null) ||
    (typeof latitude === 'number' && Number.isFinite(latitude) && latitude >= -90 && latitude <= 90 &&
      typeof longitude === 'number' && Number.isFinite(longitude) && longitude >= -180 && longitude <= 180)
}

function pharmacyDistanceKm(originLatitude, originLongitude, latitude, longitude) {
  const distance = pharmacyDistanceKmExact(originLatitude, originLongitude, latitude, longitude)
  return distance === null ? null : Math.round(distance * 10) / 10
}

function pharmacyDistanceKmExact(originLatitude, originLongitude, latitude, longitude) {
  if ([originLatitude, originLongitude, latitude, longitude].some((value) => value === null || value === undefined)) return null
  const radians = (degrees) => degrees * Math.PI / 180
  const latitudeDelta = radians(latitude - originLatitude)
  const longitudeDelta = radians(longitude - originLongitude)
  const haversine = Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(originLatitude)) * Math.cos(radians(latitude)) * Math.sin(longitudeDelta / 2) ** 2
  const boundedHaversine = Math.min(1, Math.max(0, haversine))
  return 6371 * 2 * Math.atan2(Math.sqrt(boundedHaversine), Math.sqrt(1 - boundedHaversine))
}

function publicMarketplaceSettings(row, originLatitude = null, originLongitude = null) {
  const settings = row.setting_value ?? {}
  const deliveryFee = Number.isFinite(Number(settings.deliveryFee)) && settings.deliveryFee !== null
    ? Number(settings.deliveryFee)
    : null
  const deliveryAvailable = typeof settings.deliveryAvailable === 'boolean'
    ? settings.deliveryAvailable
    : deliveryFee !== null
  return {
    id: Number(row.id),
    name: row.name,
    phone: row.phone,
    address: row.address,
    city: row.city,
    state: row.state,
    pickupAvailable: settings.pickupAvailable !== false,
    deliveryAvailable,
    deliveryFee,
    upiQrAvailable: Boolean(row.upi_qr_available),
    distanceKm: pharmacyDistanceKm(originLatitude, originLongitude, row.latitude, row.longitude),
  }
}

app.post('/api/me/pharmacy-recommendations', requireCustomer, async (request, response, next) => {
  const body = request.body ?? {}
  const latitude = body.latitude
  const longitude = body.longitude
  const catalogueProductId = body.catalogueProductId
  const pageSize = body.pageSize ?? 10
  if (
    !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
    !Number.isFinite(longitude) || longitude < -180 || longitude > 180 ||
    !Number.isSafeInteger(catalogueProductId) || catalogueProductId < 1 ||
    !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 50 ||
    Object.keys(body).some((key) => !['latitude', 'longitude', 'catalogueProductId', 'pageSize'].includes(key))
  ) {
    return response.status(400).json({ error: 'Choose valid coordinates, a catalogue product and page size.' })
  }

  try {
    const [nearbyResult, purchaseHistoryResult] = await Promise.all([
      pool.query(
        `SELECT p.id::int AS id, p.name, p.phone, p.address, p.city, p.state,
           p.latitude::float8 AS latitude, p.longitude::float8 AS longitude,
           ps.setting_value,
           EXISTS (
             SELECT 1 FROM pharmacy_upi_qr_codes q WHERE q.pharmacy_id = p.id
           ) AS upi_qr_available,
           m.id::int AS "medicineId", m.name AS "medicineName",
           m.price::float8 AS price,
           ${availableStockExpression}::int AS "availableStock",
           m.prescription_required AS "prescriptionRequired"
         FROM pharmacies p
         JOIN medicines m ON m.pharmacy_id = p.id
           AND m.catalogue_product_id = $1 AND m.is_active
           AND m.customer_listing_status = 'approved'
         LEFT JOIN pharmacy_settings ps ON ps.setting_key = 'marketplace:' || p.id::text
         WHERE p.approval_status = 'approved'
           AND EXISTS (SELECT 1 FROM pharmacy_subscriptions ss
             WHERE ss.pharmacy_id = p.id AND ss.valid_until >= CURRENT_DATE)
           AND p.latitude IS NOT NULL AND p.longitude IS NOT NULL
           AND ${availableStockExpression} > 0
         ORDER BY p.id, m.id`,
        [catalogueProductId],
      ),
      pool.query(
        `WITH customer_purchases AS (
           SELECT DISTINCT ON (m.id)
             m.id::int AS "medicineId", m.name, m.price::float8 AS "currentPrice",
             ${availableStockExpression}::int AS "availableStock",
             m.prescription_required AS "prescriptionRequired",
             m.customer_listing_status = 'approved' AS "customerListingApproved",
             o.created_at AS "lastPurchasedAt"
           FROM sales_orders o
           JOIN customers c ON c.id = o.customer_id
           JOIN sales_order_items oi ON oi.order_id = o.id
           JOIN medicines m ON m.id = oi.medicine_id
           JOIN pharmacies p ON p.id = m.pharmacy_id
             AND EXISTS (SELECT 1 FROM pharmacy_subscriptions ss
               WHERE ss.pharmacy_id = p.id AND ss.valid_until >= CURRENT_DATE)
           WHERE c.user_account_id = $1 AND o.status = 'delivered'
             AND m.catalogue_product_id = $2
           ORDER BY m.id, o.created_at DESC
         )
         SELECT "medicineId", name, "currentPrice", "availableStock",
           "prescriptionRequired", "lastPurchasedAt", "customerListingApproved",
           "availableStock" > 0 AND "customerListingApproved" AS available
         FROM customer_purchases
         ORDER BY "lastPurchasedAt" DESC, "medicineId"`,
        [request.user.id, catalogueProductId],
      ),
    ])
    const nearbyItems = nearbyResult.rows
      .map((row) => {
        const settings = publicMarketplaceSettings(row, latitude, longitude)
        return {
          ...settings,
          latitude: row.latitude,
          longitude: row.longitude,
          medicineId: row.medicineId,
          medicineName: row.medicineName,
          price: row.price,
          availableStock: row.availableStock,
          available: row.availableStock > 0,
          prescriptionRequired: row.prescriptionRequired,
        }
      })
      .filter((item) => {
        const exactDistanceKm = pharmacyDistanceKmExact(latitude, longitude, item.latitude, item.longitude)
        return exactDistanceKm !== null && exactDistanceKm <= 5 + 1e-8
      })
      .sort((left, right) => left.distanceKm - right.distanceKm || left.id - right.id)
      .slice(0, pageSize)
    response.set('Cache-Control', 'no-store')
    response.json({
      nearby: { radiusKm: 5, items: nearbyItems },
      recentlyPurchased: purchaseHistoryResult.rows,
      buyAgain: purchaseHistoryResult.rows,
    })
  } catch (error) {
    next(error)
  }
})

app.get('/api/pharmacies/:id', async (request, response, next) => {
  const id = Number(request.params.id)
  const latitude = request.query.latitude === undefined ? null : Number(request.query.latitude)
  const longitude = request.query.longitude === undefined ? null : Number(request.query.longitude)
  if (!Number.isSafeInteger(id) || id < 1) return response.status(400).json({ error: 'Invalid pharmacy ID.' })
  if ((request.query.latitude !== undefined || request.query.longitude !== undefined) &&
      !validCoordinatePair(latitude, longitude)) {
    return response.status(400).json({ error: 'Provide a valid latitude and longitude pair.' })
  }
  try {
    const result = await pool.query(
      `SELECT p.id::int AS id, p.name, p.phone, p.address, p.city, p.state,
        p.latitude, p.longitude, ps.setting_value,
        EXISTS (SELECT 1 FROM pharmacy_upi_qr_codes q WHERE q.pharmacy_id = p.id) AS upi_qr_available
       FROM pharmacies p
       LEFT JOIN pharmacy_settings ps ON ps.setting_key = 'marketplace:' || p.id::text
       WHERE p.id = $1 AND p.approval_status = 'approved'
         AND EXISTS (SELECT 1 FROM pharmacy_subscriptions ss
           WHERE ss.pharmacy_id = p.id AND ss.valid_until >= CURRENT_DATE)`,
      [id],
    )
    if (!result.rowCount) return response.status(404).json({ error: 'Verified pharmacy was not found.' })
    response.json(publicMarketplaceSettings(result.rows[0], latitude, longitude))
  } catch (error) {
    next(error)
  }
})

app.get('/api/pharmacies/:id/upi-qr', async (request, response, next) => {
  const id = Number(request.params.id)
  if (!Number.isSafeInteger(id) || id < 1) return response.status(400).json({ error: 'Invalid pharmacy ID.' })
  try {
    const result = await pool.query(
      `SELECT q.mime_type, q.image_data, q.storage_key
       FROM pharmacy_upi_qr_codes q
       JOIN pharmacies p ON p.id = q.pharmacy_id
       WHERE p.id = $1 AND p.approval_status = 'approved'
         AND EXISTS (SELECT 1 FROM pharmacy_subscriptions ss
           WHERE ss.pharmacy_id = p.id AND ss.valid_until >= CURRENT_DATE)`,
      [id],
    )
    if (!result.rowCount) return response.status(404).json({ error: 'This pharmacy has not configured a UPI QR code.' })
    const image = result.rows[0].storage_key
      ? objectStorage
        ? await objectStorage.get(result.rows[0].storage_key)
        : null
      : result.rows[0].image_data
    if (!image) throw new ApiError(503, 'UPI QR storage is not available.', 'OBJECT_STORAGE_UNAVAILABLE')
    response.set({
      'Content-Type': result.rows[0].mime_type,
      'Content-Length': image.length,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    })
    response.send(image)
  } catch (error) {
    next(error)
  }
})

app.get('/api/owner/marketplace-settings', requireOwner, async (request, response, next) => {
  try {
    const result = await pool.query(
      `SELECT p.name, p.latitude, p.longitude, ps.setting_value,
        EXISTS (SELECT 1 FROM pharmacy_upi_qr_codes q WHERE q.pharmacy_id = p.id) AS upi_qr_available
       FROM pharmacies p
       LEFT JOIN pharmacy_settings ps ON ps.setting_key = 'marketplace:' || p.id::text
       WHERE p.id = $1`,
      [request.user.pharmacyId],
    )
    if (!result.rowCount) return response.status(404).json({ error: 'Pharmacy was not found.' })
    const row = result.rows[0]
    const settings = row.setting_value ?? {}
    const deliveryFee = Number.isFinite(Number(settings.deliveryFee)) && settings.deliveryFee !== null
      ? Number(settings.deliveryFee)
      : ''
    response.json({
      name: row.name,
      latitude: row.latitude,
      longitude: row.longitude,
      pickupAvailable: settings.pickupAvailable !== false,
      deliveryAvailable: typeof settings.deliveryAvailable === 'boolean'
        ? settings.deliveryAvailable
        : deliveryFee !== '',
      deliveryFee,
      upiQrAvailable: row.upi_qr_available,
      upiQrUploadsEnabled: clamAvEnabled,
    })
  } catch (error) {
    next(error)
  }
})

app.put('/api/owner/marketplace-settings', requireOwner, async (request, response, next) => {
  const body = request.body && typeof request.body === 'object' && !Array.isArray(request.body)
    ? request.body
    : {}
  if (Object.keys(body).some((field) =>
    !['name', 'latitude', 'longitude', 'deliveryFee', 'deliveryAvailable', 'pickupAvailable'].includes(field)
  )) {
    return response.status(400).json({ error: 'Marketplace settings include unsupported fields.' })
  }
  const name = body.name === undefined ? undefined : typeof body.name === 'string' ? body.name.trim() : null
  const latitude = body.latitude === '' || body.latitude === undefined
    ? null
    : body.latitude
  const longitude = body.longitude === '' || body.longitude === undefined
    ? null
    : body.longitude
  const deliveryFee = body.deliveryFee === '' || body.deliveryFee === undefined
    ? null
    : body.deliveryFee
  const pickupAvailable = body.pickupAvailable
  const deliveryAvailable = body.deliveryAvailable === undefined
    ? deliveryFee !== null
    : body.deliveryAvailable
  if (name === null || (name !== undefined && (name.length < 2 || name.length > 120))) {
    return response.status(400).json({ error: 'Pharmacy name must be between 2 and 120 characters.' })
  }
  if (!validCoordinatePair(latitude, longitude)) {
    return response.status(400).json({ error: 'Enter both valid coordinates or leave both blank.' })
  }
  if (deliveryFee !== null && (typeof deliveryFee !== 'number' || !Number.isFinite(deliveryFee) || deliveryFee < 0 || deliveryFee > 100000)) {
    return response.status(400).json({ error: 'Delivery fee must be a non-negative amount up to ₹100,000, or left blank.' })
  }
  if (typeof pickupAvailable !== 'boolean') {
    return response.status(400).json({ error: 'Choose whether pharmacy pickup is available.' })
  }
  if (typeof deliveryAvailable !== 'boolean') {
    return response.status(400).json({ error: 'Choose whether pharmacy delivery is available.' })
  }
  if (deliveryAvailable && deliveryFee === null) {
    return response.status(400).json({ error: 'Enter a delivery fee before enabling delivery. Use 0 for free delivery.' })
  }
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const pharmacy = await client.query(
      `UPDATE pharmacies SET name = COALESCE($2, name), latitude = $3, longitude = $4, updated_at = now()
       WHERE id = $1 RETURNING id`,
      [request.user.pharmacyId, name ?? null, latitude, longitude],
    )
    if (!pharmacy.rowCount) {
      await client.query('ROLLBACK')
      return response.status(404).json({ error: 'Pharmacy was not found.' })
    }
    const value = { deliveryAvailable, pickupAvailable, deliveryFee }
    await client.query(
      `INSERT INTO pharmacy_settings (setting_key, setting_value, updated_at)
       VALUES ($1, $2::jsonb, now())
       ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_at = now()`,
      [`marketplace:${request.user.pharmacyId}`, JSON.stringify(value)],
    )
    await client.query('COMMIT')
    response.json({ name: name ?? undefined, latitude, longitude, ...value })
  } catch (error) {
    await client.query('ROLLBACK')
    next(error)
  } finally {
    client.release()
  }
})

app.post('/api/owner/marketplace-settings/upi-qr', requireOwner, requireMalwareScanner, parseUpiQrUpload, async (request, response, next) => {
  const fileError = validateUpiQrFile(request.file)
  if (fileError) return response.status(400).json({ error: fileError })
  try {
    await scanUploadedBuffer(request.file.buffer)
  } catch (error) {
    return next(error)
  }
  const pharmacyId = request.user.pharmacyId
  const fileExtension = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[request.file.mimetype]
  const storageKey = objectStorage ? `upi-qr/${pharmacyId}/${randomUUID()}.${fileExtension}` : null
  try {
    const existing = await pool.query(
      'SELECT storage_key FROM pharmacy_upi_qr_codes WHERE pharmacy_id = $1',
      [pharmacyId],
    )
    if (storageKey) {
      await objectStorage.put(storageKey, request.file.buffer, { contentType: request.file.mimetype })
    }
    await pool.query(
      `INSERT INTO pharmacy_upi_qr_codes (pharmacy_id, mime_type, image_data, storage_key, updated_at)
       VALUES ($1, $2, $3, $4, now())
       ON CONFLICT (pharmacy_id) DO UPDATE
       SET mime_type = EXCLUDED.mime_type, image_data = EXCLUDED.image_data,
           storage_key = EXCLUDED.storage_key, updated_at = now()`,
      [pharmacyId, request.file.mimetype, storageKey ? null : request.file.buffer, storageKey],
    )
    if (existing.rows[0]?.storage_key && objectStorage) {
      try {
        await objectStorage.delete(existing.rows[0].storage_key)
      } catch (cleanupError) {
        console.error('Could not remove a replaced UPI QR object:', safeErrorDetails(cleanupError))
      }
    }
    response.json({ upiQrAvailable: true })
  } catch (error) {
    if (storageKey) {
      try {
        await objectStorage.delete(storageKey)
      } catch (cleanupError) {
        console.error('Could not remove an uncommitted UPI QR object:', safeErrorDetails(cleanupError))
      }
    }
    next(error)
  }
})

app.delete('/api/owner/marketplace-settings/upi-qr', requireOwner, async (request, response, next) => {
  try {
    const existing = await pool.query(
      'SELECT storage_key FROM pharmacy_upi_qr_codes WHERE pharmacy_id = $1',
      [request.user.pharmacyId],
    )
    await pool.query(
      'DELETE FROM pharmacy_upi_qr_codes WHERE pharmacy_id = $1',
      [request.user.pharmacyId],
    )
    if (existing.rows[0]?.storage_key && objectStorage) {
      try {
        await objectStorage.delete(existing.rows[0].storage_key)
      } catch (error) {
        console.error('Could not remove a deleted UPI QR object:', safeErrorDetails(error))
      }
    }
    response.status(204).end()
  } catch (error) {
    next(error)
  }
})

app.get('/api/catalog/categories', async (_request, response, next) => {
  try {
    const result = await pool.query('SELECT name FROM categories ORDER BY name')
    response.json(result.rows)
  } catch (error) {
    next(error)
  }
})

app.get('/api/catalog/compare', async (request, response, next) => {
  const productKey = typeof request.query.productKey === 'string' ? request.query.productKey.trim() : ''
  const medicineId = Number(productKey)
  const latitude = request.query.latitude === undefined ? null : Number(request.query.latitude)
  const longitude = request.query.longitude === undefined ? null : Number(request.query.longitude)
  if (!Number.isSafeInteger(medicineId) || medicineId < 1) {
    return response.status(400).json({ error: 'Choose a valid product to compare.' })
  }
  if ((request.query.latitude !== undefined || request.query.longitude !== undefined) &&
      !validCoordinatePair(latitude, longitude)) {
    return response.status(400).json({ error: 'Provide a valid latitude and longitude pair.' })
  }
  try {
    const sourceResult = await pool.query(
      `SELECT m.id::int AS id, m.pharmacy_id::int AS "pharmacyId", m.name,
        m.brand_name AS "brandName",
        m.generic_name AS "genericName", m.strength, m.dosage_form AS "dosageForm",
        m.pack_quantity AS "packQuantity", m.pack_unit AS "packUnit", m.pack,
        m.prescription_required AS "prescriptionRequired",
        m.price::float8 AS price, m.stock, ${availableStockExpression}::int AS "availableStock",
        m.description, m.image_url AS "imageUrl", COALESCE(c.name, 'Uncategorized') AS category,
        p.name AS "pharmacyName", p.approval_status AS "pharmacyApprovalStatus"
       FROM medicines m
       JOIN pharmacies p ON p.id = m.pharmacy_id
       JOIN pharmacy_subscriptions ss
         ON ss.pharmacy_id = p.id AND ss.valid_until >= CURRENT_DATE
       LEFT JOIN categories c ON c.id = m.category_id
       WHERE m.id = $1 AND m.is_active
         AND m.customer_listing_status = 'approved'`,
      [medicineId],
    )
    if (!sourceResult.rowCount || sourceResult.rows[0].pharmacyApprovalStatus !== 'approved') {
      return response.status(404).json({ error: 'This medicine listing is no longer available from a verified pharmacy.' })
    }

    const source = sourceResult.rows[0]
    const identity = {
      brandName: source.brandName,
      genericName: source.genericName,
      strength: source.strength,
      dosageForm: source.dosageForm,
      packQuantity: source.packQuantity === null ? null : Number(source.packQuantity),
      packUnit: source.packUnit,
    }
    const identityComplete = Object.values(identity).every((value) =>
      typeof value === 'string' ? Boolean(value.trim()) : Number.isSafeInteger(value) && value > 0,
    )

    const selectListings = async () => {
      const result = await pool.query(
        `SELECT m.id::int AS "medicineId", m.pharmacy_id::int AS "pharmacyId",
          p.name AS "pharmacyName", p.address, p.city, p.state, p.phone,
          m.name, m.brand_name AS "brandName", m.generic_name AS "genericName",
          m.strength, m.dosage_form AS "dosageForm", m.pack_quantity AS "packQuantity",
          m.pack_unit AS "packUnit", m.pack, m.prescription_required AS "prescriptionRequired",
          m.price::float8 AS price,
          m.stock, ${availableStockExpression}::int AS "availableStock",
          m.description, m.image_url AS "imageUrl", COALESCE(c.name, 'Uncategorized') AS category,
          COALESCE((ps.setting_value->>'pickupAvailable')::boolean, true) AS "pickupAvailable",
          CASE WHEN jsonb_typeof(ps.setting_value->'deliveryFee') = 'number'
            THEN (ps.setting_value->>'deliveryFee')::float8 ELSE NULL END AS "deliveryFee",
          CASE WHEN jsonb_typeof(ps.setting_value->'deliveryAvailable') = 'boolean'
            THEN (ps.setting_value->>'deliveryAvailable')::boolean
            ELSE COALESCE(jsonb_typeof(ps.setting_value->'deliveryFee') = 'number', false)
          END AS "deliveryAvailable",
          p.latitude, p.longitude
         FROM medicines m
         JOIN pharmacies p ON p.id = m.pharmacy_id AND p.approval_status = 'approved'
         JOIN pharmacy_subscriptions subscription
           ON subscription.pharmacy_id = p.id AND subscription.valid_until >= CURRENT_DATE
         LEFT JOIN categories c ON c.id = m.category_id
         LEFT JOIN pharmacy_settings ps ON ps.setting_key = 'marketplace:' || p.id::text
         WHERE m.is_active AND m.customer_listing_status = 'approved'
           AND lower(btrim(m.brand_name)) = lower(btrim($1)) AND
             lower(btrim(m.generic_name)) = lower(btrim($2)) AND
             lower(btrim(m.strength)) = lower(btrim($3)) AND
             lower(btrim(m.dosage_form)) = lower(btrim($4)) AND
             m.pack_quantity = $5 AND lower(btrim(m.pack_unit)) = lower(btrim($6))
         ORDER BY m.price, p.name`,
        [identity.brandName, identity.genericName, identity.strength, identity.dosageForm,
          identity.packQuantity, identity.packUnit],
      )
      return result.rows.map((row) => ({
        ...row,
        available: Number(row.availableStock) > 0,
        availableStock: Number(row.availableStock),
        packQuantity: row.packQuantity === null ? null : Number(row.packQuantity),
        distanceKm: pharmacyDistanceKm(latitude, longitude, row.latitude, row.longitude),
      }))
    }

    const listings = identityComplete
      ? await selectListings()
      : []
    let nonIdenticalListings = []
    if (identityComplete) {
      const result = await pool.query(
        `SELECT m.id::int AS "medicineId", m.pharmacy_id::int AS "pharmacyId",
          p.name AS "pharmacyName", m.name, m.brand_name AS "brandName",
          m.generic_name AS "genericName", m.strength, m.dosage_form AS "dosageForm",
          m.pack_quantity AS "packQuantity", m.pack_unit AS "packUnit", m.pack,
          m.price::float8 AS price, m.stock,
          ${availableStockExpression}::int AS "availableStock"
         FROM medicines m
         JOIN pharmacies p ON p.id = m.pharmacy_id AND p.approval_status = 'approved'
         JOIN pharmacy_subscriptions ss
           ON ss.pharmacy_id = p.id AND ss.valid_until >= CURRENT_DATE
         WHERE m.is_active AND m.customer_listing_status = 'approved' AND m.id <> $1 AND (
           ($2 <> '' AND lower(btrim(m.generic_name)) = lower(btrim($2))) OR
           ($3 <> '' AND lower(btrim(m.brand_name)) = lower(btrim($3)))
         ) AND NOT COALESCE((
           lower(btrim(m.brand_name)) = lower(btrim($3)) AND
           lower(btrim(m.generic_name)) = lower(btrim($2)) AND
           lower(btrim(m.strength)) = lower(btrim($4)) AND
           lower(btrim(m.dosage_form)) = lower(btrim($5)) AND
           m.pack_quantity = $6 AND lower(btrim(m.pack_unit)) = lower(btrim($7))
         ), false)
         ORDER BY m.name, p.name LIMIT 30`,
        [medicineId, identity.genericName ?? '', identity.brandName ?? '',
          identity.strength, identity.dosageForm, identity.packQuantity, identity.packUnit],
      )
      nonIdenticalListings = result.rows.map((row) => ({
        ...row,
        available: Number(row.availableStock) > 0,
        availableStock: Number(row.availableStock),
        packQuantity: row.packQuantity === null ? null : Number(row.packQuantity),
        nonIdentical: true,
      }))
    }
    response.json({
      product: { ...source, ...identity, identityComplete },
      listings,
      nonIdenticalListings,
      exactMatchCriteria: ['brand', 'generic ingredient', 'strength', 'dosage form', 'pack quantity', 'pack unit'],
      approximateDistanceOnly: true,
    })
  } catch (error) {
    next(error)
  }
})

app.post('/api/categories', requireOwner, async (request, response, next) => {
  const name = typeof request.body.name === 'string' ? request.body.name.trim() : ''
  if (!name) return response.status(400).json({ error: 'Category name is required.' })

  try {
    const result = await pool.query(
      `INSERT INTO categories (name, description) VALUES ($1, $2)
       ON CONFLICT (name) DO UPDATE SET description = EXCLUDED.description
       RETURNING id, name, description`,
      [name, typeof request.body.description === 'string' ? request.body.description.trim() || null : null],
    )
    response.status(201).json(result.rows[0])
  } catch (error) {
    next(error)
  }
})

app.get('/api/catalog/medicines', async (request, response, next) => {
  const pharmacyIdValue = request.query.pharmacyId
  const pharmacyId = Number(pharmacyIdValue)
  const query = typeof request.query.q === 'string' ? request.query.q.trim() : ''
  const category = typeof request.query.category === 'string' ? request.query.category.trim() : ''
  const page = Math.max(1, Number.parseInt(String(request.query.page || '1'), 10) || 1)
  const pageSize = Math.min(60, Math.max(1, Number.parseInt(String(request.query.pageSize || '30'), 10) || 30))
  if (
    pharmacyIdValue !== undefined &&
    (typeof pharmacyIdValue !== 'string' || !Number.isSafeInteger(pharmacyId) || pharmacyId < 1)
  ) {
    return response.status(400).json({ error: 'Invalid pharmacy ID.' })
  }
  try {
    const result = await pool.query(
      `SELECT m.id::int AS id, m.pharmacy_id::int AS "pharmacyId",
        p.name AS "pharmacyName", m.name, m.brand_name AS "brandName",
        m.generic_name AS "genericName", m.strength, m.dosage_form AS "dosageForm",
        m.pack_quantity AS "packQuantity", m.pack_unit AS "packUnit",
        COALESCE((ps.setting_value->>'pickupAvailable')::boolean, true) AS "pickupAvailable",
        CASE WHEN jsonb_typeof(ps.setting_value->'deliveryFee') = 'number'
          THEN (ps.setting_value->>'deliveryFee')::float8 ELSE NULL END AS "deliveryFee",
        CASE WHEN jsonb_typeof(ps.setting_value->'deliveryAvailable') = 'boolean'
          THEN (ps.setting_value->>'deliveryAvailable')::boolean
          ELSE COALESCE(jsonb_typeof(ps.setting_value->'deliveryFee') = 'number', false)
        END AS "deliveryAvailable",
        COALESCE(c.name, 'Uncategorized') AS category,
        m.pack, m.price::float8 AS price, ${availableStockExpression}::int AS stock,
        m.description, m.image_url AS "imageUrl",
        COALESCE(r.rating, 0)::float8 AS rating, COALESCE(r."reviewCount", 0)::int AS "reviewCount"
       FROM medicines m
       LEFT JOIN categories c ON c.id = m.category_id
       JOIN pharmacies p ON p.id = m.pharmacy_id AND p.approval_status = 'approved'
       JOIN pharmacy_subscriptions subscription
         ON subscription.pharmacy_id = p.id AND subscription.valid_until >= CURRENT_DATE
       LEFT JOIN pharmacy_settings ps ON ps.setting_key = 'marketplace:' || p.id::text
       LEFT JOIN (
         SELECT r.medicine_id, AVG(r.rating)::float8 AS rating, COUNT(*)::int AS "reviewCount"
         FROM product_reviews r
         WHERE EXISTS (
           SELECT 1 FROM sales_orders o
           WHERE o.id = r.order_id AND o.customer_id = r.customer_id AND o.status = 'delivered'
             AND EXISTS (
               SELECT 1 FROM sales_order_items i
               WHERE i.order_id = o.id AND i.medicine_id = r.medicine_id
             )
         )
         GROUP BY r.medicine_id
       ) r ON r.medicine_id = m.id
       WHERE m.is_active AND m.customer_listing_status = 'approved'
         AND (${availableStockExpression}) > 0
         AND ($1::bigint IS NULL OR m.pharmacy_id = $1)
         AND ($2 = '' OR m.name ILIKE '%' || $2 || '%' OR m.brand_name ILIKE '%' || $2 || '%'
           OR m.generic_name ILIKE '%' || $2 || '%' OR m.composition ILIKE '%' || $2 || '%'
           OR m.barcode ILIKE '%' || $2 || '%' OR m.strength ILIKE '%' || $2 || '%'
           OR m.dosage_form ILIKE '%' || $2 || '%' OR m.manufacturer ILIKE '%' || $2 || '%'
           OR c.name ILIKE '%' || $2 || '%')
         AND ($3 = '' OR c.name = $3)
       ORDER BY m.name LIMIT $4 OFFSET $5`,
      [pharmacyIdValue === undefined ? null : pharmacyId, query, category, pageSize, (page - 1) * pageSize],
    )
    response.json(result.rows)
  } catch (error) {
    next(error)
  }
})

app.get('/api/medicines/:id', async (request, response, next) => {
  const medicineId = Number(request.params.id)
  const pharmacyId = request.query.pharmacyId === undefined ? null : Number(request.query.pharmacyId)
  if (!Number.isSafeInteger(medicineId) || medicineId < 1) {
    return response.status(400).json({ error: 'Invalid medicine ID.' })
  }
  if (pharmacyId !== null && (!Number.isSafeInteger(pharmacyId) || pharmacyId < 1)) {
    return response.status(400).json({ error: 'Invalid pharmacy ID.' })
  }

  try {
    const result = await pool.query(
      `SELECT m.id::int AS id, m.pharmacy_id::int AS "pharmacyId", p.name AS "pharmacyName",
        m.name, m.brand_name AS "brandName", m.generic_name AS "genericName", m.strength,
        m.dosage_form AS "dosageForm", m.pack_quantity AS "packQuantity", m.pack_unit AS "packUnit",
        m.pack, m.price::float8 AS price, m.stock, m.reorder_level AS "reorderLevel",
        ${availableStockExpression}::int AS "availableStock",
        m.expiry_date::text AS "expiryDate", (m.expiry_date < ${inventoryTodayExpression}) AS "isExpired",
        (m.expiry_date BETWEEN ${inventoryTodayExpression} AND ${inventoryTodayExpression} + 30) AS "expiresSoon",
        m.manufacturer, m.batch_number AS "batchNumber",
        m.gst_rate::float8 AS "gstRate", m.hsn_code AS "hsnCode",
        m.prescription_required AS "prescriptionRequired", m.description,
        m.image_url AS "imageUrl", m.is_active AS "isActive",
        m.customer_listing_status AS "customerListingStatus",
        COALESCE(c.id, 0)::int AS "categoryId", COALESCE(c.name, 'Uncategorized') AS category,
        COALESCE(r.rating, 0)::float8 AS rating, COALESCE(r."reviewCount", 0)::int AS "reviewCount",
        EXISTS (SELECT 1 FROM inventory_batches ib WHERE ib.medicine_id = m.id) AS "hasBatches",
        COALESCE((SELECT SUM(ib.quantity_remaining)::int FROM inventory_batches ib
          WHERE ib.medicine_id = m.id AND ib.quantity_remaining > 0
            AND ib.expiry_date IS NOT NULL AND ib.expiry_date < ${inventoryTodayExpression}), 0)::int AS "expiredBatchQuantity"
       FROM medicines m
       JOIN pharmacies p ON p.id = m.pharmacy_id AND p.approval_status = 'approved'
       JOIN pharmacy_subscriptions ss
         ON ss.pharmacy_id = p.id AND ss.valid_until >= CURRENT_DATE
       LEFT JOIN categories c ON c.id = m.category_id
       LEFT JOIN (
         SELECT r.medicine_id, AVG(r.rating)::float8 AS rating, COUNT(*)::int AS "reviewCount"
         FROM product_reviews r
         WHERE EXISTS (
           SELECT 1 FROM sales_orders o
           WHERE o.id = r.order_id AND o.customer_id = r.customer_id AND o.status = 'delivered'
             AND EXISTS (
               SELECT 1 FROM sales_order_items i
               WHERE i.order_id = o.id AND i.medicine_id = r.medicine_id
             )
         )
         GROUP BY r.medicine_id
       ) r ON r.medicine_id = m.id
       WHERE m.id = $1 AND m.customer_listing_status = 'approved'`,
      [medicineId],
    )
    if (!result.rowCount) return response.status(404).json({ error: 'Medicine was not found at an approved pharmacy.' })

    const medicine = result.rows[0]
    const availableStock = Number(medicine.availableStock)
    const available = medicine.isActive && availableStock > 0
    const expired = medicine.isExpired === true
    const availabilityReason = !medicine.isActive
      ? 'inactive'
      : expired
        ? 'expired'
        : available
          ? null
          : medicine.hasBatches && Number(medicine.expiredBatchQuantity) > 0
            ? 'expired_batches'
            : 'out_of_stock'
    const warnings = []
    if (medicine.prescriptionRequired) warnings.push('Prescription required. A pharmacist must verify it before dispensing.')
    if (expired) warnings.push('This medicine listing is expired and cannot be purchased.')
    else if (medicine.hasBatches && Number(medicine.expiredBatchQuantity) > 0) {
      warnings.push(`${medicine.expiredBatchQuantity} expired batch unit(s) are excluded from sellable stock.`)
    }
    if (available && availableStock <= Number(medicine.reorderLevel)) {
      warnings.push('Limited sellable stock is available.')
    }
    if (!expired && medicine.expiresSoon) warnings.push('This medicine listing expires within 30 days.')

    let recommendations = []
    if (medicine.isActive && medicine.categoryId > 0) {
      const recommendationPharmacyId = pharmacyId ?? medicine.pharmacyId
      const selectedPharmacy = await pool.query(
        `SELECT p.id FROM pharmacies p
         JOIN pharmacy_subscriptions ss
           ON ss.pharmacy_id = p.id AND ss.valid_until >= CURRENT_DATE
         WHERE p.id = $1 AND p.approval_status = 'approved'`,
        [recommendationPharmacyId],
      )
      if (!selectedPharmacy.rowCount) {
        return response.status(404).json({ error: 'Selected pharmacy was not found or is not approved.' })
      }
      const recommended = await pool.query(
        `SELECT m.id::int AS id, m.pharmacy_id::int AS "pharmacyId", p.name AS "pharmacyName",
          m.name, m.brand_name AS "brandName", m.generic_name AS "genericName", m.strength,
          m.dosage_form AS "dosageForm", m.pack_quantity AS "packQuantity", m.pack_unit AS "packUnit",
          m.pack, m.price::float8 AS price, ${availableStockExpression}::int AS stock,
          m.manufacturer, m.prescription_required AS "prescriptionRequired",
          m.description, m.image_url AS "imageUrl", c.name AS category,
          COALESCE(r.rating, 0)::float8 AS rating, COALESCE(r."reviewCount", 0)::int AS "reviewCount"
         FROM medicines m
         JOIN pharmacies p ON p.id = m.pharmacy_id AND p.approval_status = 'approved'
         JOIN pharmacy_subscriptions subscription
           ON subscription.pharmacy_id = p.id AND subscription.valid_until >= CURRENT_DATE
         JOIN categories c ON c.id = m.category_id
         LEFT JOIN (
           SELECT r.medicine_id, AVG(r.rating)::float8 AS rating, COUNT(*)::int AS "reviewCount"
           FROM product_reviews r
           WHERE EXISTS (
             SELECT 1 FROM sales_orders o
             WHERE o.id = r.order_id AND o.customer_id = r.customer_id AND o.status = 'delivered'
               AND EXISTS (
                 SELECT 1 FROM sales_order_items i
                 WHERE i.order_id = o.id AND i.medicine_id = r.medicine_id
               )
           )
           GROUP BY r.medicine_id
         ) r ON r.medicine_id = m.id
         WHERE m.is_active AND m.customer_listing_status = 'approved'
           AND m.id <> $1 AND m.category_id = $2
           AND m.pharmacy_id = $3 AND (${availableStockExpression}) > 0
         ORDER BY m.name LIMIT 6`,
        [medicineId, medicine.categoryId, recommendationPharmacyId],
      )
      recommendations = recommended.rows
    }
    response.json({
      medicine: {
        ...medicine,
        packQuantity: medicine.packQuantity === null ? null : Number(medicine.packQuantity),
        availableStock,
        available,
        availabilityReason,
        expiredBatchQuantity: Number(medicine.expiredBatchQuantity),
        warnings,
      },
      recommendations,
    })
  } catch (error) {
    next(error)
  }
})

app.get('/api/me/favorites', requireCustomer, async (request, response, next) => {
  try {
    const result = await pool.query(
      `SELECT f.medicine_id::int AS "medicineId"
       FROM customer_favorites f
       JOIN medicines m ON m.id = f.medicine_id
       JOIN pharmacy_subscriptions subscription
         ON subscription.pharmacy_id = m.pharmacy_id AND subscription.valid_until >= CURRENT_DATE
       WHERE f.customer_account_id = $1 AND m.customer_listing_status = 'approved'
       ORDER BY f.created_at DESC`,
      [request.user.id],
    )
    response.json({ medicineIds: result.rows.map((row) => row.medicineId) })
  } catch (error) {
    next(error)
  }
})

app.post('/api/me/favorites', requireCustomer, async (request, response, next) => {
  const medicineId = Number(request.body?.medicineId)
  if (!Number.isSafeInteger(medicineId) || medicineId < 1) {
    return response.status(400).json({ error: 'Choose a valid medicine to favorite.' })
  }
  try {
    const medicine = await pool.query(
      `SELECT m.id FROM medicines m
       JOIN pharmacies p ON p.id = m.pharmacy_id AND p.approval_status = 'approved'
       JOIN pharmacy_subscriptions subscription
         ON subscription.pharmacy_id = p.id AND subscription.valid_until >= CURRENT_DATE
       WHERE m.id = $1 AND m.customer_listing_status = 'approved'`,
      [medicineId],
    )
    if (!medicine.rowCount) return response.status(404).json({ error: 'Medicine was not found at an approved pharmacy.' })
    await pool.query(
      `INSERT INTO customer_favorites (customer_account_id, medicine_id)
       VALUES ($1, $2) ON CONFLICT (customer_account_id, medicine_id) DO NOTHING`,
      [request.user.id, medicineId],
    )
    response.status(201).json({ medicineId })
  } catch (error) {
    next(error)
  }
})

app.delete('/api/me/favorites/:medicineId', requireCustomer, async (request, response, next) => {
  const medicineId = Number(request.params.medicineId)
  if (!Number.isSafeInteger(medicineId) || medicineId < 1) {
    return response.status(400).json({ error: 'Invalid medicine ID.' })
  }
  try {
    await pool.query(
      `DELETE FROM customer_favorites WHERE customer_account_id = $1 AND medicine_id = $2`,
      [request.user.id, medicineId],
    )
    response.json({ medicineId, favorited: false })
  } catch (error) {
    next(error)
  }
})

async function listOwnerMedicines(request, response, next, includeInactive = false) {
  try {
    const result = await pool.query(
      `WITH pharmacy_medicines AS (
         ${medicineQuery}
         WHERE m.pharmacy_id = $1${includeInactive ? '' : ' AND m.is_active'}
       )
       SELECT medicine.*,
         COALESCE(
           (SELECT to_char(MIN(b.expiry_date), 'YYYY-MM-DD')
            FROM inventory_batches b
            WHERE b.medicine_id = medicine.id
              AND b.quantity_remaining > 0
              AND b.expiry_date IS NOT NULL),
           medicine.expiry
         ) AS "nextBatchExpiry"
       FROM pharmacy_medicines medicine
       ORDER BY medicine.available DESC, medicine.name`,
      [request.user.pharmacyId],
    )
    response.set('Cache-Control', 'no-store')
    response.json(result.rows.map((medicine) => (
      includeInactive && !medicine.available
        ? { ...medicine, availableQuantity: 0 }
        : medicine
    )))
  } catch (error) {
    next(error)
  }
}

app.get('/api/medicines', requireOwner, listOwnerMedicines)
app.get('/api/owner/medicines', requireOwner, (request, response, next) =>
  listOwnerMedicines(request, response, next, true))

app.get('/api/owner/medicines/:id/batches', requireOwner, async (request, response, next) => {
  const medicineId = medicineIdFromRoute(request.params.id)
  if (medicineId === null) return response.status(400).json({ error: 'Invalid medicine ID.' })
  try {
    const result = await pool.query(
      `SELECT b.id::int AS id, b.medicine_id::int AS "medicineId",
         b.batch_number AS "batchNumber", s.name AS "supplierName",
         b.quantity_received::int AS "quantityReceived",
         b.quantity_remaining::int AS "quantityRemaining",
         b.quantity_blocked::int AS "quantityBlocked",
         CASE WHEN b.expiry_date IS NOT NULL AND b.expiry_date < ${inventoryTodayExpression}
           THEN 0 ELSE (b.quantity_remaining - b.quantity_blocked)::int
         END AS "sellableQuantity",
         b.purchase_price::float8 AS "purchasePrice",
         to_char(b.manufacturing_date, 'YYYY-MM-DD') AS "manufacturingDate",
         to_char(b.expiry_date, 'YYYY-MM-DD') AS "expiryDate",
         b.received_at AS "receivedAt",
         (b.expiry_date IS NOT NULL AND b.expiry_date < ${inventoryTodayExpression}) AS "isExpired",
         ((b.quantity_remaining > b.quantity_blocked)
           AND (b.expiry_date IS NULL OR b.expiry_date >= ${inventoryTodayExpression})) AS "isSellable"
       FROM inventory_batches b
       JOIN medicines m ON m.id = b.medicine_id
       LEFT JOIN suppliers s
         ON s.id = b.supplier_id AND (s.pharmacy_id = m.pharmacy_id OR s.pharmacy_id IS NULL)
       WHERE b.medicine_id = $1 AND m.pharmacy_id = $2
       ORDER BY b.expiry_date ASC NULLS LAST, b.received_at ASC, b.id ASC`,
      [medicineId, request.user.pharmacyId],
    )
    if (!result.rowCount) {
      const medicine = await pool.query(
        'SELECT 1 FROM medicines WHERE id = $1 AND pharmacy_id = $2',
        [medicineId, request.user.pharmacyId],
      )
      if (!medicine.rowCount) return response.status(404).json({ error: 'Medicine was not found.' })
    }
    response.json(result.rows)
  } catch (error) {
    next(error)
  }
})

app.post('/api/owner/stock/receipts', requireOwner, async (request, response, next) => {
  const parsed = stockReceiptInput(request.body)
  if (parsed.error) return response.status(400).json({ error: parsed.error })
  const receipt = parsed.value
  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const medicine = await client.query(
      `SELECT id FROM medicines
       WHERE id = $1 AND pharmacy_id = $2 AND is_active
       FOR UPDATE`,
      [receipt.medicineId, request.user.pharmacyId],
    )
    if (!medicine.rowCount) {
      await client.query('ROLLBACK')
      return response.status(404).json({ error: 'Medicine was not found in this pharmacy.' })
    }

    const duplicate = await client.query(
      'SELECT 1 FROM inventory_batches WHERE medicine_id = $1 AND batch_number = $2',
      [receipt.medicineId, receipt.batchNumber],
    )
    if (duplicate.rowCount) {
      await client.query('ROLLBACK')
      return response.status(409).json({ error: 'This lot number has already been received for this medicine.' })
    }

    const supplier = await client.query(
      `INSERT INTO suppliers (pharmacy_id, name)
       VALUES ($1, $2)
       ON CONFLICT (pharmacy_id, name) DO UPDATE SET updated_at = now()
       RETURNING id::int AS id`,
      [request.user.pharmacyId, receipt.supplierName],
    )
    const batch = await client.query(
      `INSERT INTO inventory_batches
        (medicine_id, supplier_id, batch_number, quantity_received, quantity_remaining,
         purchase_price, purchase_cost_known, manufacturing_date, expiry_date)
       VALUES ($1, $2, $3, $4, $4, $5, true, $6, $7)
       RETURNING id::int AS id`,
      [receipt.medicineId, supplier.rows[0].id, receipt.batchNumber,
        receipt.quantityReceived, receipt.purchasePrice, receipt.manufacturingDate, receipt.expiryDate],
    )
    const stockTotal = await client.query(
      `SELECT COALESCE(SUM(quantity_remaining), 0)::bigint AS total
       FROM inventory_batches WHERE medicine_id = $1`,
      [receipt.medicineId],
    )
    const stock = Number(stockTotal.rows[0].total)
    if (!Number.isSafeInteger(stock) || stock > 2147483647) {
      await client.query('ROLLBACK')
      return response.status(409).json({ error: 'This receipt would exceed the supported inventory quantity.' })
    }
    await client.query(
      `UPDATE medicines SET stock = $2, updated_at = now()
       WHERE id = $1 AND pharmacy_id = $3 AND is_active`,
      [receipt.medicineId, stock, request.user.pharmacyId],
    )
    const movementNote = `Supplier receipt from ${receipt.supplierName}; lot ${receipt.batchNumber}; purchase price ${receipt.purchasePrice.toFixed(2)}`
    await client.query(
      `INSERT INTO stock_movements (medicine_id, inventory_batch_id, movement_type, quantity_change, note)
       VALUES ($1, $2, 'purchase', $3, $4)`,
      [receipt.medicineId, batch.rows[0].id, receipt.quantityReceived, movementNote],
    )
    await client.query(
      `INSERT INTO audit_events (actor, action, entity_type, entity_id, details)
       VALUES ($1, 'stock_received', 'inventory_batch', $2, $3::jsonb)`,
      [request.user.email, batch.rows[0].id, JSON.stringify({
        pharmacyId: request.user.pharmacyId,
        medicineId: receipt.medicineId,
        supplierId: supplier.rows[0].id,
        supplierName: receipt.supplierName,
        batchNumber: receipt.batchNumber,
        quantityReceived: receipt.quantityReceived,
        purchasePrice: receipt.purchasePrice,
        manufacturingDate: receipt.manufacturingDate,
        expiryDate: receipt.expiryDate,
      })],
    )
    await client.query('COMMIT')
    response.status(201).json({
      medicineId: receipt.medicineId,
      batchId: batch.rows[0].id,
      stock,
    })
  } catch (error) {
    if (client) await rollbackTransaction(client)
    if (error?.code === '23505' && error.constraint === 'inventory_batches_medicine_id_batch_number_key') {
      return response.status(409).json({ error: 'This lot number has already been received for this medicine.' })
    }
    next(error)
  } finally {
    client?.release()
  }
})

app.post('/api/owner/inventory-audits', requireOwner, async (request, response, next) => {
  const parsed = inventoryAuditInput(request.body)
  if (parsed.error) return response.status(400).json({ error: parsed.error })
  const audit = parsed.value
  const sessionId = randomUUID()
  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const batchIds = audit.items.map((item) => item.batchId)
    const currentBatches = await client.query(
      `SELECT b.id::int AS "batchId", b.medicine_id::int AS "medicineId",
         b.quantity_remaining::int AS "systemQuantity",
         CASE WHEN b.expiry_date IS NOT NULL AND b.expiry_date < ${inventoryTodayExpression}
           THEN 0 ELSE (b.quantity_remaining - b.quantity_blocked)::int
         END AS "systemSellableQuantity",
         (b.expiry_date IS NOT NULL AND b.expiry_date < ${inventoryTodayExpression}) AS "isExpired"
       FROM inventory_batches b
       JOIN medicines m ON m.id = b.medicine_id
       WHERE b.id = ANY($1::bigint[]) AND m.pharmacy_id = $2 AND m.is_active
       ORDER BY m.id, b.expiry_date ASC NULLS LAST, b.received_at, b.id
       FOR UPDATE OF m, b`,
      [batchIds, request.user.pharmacyId],
    )
    if (currentBatches.rowCount !== audit.items.length) {
      await client.query('ROLLBACK')
      return response.status(404).json({ error: 'One or more inventory batches were not found in this pharmacy.' })
    }

    const currentByBatchId = new Map(currentBatches.rows.map((batch) => [batch.batchId, batch]))
    const targetByBatchId = new Map()
    for (const item of audit.items) {
      const current = currentByBatchId.get(item.batchId)
      if (current.medicineId !== item.medicineId) {
        await client.query('ROLLBACK')
        return response.status(404).json({ error: 'A counted batch does not belong to the selected medicine.' })
      }
      let countedQuantity = item.countedQuantity
      let countedSellableQuantity = item.countedSellableQuantity
      if (audit.mode === 'adjustment') {
        const quantityChange = item.direction === 'decrease' ? -item.quantity : item.quantity
        const nonSellableQuantity = current.systemQuantity - current.systemSellableQuantity
        countedQuantity = current.systemQuantity + quantityChange
        countedSellableQuantity = current.systemSellableQuantity +
          (item.stockCondition === 'sellable' ? quantityChange : 0)
        if (item.stockCondition === 'non_sellable' &&
            nonSellableQuantity + quantityChange < 0) {
          await client.query('ROLLBACK')
          return response.status(400).json({ error: 'The adjustment exceeds this batch’s non-sellable quantity.' })
        }
        if (current.isExpired && item.stockCondition === 'sellable' && quantityChange > 0) {
          await client.query('ROLLBACK')
          return response.status(400).json({ error: 'Expired inventory cannot be added as sellable stock.' })
        }
      }
      if (countedQuantity < 0 || countedQuantity > 2147483647 ||
          countedSellableQuantity < 0 || countedSellableQuantity > countedQuantity) {
        await client.query('ROLLBACK')
        return response.status(400).json({ error: 'The requested adjustment would make batch quantities invalid.' })
      }
      if (current.isExpired && countedSellableQuantity > 0) {
        await client.query('ROLLBACK')
        return response.status(400).json({ error: 'Expired inventory cannot be marked sellable.' })
      }
      targetByBatchId.set(item.batchId, { countedQuantity, countedSellableQuantity })
    }

    const medicineIds = [...new Set(audit.items.map((item) => item.medicineId))]
    const savedItems = []
    for (const item of audit.items) {
      const current = currentByBatchId.get(item.batchId)
      const target = targetByBatchId.get(item.batchId)
      const quantityChange = target.countedQuantity - current.systemQuantity
      const sellableQuantityChange = target.countedSellableQuantity - current.systemSellableQuantity
      const quantityBlocked = target.countedQuantity - target.countedSellableQuantity
      await client.query(
        `UPDATE inventory_batches
         SET quantity_remaining = $2, quantity_blocked = $3
         WHERE id = $1`,
        [item.batchId, target.countedQuantity, quantityBlocked],
      )
      await client.query(
        `INSERT INTO inventory_audits
          (session_id, pharmacy_id, medicine_id, inventory_batch_id,
           system_quantity, counted_quantity, quantity_change,
           system_sellable_quantity, counted_sellable_quantity, sellable_quantity_change,
           reason, authorizer_user_id, authorizer_name)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
        [sessionId, request.user.pharmacyId, item.medicineId, item.batchId,
           current.systemQuantity, target.countedQuantity, quantityChange,
           current.systemSellableQuantity, target.countedSellableQuantity, sellableQuantityChange,
          audit.reason, request.user.id, request.user.fullName],
      )
      if (quantityChange !== 0 || sellableQuantityChange !== 0) {
        const movementQuantity = quantityChange !== 0 ? quantityChange : sellableQuantityChange
        await client.query(
           `INSERT INTO stock_movements
             (medicine_id, inventory_batch_id, actor_user_id, movement_type, quantity_change, note)
            VALUES ($1, $2, $3, 'adjustment', $4, $5)`,
           [item.medicineId, item.batchId, request.user.id, movementQuantity,
             `Inventory ${audit.mode} ${sessionId}; ${audit.reason}; physical ${current.systemQuantity} -> ${target.countedQuantity}; sellable ${current.systemSellableQuantity} -> ${target.countedSellableQuantity}`],
        )
      }
      savedItems.push({
        medicineId: item.medicineId,
        batchId: item.batchId,
        systemQuantity: current.systemQuantity,
        countedQuantity: target.countedQuantity,
        quantityChange,
        systemSellableQuantity: current.systemSellableQuantity,
        countedSellableQuantity: target.countedSellableQuantity,
        sellableQuantityChange,
      })
    }

    const totals = await client.query(
      `SELECT medicine_id::int AS "medicineId", COALESCE(SUM(quantity_remaining), 0)::bigint AS stock
       FROM inventory_batches
       WHERE medicine_id = ANY($1::bigint[])
       GROUP BY medicine_id`,
      [medicineIds],
    )
    if (totals.rows.some((row) => Number(row.stock) > 2147483647)) {
      await client.query('ROLLBACK')
      return response.status(409).json({ error: 'The inventory count exceeds the supported medicine quantity.' })
    }
    for (const total of totals.rows) {
      await client.query(
        `UPDATE medicines SET stock = $2, updated_at = now()
         WHERE id = $1 AND pharmacy_id = $3`,
        [total.medicineId, Number(total.stock), request.user.pharmacyId],
      )
    }
    await client.query('COMMIT')
    response.status(201).json({
      sessionId,
      mode: audit.mode,
      reason: audit.reason,
      authorizer: request.user.fullName,
      adjustments: savedItems,
    })
  } catch (error) {
    if (client) await rollbackTransaction(client)
    next(error)
  } finally {
    client?.release()
  }
})

app.post(
  '/api/owner/product-images',
  requireOwner,
  requireMalwareScanner,
  express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '5mb' }),
  async (request, response, next) => {
    const contentType = (request.get('content-type') || '').split(';', 1)[0].trim().toLowerCase()
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(contentType)) {
      return response.status(415).json({ error: 'Choose a JPEG, PNG, or WebP image.' })
    }
    if (!Buffer.isBuffer(request.body) || request.body.length === 0) {
      return response.status(400).json({ error: 'Choose a non-empty product image.' })
    }
    const extension = productImageExtension(contentType, request.body)
    if (!extension) {
      return response.status(400).json({ error: 'The selected file is not a valid supported image.' })
    }
    try {
      await scanUploadedBuffer(request.body)
    } catch (error) {
      return next(error)
    }
    const pharmacyId = request.user.pharmacyId
    if (!Number.isSafeInteger(pharmacyId) || pharmacyId < 1) {
      return response.status(403).json({ error: 'This owner account has no pharmacy to upload images for.' })
    }

    const fileName = `${randomUUID()}.${extension}`
    const ownerDirectory = join(productImageDirectory, String(pharmacyId))
    try {
      if (objectStorage) {
        await objectStorage.put(`product-images/${pharmacyId}/${fileName}`, request.body, {
          contentType,
          cacheControl: 'public, max-age=86400',
        })
      } else {
        await mkdir(ownerDirectory, { recursive: true })
        await writeFile(join(ownerDirectory, fileName), request.body, { flag: 'wx' })
      }
      response.status(201).json({ imageUrl: `/api/uploads/products/${pharmacyId}/${fileName}` })
    } catch (error) {
      next(error)
    }
  },
)

async function findDuplicateOwnerMedicine(client, pharmacyId, item, excludedMedicineId = null) {
  const identity = [
    pharmacyId,
    item.brandName,
    item.genericName,
    item.composition,
    item.strength,
    item.dosageForm,
    item.manufacturer,
    item.packQuantity,
    item.packUnit,
  ].map((value) => String(value ?? '').normalize('NFKC').trim().toLocaleLowerCase('en'))
  await client.query(
    'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
    [JSON.stringify(identity)],
  )
  const result = await client.query(
    `SELECT id::int AS id, name
     FROM medicines
     WHERE pharmacy_id = $1
       AND ($2::bigint IS NOT NULL AND catalogue_product_id = $2 OR
         lower(btrim(coalesce(brand_name, ''))) = lower(btrim($3)) AND
         lower(btrim(coalesce(generic_name, ''))) = lower(btrim($4)) AND
         lower(btrim(coalesce(composition, ''))) = lower(btrim($5)) AND
         lower(btrim(coalesce(strength, ''))) = lower(btrim($6)) AND
         lower(btrim(coalesce(dosage_form, ''))) = lower(btrim($7)) AND
         lower(btrim(coalesce(manufacturer, ''))) = lower(btrim($8)) AND
         pack_quantity = $9 AND lower(btrim(coalesce(pack_unit, ''))) = lower(btrim($10)))
       AND ($11::bigint IS NULL OR id <> $11)
     ORDER BY is_active DESC, id
     LIMIT 1`,
    [pharmacyId, item.catalogueProductId, item.brandName, item.genericName,
      item.composition, item.strength, item.dosageForm, item.manufacturer,
      item.packQuantity, item.packUnit, excludedMedicineId],
  )
  return result.rows[0] ?? null
}

async function createOwnerMedicine(request, response, next) {
  const parsed = medicineInput(request.body)
  if (parsed.error) return response.status(400).json({ error: parsed.error })
  if (!Number.isFinite(parsed.value.gstRate) || parsed.value.gstRate < 0 || parsed.value.gstRate > 100 ||
      Math.abs(parsed.value.gstRate * 100 - Math.round(parsed.value.gstRate * 100)) > 0.000001) {
    return response.status(400).json({ error: 'GST rate must be between 0 and 100.' })
  }

  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const item = parsed.value
    if (item.catalogueProductId) {
      const catalogueProduct = await loadApprovedCatalogueProduct(client, item.catalogueProductId)
      if (!catalogueProduct) {
        await client.query('ROLLBACK')
        return response.status(400).json({ error: 'The selected catalogue product is no longer approved or available.' })
      }
      Object.assign(item, {
        name: catalogueProduct.name,
        brandName: catalogueProduct.brandName ?? catalogueProduct.name,
        genericName: catalogueProduct.genericName,
        composition: catalogueProduct.composition,
        barcode: catalogueProduct.barcode,
        strength: catalogueProduct.strength,
        dosageForm: catalogueProduct.dosageForm,
        packQuantity: catalogueProduct.packQuantity,
        packUnit: catalogueProduct.packUnit,
        pack: `${catalogueProduct.packQuantity} ${catalogueProduct.packUnit}`,
        manufacturer: catalogueProduct.manufacturer,
        prescriptionRequired: catalogueProduct.prescriptionRequired,
        category: catalogueProduct.category,
        imageUrl: item.imageUrl || catalogueProduct.referenceImageUrl,
      })
    }
    const duplicate = await findDuplicateOwnerMedicine(client, request.user.pharmacyId, item)
    if (duplicate) {
      await client.query('ROLLBACK')
      return response.status(409).json({
        error: 'This exact medicine is already listed in your pharmacy. Select the existing listing to edit it or receive another batch.',
        code: 'DUPLICATE_MEDICINE_LISTING',
        existingMedicineId: duplicate.id,
        existingMedicineName: duplicate.name,
      })
    }
    const category = await categoryId(client, item.category)
    if (!category) {
      await client.query('ROLLBACK')
      return response.status(400).json({ error: 'Choose an active product category from the supported catalogue taxonomy.' })
    }
    const inserted = await client.query(
      `INSERT INTO medicines
        (pharmacy_id, sku, name, brand_name, generic_name, composition, barcode,
         strength, dosage_form, pack_quantity, pack_unit, category_id, pack, manufacturer,
         batch_number, expiry_date, price, mrp, stock, reorder_level, gst_rate, hsn_code,
         prescription_required, description, image_url, is_active, catalogue_product_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15,
         $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27)
       RETURNING id`,
      [request.user.pharmacyId, item.sku, item.name, item.brandName, item.genericName,
        item.composition, item.barcode, item.strength, item.dosageForm, item.packQuantity,
        item.packUnit, category, item.pack, item.manufacturer, item.batchNumber, item.expiry,
        item.price, item.mrp, item.stock, item.reorderLevel, item.gstRate, item.hsnCode,
        item.prescriptionRequired, item.description, item.imageUrl, item.isActive ?? true,
        item.catalogueProductId],
    )
    const id = inserted.rows[0].id
    if (item.stock > 0) {
      const batchId = await createInventoryBatch(
        client,
        id,
        item,
        item.stock,
        item.batchNumber,
      )
      await client.query(
        `INSERT INTO stock_movements
          (medicine_id, inventory_batch_id, actor_user_id, movement_type, quantity_change, note)
         VALUES ($1, $2, $3, 'opening', $4, 'Opening inventory')`,
        [id, batchId, request.user.id, item.stock],
      )
    }
    await client.query(
      `INSERT INTO audit_events (actor, action, entity_type, entity_id, details)
       VALUES ($1, 'medicine_created', 'medicine', $2, $3::jsonb)`,
      [request.user.email, id, JSON.stringify({ pharmacyId: request.user.pharmacyId, sku: item.sku })],
    )
    const result = await client.query(
      `${medicineQuery} WHERE m.id = $1 AND m.pharmacy_id = $2`,
      [id, request.user.pharmacyId],
    )
    await client.query('COMMIT')
    response.status(201).json(result.rows[0])
  } catch (error) {
    if (client) await client.query('ROLLBACK')
    next(error)
  } finally {
    client?.release()
  }
}

app.post('/api/medicines', requireOwner, createOwnerMedicine)
app.post('/api/owner/medicines', requireOwner, createOwnerMedicine)

async function updateOwnerMedicine(request, response, next, includeInactive = false) {
  const id = medicineIdFromRoute(request.params.id)
  if (id === null) return response.status(400).json({ error: 'Invalid medicine ID.' })

  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const existing = await client.query(
      `SELECT id, price::text AS price, is_active AS "isActive",
         catalogue_product_id::int AS "catalogueProductId",
         name, brand_name AS "brandName", generic_name AS "genericName",
         composition, barcode, strength, dosage_form AS "dosageForm",
         pack_quantity AS "packQuantity", pack_unit AS "packUnit",
         category_id::int AS "categoryId", manufacturer, prescription_required AS "prescriptionRequired",
         description, image_url AS "imageUrl"
       FROM medicines
       WHERE id = $1 AND pharmacy_id = $2${includeInactive ? '' : ' AND is_active'} FOR UPDATE`,
      [id, request.user.pharmacyId],
    )
    if (!existing.rowCount) {
      await client.query('ROLLBACK')
      return response.status(404).json({ error: 'Medicine was not found.' })
    }
    const body = request.body && typeof request.body === 'object' && !Array.isArray(request.body)
      ? request.body
      : {}
    if (['stock', 'expiry', 'batchNumber'].some((field) => Object.hasOwn(body, field))) {
      await client.query('ROLLBACK')
      return response.status(400).json({
        error: 'Stock quantities, batch numbers, and expiry dates must be managed through batch and stock controls.',
      })
    }
    const parsed = medicineInput(body, { includeInventory: false })
    if (parsed.error) {
      await client.query('ROLLBACK')
      return response.status(400).json({ error: parsed.error })
    }
    if (!Number.isFinite(parsed.value.gstRate) || parsed.value.gstRate < 0 || parsed.value.gstRate > 100 ||
        Math.abs(parsed.value.gstRate * 100 - Math.round(parsed.value.gstRate * 100)) > 0.000001) {
      await client.query('ROLLBACK')
      return response.status(400).json({ error: 'GST rate must be between 0 and 100.' })
    }
    const item = parsed.value
    if (!Object.hasOwn(body, 'catalogueProductId')) {
      item.catalogueProductId = existing.rows[0].catalogueProductId
    }
    if (item.catalogueProductId) {
      const catalogueProduct = await loadApprovedCatalogueProduct(client, item.catalogueProductId)
      if (!catalogueProduct) {
        await client.query('ROLLBACK')
        return response.status(400).json({ error: 'The selected catalogue product is no longer approved or available.' })
      }
      Object.assign(item, {
        name: catalogueProduct.name,
        brandName: catalogueProduct.brandName ?? catalogueProduct.name,
        genericName: catalogueProduct.genericName,
        composition: catalogueProduct.composition,
        barcode: catalogueProduct.barcode,
        strength: catalogueProduct.strength,
        dosageForm: catalogueProduct.dosageForm,
        packQuantity: catalogueProduct.packQuantity,
        packUnit: catalogueProduct.packUnit,
        pack: `${catalogueProduct.packQuantity} ${catalogueProduct.packUnit}`,
        manufacturer: catalogueProduct.manufacturer,
        prescriptionRequired: catalogueProduct.prescriptionRequired,
        category: catalogueProduct.category,
        imageUrl: item.imageUrl || catalogueProduct.referenceImageUrl,
      })
    }
    const duplicate = await findDuplicateOwnerMedicine(
      client,
      request.user.pharmacyId,
      item,
      id,
    )
    if (duplicate) {
      await client.query('ROLLBACK')
      return response.status(409).json({
        error: 'This exact medicine is already listed in your pharmacy.',
        code: 'DUPLICATE_MEDICINE_LISTING',
        existingMedicineId: duplicate.id,
        existingMedicineName: duplicate.name,
      })
    }
    const category = await categoryId(client, item.category)
    if (!category) {
      await client.query('ROLLBACK')
      return response.status(400).json({ error: 'Choose an active product category from the supported catalogue taxonomy.' })
    }
    const previous = existing.rows[0]
    const listingIdentityChanged =
      previous.name !== item.name ||
      previous.brandName !== item.brandName ||
      previous.genericName !== item.genericName ||
      previous.composition !== (item.composition || null) ||
      previous.barcode !== (item.barcode || null) ||
      previous.strength !== item.strength ||
      previous.dosageForm !== item.dosageForm ||
      Number(previous.packQuantity) !== item.packQuantity ||
      previous.packUnit !== item.packUnit ||
      Number(previous.categoryId) !== Number(category) ||
      previous.manufacturer !== item.manufacturer ||
      previous.prescriptionRequired !== item.prescriptionRequired ||
      previous.description !== item.description ||
      previous.imageUrl !== item.imageUrl ||
      Number(previous.catalogueProductId) !== Number(item.catalogueProductId)
    await client.query(
      `UPDATE medicines SET
        sku = $2, name = $3, brand_name = $4, generic_name = $5, composition = $6,
        barcode = $7, strength = $8, dosage_form = $9, pack_quantity = $10, pack_unit = $11,
        category_id = $12, pack = $13, manufacturer = $14, price = $15, mrp = $16,
        reorder_level = COALESCE($17, reorder_level), gst_rate = $18, hsn_code = $19,
        prescription_required = $20, description = $21, image_url = $22,
        is_active = COALESCE($23, is_active),
        catalogue_product_id = $25,
        customer_listing_status = CASE WHEN $26 THEN 'pending' ELSE customer_listing_status END,
        customer_listing_review_reason = CASE WHEN $26 THEN NULL ELSE customer_listing_review_reason END,
        customer_listing_reviewed_at = CASE WHEN $26 THEN NULL ELSE customer_listing_reviewed_at END,
        customer_listing_reviewed_by_user_account_id =
          CASE WHEN $26 THEN NULL ELSE customer_listing_reviewed_by_user_account_id END,
        customer_listing_submitted_at =
          CASE WHEN $26 THEN now() ELSE customer_listing_submitted_at END,
        updated_at = now()
        WHERE id = $1 AND pharmacy_id = $24${includeInactive ? '' : ' AND is_active'}
       RETURNING id`,
      [id, item.sku, item.name, item.brandName, item.genericName, item.composition, item.barcode,
        item.strength, item.dosageForm, item.packQuantity, item.packUnit, category, item.pack,
        item.manufacturer, item.price, item.mrp, item.reorderLevel ?? null, item.gstRate,
        item.hsnCode, item.prescriptionRequired, item.description, item.imageUrl, item.isActive,
        request.user.pharmacyId,
        item.catalogueProductId,
        listingIdentityChanged],
    )
    const priceChanged = Number(existing.rows[0].price) !== item.price
    const listingChanged = existing.rows[0].isActive !== (item.isActive ?? existing.rows[0].isActive)
    await client.query(
      `INSERT INTO audit_events (actor, actor_user_id, action, entity_type, entity_id, details)
       VALUES ($1, $2, 'medicine_updated', 'medicine', $3, $4::jsonb)`,
      [request.user.email, request.user.id, id, JSON.stringify({
        pharmacyId: request.user.pharmacyId,
        priceChanged,
        listingChanged,
        customerListingResubmitted: listingIdentityChanged,
      })],
    )
    if (priceChanged) {
      await client.query(
        `INSERT INTO audit_events (actor, actor_user_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, 'medicine_price_changed', 'medicine', $3, $4::jsonb)`,
        [request.user.email, request.user.id, id, JSON.stringify({
          pharmacyId: request.user.pharmacyId,
          oldPrice: Number(existing.rows[0].price),
          newPrice: item.price,
          fromPrice: Number(existing.rows[0].price),
          toPrice: item.price,
        })],
      )
    }
    if (listingChanged) {
      await client.query(
        `INSERT INTO audit_events (actor, actor_user_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, 'medicine_listing_state_changed', 'medicine', $3, $4::jsonb)`,
        [request.user.email, request.user.id, id, JSON.stringify({
          pharmacyId: request.user.pharmacyId,
          isActive: item.isActive,
        })],
      )
    }
    const result = await client.query(
      `${medicineQuery} WHERE m.id = $1 AND m.pharmacy_id = $2`,
      [id, request.user.pharmacyId],
    )
    await client.query('COMMIT')
    response.json(result.rows[0])
  } catch (error) {
    if (client) await client.query('ROLLBACK')
    next(error)
  } finally {
    client?.release()
  }
}

app.put('/api/medicines/:id', requireOwner, updateOwnerMedicine)
app.patch('/api/medicines/:id', requireOwner, updateOwnerMedicine)
app.patch('/api/owner/medicines/:id', requireOwner, (request, response, next) =>
  updateOwnerMedicine(request, response, next, true))

async function deactivateOwnerMedicine(request, response, next) {
  const id = medicineIdFromRoute(request.params.id)
  if (id === null) return response.status(400).json({ error: 'Invalid medicine ID.' })

  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const result = await client.query(
      `UPDATE medicines SET is_active = false, updated_at = now()
       WHERE id = $1 AND pharmacy_id = $2 AND is_active`,
      [id, request.user.pharmacyId],
    )
    if (!result.rowCount) {
      await client.query('ROLLBACK')
      return response.status(404).json({ error: 'Medicine was not found.' })
    }
    await client.query(
      `INSERT INTO audit_events (actor, action, entity_type, entity_id, details)
       VALUES ($1, 'medicine_deactivated', 'medicine', $2, $3::jsonb)`,
      [request.user.email, id, JSON.stringify({ pharmacyId: request.user.pharmacyId })],
    )
    await client.query('COMMIT')
    response.status(204).end()
  } catch (error) {
    if (client) await client.query('ROLLBACK')
    next(error)
  } finally {
    client?.release()
  }
}

app.delete('/api/medicines/:id', requireOwner, deactivateOwnerMedicine)
app.post('/api/owner/medicines/:id/deactivate', requireOwner, deactivateOwnerMedicine)

async function activateOwnerMedicine(request, response, next) {
  const id = medicineIdFromRoute(request.params.id)
  if (id === null) return response.status(400).json({ error: 'Invalid medicine ID.' })

  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const result = await client.query(
      `UPDATE medicines SET is_active = true, updated_at = now()
       WHERE id = $1 AND pharmacy_id = $2 AND NOT is_active`,
      [id, request.user.pharmacyId],
    )
    if (!result.rowCount) {
      await client.query('ROLLBACK')
      return response.status(404).json({ error: 'Medicine was not found.' })
    }
    await client.query(
      `INSERT INTO audit_events (actor, actor_user_id, action, entity_type, entity_id, details)
       VALUES ($1, $2, 'medicine_activated', 'medicine', $3, $4::jsonb)`,
      [request.user.email, request.user.id, id, JSON.stringify({ pharmacyId: request.user.pharmacyId })],
    )
    await client.query('COMMIT')
    response.status(204).end()
  } catch (error) {
    if (client) await client.query('ROLLBACK')
    next(error)
  } finally {
    client?.release()
  }
}

app.post('/api/owner/medicines/:id/activate', requireOwner, activateOwnerMedicine)

app.get('/api/me/prescriptions/capability', requireCustomer, (_request, response) => {
  const encryptionConfigured = /^[\da-f]{64}$/i.test(prescriptionStorageKey)
  response.set('Cache-Control', 'no-store')
  response.json({
    scannerEnabled: clamAvEnabled,
    encryptionConfigured,
    uploadAvailable: clamAvEnabled && encryptionConfigured,
    medicineEnquiryImageUploadAvailable: clamAvEnabled && encryptionConfigured && Boolean(objectStorage),
  })
})

app.post('/api/me/prescriptions', requireCustomer, requireMalwareScanner, prescriptionUpload.single('file'), async (request, response, next) => {
  const fileError = validatePrescriptionFile(request.file)
  if (fileError) return response.status(400).json({ error: fileError })

  let items
  try {
    items = JSON.parse(request.body?.items ?? '')
  } catch {
    return response.status(400).json({ error: 'Select the restricted medicines and quantities this prescription covers.' })
  }
  if (!Array.isArray(items) || items.length === 0 || items.length > 30 ||
      items.some((item) => !Number.isSafeInteger(item?.medicineId) || item.medicineId < 1 ||
        !Number.isSafeInteger(item?.quantity) || item.quantity < 1 || item.quantity > 50) ||
      new Set(items.map((item) => item.medicineId)).size !== items.length) {
    return response.status(400).json({ error: 'Choose between 1 and 30 restricted medicines with valid quantities.' })
  }

  try {
    prescriptionEncryptionKey()
    const medicines = await pool.query(
      `SELECT m.id::int AS id, m.pharmacy_id::int AS "pharmacyId"
       FROM medicines m
       JOIN pharmacies p ON p.id = m.pharmacy_id AND p.approval_status = 'approved'
       WHERE m.id = ANY($1::bigint[]) AND m.is_active AND m.prescription_required
         AND m.customer_listing_status = 'approved'`,
      [items.map((item) => item.medicineId)],
    )
    if (medicines.rowCount !== items.length) {
      return response.status(400).json({ error: 'Prescriptions can only be attached to active restricted medicines from approved pharmacies.' })
    }
    const pharmacyIds = new Set(medicines.rows.map((medicine) => medicine.pharmacyId))
    if (pharmacyIds.size !== 1) {
      return response.status(400).json({ error: 'A prescription upload can cover restricted medicines from one pharmacy only.' })
    }
    await scanUploadedBuffer(request.file.buffer)

    const storageProvider = objectStorage ? 's3' : 'local'
    const storageKey = storageProvider === 's3'
      ? `prescriptions/${[...pharmacyIds][0]}/${randomUUID()}.bin`
      : `${randomUUID()}.bin`
    const encryptedDocument = encryptPrescription(request.file.buffer)
    try {
      if (storageProvider === 's3') {
        await objectStorage.put(storageKey, encryptedDocument, { contentType: 'application/octet-stream' })
      } else {
        const storagePath = await ensurePrivatePrescriptionStorage(storageKey)
        await writeFile(storagePath, encryptedDocument, { flag: 'wx', mode: 0o600 })
      }
    } catch (error) {
      if (storageProvider === 's3') {
        try {
          await objectStorage.delete(storageKey)
        } catch (cleanupError) {
          console.error('Could not remove a partial prescription object:', safeErrorDetails(cleanupError))
        }
      } else {
        try {
          await unlink(await ensurePrivatePrescriptionStorage(storageKey))
        } catch (cleanupError) {
          if (cleanupError.code !== 'ENOENT') {
            console.error('Could not remove a partial prescription upload:', safeErrorDetails(cleanupError))
          }
        }
      }
      return next(error)
    }

    let client
    try {
      client = await pool.connect()
      await client.query('BEGIN')
      const inserted = await client.query(
        `INSERT INTO prescriptions
          (customer_account_id, pharmacy_id, storage_key, storage_provider, original_filename, mime_type,
           file_size, file_sha256, retention_until)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CURRENT_DATE + 30)
         RETURNING id::int AS id, status, submitted_at AS "submittedAt"`,
        [request.user.id, [...pharmacyIds][0], storageKey, storageProvider, 'prescription',
          request.file.mimetype, request.file.size, createHash('sha256').update(request.file.buffer).digest('hex')],
      )
      const prescription = inserted.rows[0]
      for (const item of items) {
        await client.query(
          `INSERT INTO prescription_medicines (prescription_id, medicine_id, requested_quantity)
           VALUES ($1, $2, $3)`,
          [prescription.id, item.medicineId, item.quantity],
        )
      }
      await client.query(
        `INSERT INTO audit_events (actor, action, entity_type, entity_id, details)
         VALUES ($1, 'prescription_uploaded', 'prescription', $2, $3)`,
        [request.user.email, prescription.id, JSON.stringify({ pharmacyId: [...pharmacyIds][0], medicineIds: items.map((item) => item.medicineId) })],
      )
      await client.query('COMMIT')
      response.set('Cache-Control', 'no-store')
      response.status(201).json({
        id: prescription.id,
        status: prescription.status,
        submittedAt: prescription.submittedAt,
        message: 'Your encrypted document was uploaded for pharmacist review.',
      })
    } catch (error) {
      if (client) await client.query('ROLLBACK')
      try {
        if (storageProvider === 's3') {
          await objectStorage.delete(storageKey)
        } else {
          await unlink(await ensurePrivatePrescriptionStorage(storageKey))
        }
      } catch (cleanupError) {
        if (cleanupError.code !== 'ENOENT') {
          console.error('Could not remove an uncommitted prescription file:', safeErrorDetails(cleanupError))
        }
      }
      next(error)
    } finally {
      client?.release()
    }
  } catch (error) {
    next(error)
  }
})

app.get('/api/me/prescriptions', requireCustomer, async (request, response, next) => {
  try {
    const result = await pool.query(
      `SELECT p.id::int AS id, p.status, p.submitted_at AS "submittedAt",
          p.prescription_date AS "prescriptionDate", p.valid_until AS "validUntil",
          p.review_reason AS "reviewReason", p.retention_until AS "retentionUntil",
          (p.storage_key IS NOT NULL AND p.document_deleted_at IS NULL) AS "documentAvailable",
          COALESCE((
            SELECT json_agg(json_build_object(
              'medicineId', pm.medicine_id::int, 'name', m.name,
              'requestedQuantity', pm.requested_quantity,
              'approvedQuantity', pm.approved_quantity,
              'remainingQuantity', GREATEST(COALESCE(pm.approved_quantity, 0) - pm.reserved_quantity, 0)
            ) ORDER BY m.name)
            FROM prescription_medicines pm
            JOIN medicines m ON m.id = pm.medicine_id
            WHERE pm.prescription_id = p.id
          ), '[]'::json) AS items
       FROM prescriptions p
       WHERE p.customer_account_id = $1
       ORDER BY p.submitted_at DESC`,
      [request.user.id],
    )
    response.set('Cache-Control', 'no-store')
    response.json(result.rows)
  } catch (error) {
    next(error)
  }
})

async function loadMedicineEnquiryList(scopeColumn, scopeId) {
  const result = await pool.query(
    `SELECT e.id::int AS id, e.status, e.created_at AS "createdAt",
        e.updated_at AS "updatedAt", p.name AS "pharmacyName",
        first_message.body AS question,
        latest.body AS "lastMessage", latest.sender_role AS "lastSenderRole",
        COALESCE(message_count.total, 0)::int AS "messageCount"
     FROM medicine_enquiries e
     JOIN pharmacies p ON p.id = e.pharmacy_id
     LEFT JOIN LATERAL (
       SELECT body
       FROM medicine_enquiry_messages
       WHERE enquiry_id = e.id AND sender_role = 'customer'
       ORDER BY id
       LIMIT 1
     ) first_message ON true
     LEFT JOIN LATERAL (
       SELECT body, sender_role
       FROM medicine_enquiry_messages
       WHERE enquiry_id = e.id
       ORDER BY id DESC
       LIMIT 1
     ) latest ON true
     LEFT JOIN LATERAL (
       SELECT count(*) AS total
       FROM medicine_enquiry_messages
       WHERE enquiry_id = e.id
     ) message_count ON true
     WHERE e.${scopeColumn} = $1
     ORDER BY e.updated_at DESC, e.id DESC`,
    [scopeId],
  )
  return result.rows
}

async function loadMedicineEnquiry(enquiryId, scopeColumn, scopeId) {
  const result = await pool.query(
    `SELECT e.id::int AS id, e.status, e.created_at AS "createdAt",
        e.updated_at AS "updatedAt", p.name AS "pharmacyName",
        p.approval_status AS "pharmacyApprovalStatus"
     FROM medicine_enquiries e
     JOIN pharmacies p ON p.id = e.pharmacy_id
     WHERE e.id = $1 AND e.${scopeColumn} = $2`,
    [enquiryId, scopeId],
  )
  if (!result.rowCount) return null
  const enquiry = result.rows[0]
  const messages = await pool.query(
    `SELECT m.id::int AS id, m.body, m.sender_role AS "senderRole",
        COALESCE(u.full_name, 'Former account') AS "senderName",
        m.created_at AS "createdAt",
        COALESCE((
          SELECT json_agg(json_build_object(
            'id', a.id::int,
            'mimeType', a.mime_type,
            'fileSize', a.file_size,
            'createdAt', a.created_at
          ) ORDER BY a.id)
          FROM medicine_enquiry_attachments a
          WHERE a.message_id = m.id
        ), '[]'::json) AS attachments
     FROM medicine_enquiry_messages m
     LEFT JOIN user_accounts u ON u.id = m.sender_user_account_id
     WHERE m.enquiry_id = $1
     ORDER BY m.created_at, m.id`,
    [enquiryId],
  )
  return { ...enquiry, messages: messages.rows }
}

app.get('/api/me/medicine-enquiries', requireCustomer, async (request, response, next) => {
  try {
    response.set('Cache-Control', 'no-store')
    response.json(await loadMedicineEnquiryList('customer_account_id', request.user.id))
  } catch (error) {
    next(error)
  }
})

app.post('/api/me/medicine-enquiries', requireCustomer, parseMedicineEnquiryUpload, requireMalwareScannerForFile, async (request, response, next) => {
  const body = request.body ?? {}
  const message = validateMedicineEnquiryMessage(body.message)
  const pharmacyId = Number(body.pharmacyId)
  const imageError = validateMedicineEnquiryImage(request.file)
  if (Object.keys(body).some((key) => !['pharmacyId', 'message'].includes(key))) {
    return response.status(400).json({ error: 'The enquiry contains unsupported fields.' })
  }
  if (!Number.isSafeInteger(pharmacyId) || pharmacyId < 1) {
    return response.status(400).json({ error: 'Choose an approved pharmacy for your enquiry.' })
  }
  if (!message) return response.status(400).json({ error: 'Enter a question of 1 to 2000 characters.' })
  if (imageError) return response.status(400).json({ error: imageError })
  if (request.file && !/^[\da-f]{64}$/i.test(prescriptionStorageKey)) {
    return response.status(503).json({ error: 'Encrypted image storage is not configured. The enquiry was not saved.' })
  }
  if (request.file && !objectStorage) {
    return response.status(503).json({ error: 'Private image storage is unavailable. The enquiry was not saved.' })
  }

  let uploadedKey
  let client
  let transactionStarted = false
  try {
    if (request.file) prescriptionEncryptionKey()
    const pharmacy = await pool.query(
      `SELECT id, name FROM pharmacies WHERE id = $1 AND approval_status = 'approved'`,
      [pharmacyId],
    )
    if (!pharmacy.rowCount) {
      return response.status(404).json({ error: 'The selected approved pharmacy was not found.' })
    }

    if (request.file) {
      await scanUploadedBuffer(request.file.buffer)
      uploadedKey = `medicine-enquiries/${pharmacyId}/${randomUUID()}.bin`
      await objectStorage.put(uploadedKey, encryptPrescription(request.file.buffer), {
        contentType: 'application/octet-stream',
        cacheControl: 'no-store',
      })
    }

    client = await pool.connect()
    await client.query('BEGIN')
    transactionStarted = true
    const enquiry = await client.query(
      `INSERT INTO medicine_enquiries (customer_account_id, pharmacy_id)
       VALUES ($1, $2)
       RETURNING id::int AS id, status, created_at AS "createdAt"`,
      [request.user.id, pharmacyId],
    )
    const firstMessage = await client.query(
      `INSERT INTO medicine_enquiry_messages (enquiry_id, sender_user_account_id, sender_role, body)
       VALUES ($1, $2, 'customer', $3)
       RETURNING id`,
      [enquiry.rows[0].id, request.user.id, message],
    )
    if (request.file) {
      await client.query(
        `INSERT INTO medicine_enquiry_attachments
           (message_id, storage_key, mime_type, file_size, file_sha256)
         VALUES ($1, $2, $3, $4, $5)`,
        [firstMessage.rows[0].id, uploadedKey, request.file.mimetype, request.file.buffer.length,
          createHash('sha256').update(request.file.buffer).digest('hex')],
      )
    }
    await client.query(
      `INSERT INTO audit_events (actor, actor_user_id, action, entity_type, entity_id, details)
       VALUES ($1, $2, 'medicine_enquiry_created', 'medicine_enquiry', $3, $4::jsonb)`,
      [request.user.email, request.user.id, enquiry.rows[0].id, JSON.stringify({ pharmacyId })],
    )
    await client.query('COMMIT')
    transactionStarted = false
    response.set('Cache-Control', 'no-store')
    response.status(201).json({
      ...enquiry.rows[0],
      pharmacyName: pharmacy.rows[0].name,
      message: request.file
        ? 'Your image and question were sent to the selected pharmacy.'
        : 'Your question was sent to the selected pharmacy.',
    })
  } catch (error) {
    if (client && transactionStarted) await rollbackTransaction(client)
    if (uploadedKey) {
      try {
        await objectStorage.delete(uploadedKey)
      } catch (cleanupError) {
        console.error('Could not remove an uncommitted medicine enquiry image:', safeErrorDetails(cleanupError))
      }
    }
    next(error)
  } finally {
    client?.release()
  }
})

app.get('/api/me/medicine-enquiries/attachments/:attachmentId/file', requireCustomer, async (request, response, next) => {
  const attachmentId = Number(request.params.attachmentId)
  if (!Number.isSafeInteger(attachmentId) || attachmentId < 1) {
    return response.status(400).json({ error: 'Invalid enquiry attachment ID.' })
  }
  try {
    const result = await pool.query(
      `SELECT a.id::int AS id, a.storage_key, a.mime_type, a.file_size, a.file_sha256
       FROM medicine_enquiry_attachments a
       JOIN medicine_enquiry_messages m ON m.id = a.message_id
       JOIN medicine_enquiries e ON e.id = m.enquiry_id
       WHERE a.id = $1 AND e.customer_account_id = $2`,
      [attachmentId, request.user.id],
    )
    await sendMedicineEnquiryImage(response, result.rows[0], next)
  } catch (error) {
    next(error)
  }
})

app.get('/api/me/medicine-enquiries/:id', requireCustomer, async (request, response, next) => {
  const enquiryId = Number(request.params.id)
  if (!Number.isSafeInteger(enquiryId) || enquiryId < 1) {
    return response.status(400).json({ error: 'Invalid medicine enquiry ID.' })
  }
  try {
    const enquiry = await loadMedicineEnquiry(enquiryId, 'customer_account_id', request.user.id)
    if (!enquiry) return response.status(404).json({ error: 'Medicine enquiry was not found.' })
    response.set('Cache-Control', 'no-store')
    response.json(enquiry)
  } catch (error) {
    next(error)
  }
})

async function replyToMedicineEnquiry(request, response, next, { scopeColumn, scopeId, senderRole, status }) {
  const enquiryId = Number(request.params.id)
  const message = validateMedicineEnquiryMessage(request.body?.message)
  const imageError = validateMedicineEnquiryImage(request.file)
  if (!Number.isSafeInteger(enquiryId) || enquiryId < 1) {
    return response.status(400).json({ error: 'Invalid medicine enquiry ID.' })
  }
  if (!message) return response.status(400).json({ error: 'Enter a reply of 1 to 2000 characters.' })
  if (imageError) return response.status(400).json({ error: imageError })
  if (request.file && !/^[\da-f]{64}$/i.test(prescriptionStorageKey)) {
    return response.status(503).json({ error: 'Encrypted image storage is not configured. The reply was not sent.' })
  }
  if (request.file && !objectStorage) {
    return response.status(503).json({ error: 'Private image storage is unavailable. The reply was not sent.' })
  }

  let client
  let uploadedKey
  let transactionStarted = false
  try {
    if (request.file) {
      const authorizedEnquiry = await pool.query(
        `SELECT 1 FROM medicine_enquiries WHERE id = $1 AND ${scopeColumn} = $2`,
        [enquiryId, scopeId],
      )
      if (!authorizedEnquiry.rowCount) {
        return response.status(404).json({ error: 'Medicine enquiry was not found.' })
      }
      await scanUploadedBuffer(request.file.buffer)
      uploadedKey = `medicine-enquiries/${enquiryId}/${randomUUID()}.bin`
      await objectStorage.put(uploadedKey, encryptPrescription(request.file.buffer), {
        contentType: 'application/octet-stream',
        cacheControl: 'no-store',
      })
    }

    client = await pool.connect()
    await client.query('BEGIN')
    transactionStarted = true
    const enquiry = await client.query(
      `SELECT id, customer_account_id AS "customerAccountId", pharmacy_id AS "pharmacyId"
       FROM medicine_enquiries
       WHERE id = $1 AND ${scopeColumn} = $2
       FOR UPDATE`,
      [enquiryId, scopeId],
    )
    if (!enquiry.rowCount) {
      await rollbackTransaction(client)
      transactionStarted = false
      if (uploadedKey) {
        try {
          await objectStorage.delete(uploadedKey)
        } catch (cleanupError) {
          console.error('Could not remove an uncommitted medicine enquiry image:', safeErrorDetails(cleanupError))
        }
      }
      return response.status(404).json({ error: 'Medicine enquiry was not found.' })
    }
    const inserted = await client.query(
      `INSERT INTO medicine_enquiry_messages (enquiry_id, sender_user_account_id, sender_role, body)
       VALUES ($1, $2, $3, $4)
       RETURNING id::int AS id, body, sender_role AS "senderRole", created_at AS "createdAt"`,
      [enquiryId, request.user.id, senderRole, message],
    )
    if (request.file) {
      await client.query(
        `INSERT INTO medicine_enquiry_attachments
           (message_id, storage_key, mime_type, file_size, file_sha256)
         VALUES ($1, $2, $3, $4, $5)`,
        [inserted.rows[0].id, uploadedKey, request.file.mimetype, request.file.buffer.length,
          createHash('sha256').update(request.file.buffer).digest('hex')],
      )
    }
    await client.query(
      `UPDATE medicine_enquiries SET status = $2, updated_at = now() WHERE id = $1`,
      [enquiryId, status],
    )
    if (senderRole !== 'customer') {
      await client.query(
        `INSERT INTO notifications
           (recipient_user_id, recipient_role, pharmacy_id, type, reference_type,
            reference_id, title, message, dedupe_key)
         VALUES ($1, 'customer', $2, 'enquiry_reply', 'medicine_enquiry',
                 $3, 'Pharmacy replied', 'Your pharmacy replied to your medicine enquiry.', $4)`,
        [enquiry.rows[0].customerAccountId, enquiry.rows[0].pharmacyId, enquiryId,
          `enquiry-reply:${inserted.rows[0].id}`],
      )
    }
    await client.query(
      `INSERT INTO audit_events (actor, actor_user_id, action, entity_type, entity_id, details)
       VALUES ($1, $2, 'medicine_enquiry_replied', 'medicine_enquiry', $3, $4::jsonb)`,
      [request.user.email, request.user.id, enquiryId, JSON.stringify({
        pharmacyId: request.user.pharmacyId ?? null,
        senderRole,
      })],
    )
    await client.query('COMMIT')
    transactionStarted = false
    response.set('Cache-Control', 'no-store')
    response.status(201).json(inserted.rows[0])
  } catch (error) {
    if (client && transactionStarted) await rollbackTransaction(client)
    if (uploadedKey) {
      try {
        await objectStorage.delete(uploadedKey)
      } catch (cleanupError) {
        console.error('Could not remove an uncommitted medicine enquiry image:', safeErrorDetails(cleanupError))
      }
    }
    next(error)
  } finally {
    client?.release()
  }
}

app.post('/api/me/medicine-enquiries/:id/messages', requireCustomer, parseMedicineEnquiryUpload, requireMalwareScannerForFile, (request, response, next) => {
  void replyToMedicineEnquiry(request, response, next, {
    scopeColumn: 'customer_account_id',
    scopeId: request.user.id,
    senderRole: 'customer',
    status: 'open',
  })
})

app.get('/api/owner/medicine-enquiries', requireOwner, async (request, response, next) => {
  if (!Number.isSafeInteger(request.user.pharmacyId) || request.user.pharmacyId < 1) {
    return response.status(403).json({ error: 'This account is not linked to a pharmacy.' })
  }
  try {
    response.set('Cache-Control', 'no-store')
    response.json(await loadMedicineEnquiryList('pharmacy_id', request.user.pharmacyId))
  } catch (error) {
    next(error)
  }
})

app.get('/api/owner/medicine-enquiries/attachments/:attachmentId/file', requireOwner, async (request, response, next) => {
  const attachmentId = Number(request.params.attachmentId)
  if (!Number.isSafeInteger(attachmentId) || attachmentId < 1) {
    return response.status(400).json({ error: 'Invalid enquiry attachment ID.' })
  }
  try {
    const result = await pool.query(
      `SELECT a.id::int AS id, a.storage_key, a.mime_type, a.file_size, a.file_sha256
       FROM medicine_enquiry_attachments a
       JOIN medicine_enquiry_messages m ON m.id = a.message_id
       JOIN medicine_enquiries e ON e.id = m.enquiry_id
       WHERE a.id = $1 AND e.pharmacy_id = $2`,
      [attachmentId, request.user.pharmacyId],
    )
    await sendMedicineEnquiryImage(response, result.rows[0], next)
  } catch (error) {
    next(error)
  }
})

app.get('/api/owner/medicine-enquiries/:id', requireOwner, async (request, response, next) => {
  const enquiryId = Number(request.params.id)
  if (!Number.isSafeInteger(enquiryId) || enquiryId < 1) {
    return response.status(400).json({ error: 'Invalid medicine enquiry ID.' })
  }
  try {
    const enquiry = await loadMedicineEnquiry(enquiryId, 'pharmacy_id', request.user.pharmacyId)
    if (!enquiry) return response.status(404).json({ error: 'Medicine enquiry was not found.' })
    response.set('Cache-Control', 'no-store')
    response.json(enquiry)
  } catch (error) {
    next(error)
  }
})

app.post('/api/owner/medicine-enquiries/:id/messages', requireOwner, (request, response, next) => {
  if (!Number.isSafeInteger(request.user.pharmacyId) || request.user.pharmacyId < 1) {
    return response.status(403).json({ error: 'This account is not linked to a pharmacy.' })
  }
  void replyToMedicineEnquiry(request, response, next, {
    scopeColumn: 'pharmacy_id',
    scopeId: request.user.pharmacyId,
    senderRole: request.user.role,
    status: 'answered',
  })
})

async function sendMedicineEnquiryImage(response, attachment, next) {
  if (!attachment) return response.status(404).json({ error: 'Medicine enquiry image was not found.' })
  if (!objectStorage) {
    return response.status(503).json({ error: 'Private image storage is unavailable.' })
  }
  try {
    const encrypted = await objectStorage.get(attachment.storage_key)
    const image = decryptPrescription(encrypted)
    const checksum = createHash('sha256').update(image).digest('hex')
    if (image.length !== attachment.file_size || checksum !== attachment.file_sha256 ||
        validateMedicineEnquiryImage({ mimetype: attachment.mime_type, buffer: image })) {
      return response.status(500).json({ error: 'The stored enquiry image failed its integrity check.' })
    }
    const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[attachment.mime_type]
    response.set({
      'Cache-Control': 'no-store, private',
      'Content-Disposition': `inline; filename="medicine-enquiry-${attachment.id}.${extension}"`,
      'Content-Type': attachment.mime_type,
      'Content-Length': String(image.length),
      'X-Content-Type-Options': 'nosniff',
    })
    response.send(image)
  } catch (error) {
    next(error)
  }
}

async function sendPrescriptionFile(response, prescription, id, next) {
  if (!prescription) return response.status(404).json({ error: 'Prescription document was not found.' })
  if (!prescription.storage_key || prescription.document_deleted_at) {
    return response.status(410).json({ error: 'The retained prescription document has been deleted.' })
  }
  try {
    const encrypted = prescription.storage_provider === 's3'
      ? objectStorage
        ? await objectStorage.get(prescription.storage_key)
        : null
      : await readFile(await ensurePrivatePrescriptionStorage(prescription.storage_key))
    if (!encrypted) throw new ApiError(503, 'Prescription storage is not available.', 'OBJECT_STORAGE_UNAVAILABLE')
    const document = decryptPrescription(encrypted)
    const checksum = createHash('sha256').update(document).digest('hex')
    if (checksum !== prescription.file_sha256) {
      return response.status(500).json({ error: 'The stored prescription document failed its integrity check.' })
    }
    const extension = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' }[prescription.mime_type]
    response.set({
      'Cache-Control': 'no-store, private',
      'Content-Disposition': `attachment; filename="prescription-${id}.${extension}"`,
      'X-Content-Type-Options': 'nosniff',
      'Content-Type': prescription.mime_type,
      'Content-Length': String(document.length),
    })
    response.send(document)
  } catch (error) {
    next(error)
  }
}

app.get('/api/me/prescriptions/:id/file', requireCustomer, async (request, response, next) => {
  const id = Number(request.params.id)
  if (!Number.isSafeInteger(id) || id < 1) return response.status(400).json({ error: 'Invalid prescription ID.' })
  try {
    const result = await pool.query(
      `SELECT storage_key, storage_provider, mime_type, file_sha256, document_deleted_at
       FROM prescriptions WHERE id = $1 AND customer_account_id = $2`,
      [id, request.user.id],
    )
    await sendPrescriptionFile(response, result.rows[0], id, next)
  } catch (error) {
    next(error)
  }
})

app.get('/api/owner/prescriptions/access', requireOwner, async (request, response, next) => {
  try {
    const restrictionReason = await pharmacistAuthorizationError(request)
    response.set('Cache-Control', 'no-store')
    response.json({
      reviewAuthorized: restrictionReason === null,
      restrictionReason,
      secureDocumentUploadsAvailable: clamAvEnabled,
      secureDocumentUploadsBlocker: clamAvEnabled
        ? null
        : 'File uploads are disabled until malware scanning is enabled.',
    })
  } catch (error) {
    next(error)
  }
})

app.get('/api/owner/prescriptions', requireOwner, requireAuthorizedPharmacist, async (request, response, next) => {
  try {
    const result = await pool.query(
      `SELECT p.id::int AS id, p.status, p.submitted_at AS "submittedAt",
          p.prescription_date AS "prescriptionDate", p.valid_until AS "validUntil",
          p.review_reason AS "reviewReason", p.retention_until AS "retentionUntil",
          (p.storage_key IS NOT NULL AND p.document_deleted_at IS NULL) AS "documentAvailable",
          c.full_name AS "customerName",
          COALESCE((
            SELECT json_agg(json_build_object(
              'medicineId', pm.medicine_id::int, 'name', m.name,
              'requestedQuantity', pm.requested_quantity,
              'approvedQuantity', pm.approved_quantity,
              'remainingQuantity', GREATEST(COALESCE(pm.approved_quantity, 0) - pm.reserved_quantity, 0),
              'medicineMatches', pm.medicine_matches
            ) ORDER BY m.name)
            FROM prescription_medicines pm
            JOIN medicines m ON m.id = pm.medicine_id
            WHERE pm.prescription_id = p.id
          ), '[]'::json) AS items
       FROM prescriptions p
       JOIN user_accounts c ON c.id = p.customer_account_id
       WHERE p.pharmacy_id = $1
         AND p.status IN ('pending', 'correction_required')
       ORDER BY CASE p.status WHEN 'pending' THEN 0 ELSE 1 END, p.submitted_at, p.id
       LIMIT 100`,
      [request.user.pharmacyId],
    )
    response.set('Cache-Control', 'no-store')
    response.json(result.rows)
  } catch (error) {
    next(error)
  }
})

app.get('/api/owner/prescriptions/:id/file', requireOwner, requireAuthorizedPharmacist, async (request, response, next) => {
  const id = Number(request.params.id)
  if (!Number.isSafeInteger(id) || id < 1) return response.status(400).json({ error: 'Invalid prescription ID.' })
  try {
    const result = await pool.query(
      `SELECT storage_key, storage_provider, mime_type, file_sha256, document_deleted_at
       FROM prescriptions WHERE id = $1 AND pharmacy_id = $2`,
      [id, request.user.pharmacyId],
    )
    await sendPrescriptionFile(response, result.rows[0], id, next)
  } catch (error) {
    next(error)
  }
})

app.post('/api/owner/prescriptions/:id/review', requireOwner, requireAuthorizedPharmacist, async (request, response, next) => {
  const id = Number(request.params.id)
  const decision = request.body?.decision
  const reason = typeof request.body?.reason === 'string' ? request.body.reason.trim() : ''
  const prescriptionDate = request.body?.prescriptionDate
  const validUntil = request.body?.validUntil
  const patientMatches = request.body?.patientMatches === true
  const prescriberValid = request.body?.prescriberValid === true
  const legalRequirementsSatisfied = request.body?.legalRequirementsSatisfied === true
  const medicineReviews = request.body?.items
  if (!Number.isSafeInteger(id) || id < 1) return response.status(400).json({ error: 'Invalid prescription ID.' })
  if (!['approved', 'rejected', 'correction_requested'].includes(decision) || reason.length < 3 || reason.length > 1000) {
    return response.status(400).json({ error: 'Choose a decision and provide a review reason between 3 and 1000 characters.' })
  }
  if (decision === 'approved' && (
    !validDate(prescriptionDate) ||
    !validDate(validUntil) ||
    validUntil < prescriptionDate ||
    !patientMatches ||
    !prescriberValid ||
    !legalRequirementsSatisfied ||
    !Array.isArray(medicineReviews)
  )) {
    return response.status(400).json({ error: 'Approval requires valid dates and confirmation of patient, prescriber, medicine, and legal requirements.' })
  }

  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const prescriptionResult = await client.query(
      `SELECT id, customer_account_id, status, storage_key, storage_provider, document_deleted_at
       FROM prescriptions
       WHERE id = $1 AND pharmacy_id = $2
       FOR UPDATE`,
      [id, request.user.pharmacyId],
    )
    if (!prescriptionResult.rowCount) {
      await client.query('ROLLBACK')
      return response.status(404).json({ error: 'Prescription was not found for this pharmacy.' })
    }
    const existing = prescriptionResult.rows[0]
    if (!['pending', 'correction_required'].includes(existing.status)) {
      await client.query('ROLLBACK')
      return response.status(409).json({ error: 'This prescription is no longer available for review.' })
    }
    if (decision === 'approved' && (!existing.storage_key || existing.document_deleted_at)) {
      await client.query('ROLLBACK')
      return response.status(409).json({ error: 'The private prescription document is no longer available, so it cannot be approved.' })
    }
    if (decision === 'approved') {
      const dateCheck = await client.query(
        `SELECT $1::date <= CURRENT_DATE AS "prescriptionDateValid",
            $2::date >= CURRENT_DATE AS "expiryDateValid"`,
        [prescriptionDate, validUntil],
      )
      if (!dateCheck.rows[0].prescriptionDateValid || !dateCheck.rows[0].expiryDateValid) {
        await client.query('ROLLBACK')
        return response.status(400).json({ error: 'The prescription date cannot be in the future and its expiry must be today or later.' })
      }
    }
    const requestedItems = await client.query(
      `SELECT medicine_id::int AS "medicineId", requested_quantity AS "requestedQuantity",
          reserved_quantity AS "reservedQuantity"
       FROM prescription_medicines
       WHERE prescription_id = $1
       ORDER BY medicine_id
       FOR UPDATE`,
      [id],
    )
    const reviewedItems = decision === 'approved' ? medicineReviews : []
    if (decision === 'approved') {
      const byId = new Map(reviewedItems.map((item) => [item?.medicineId, item]))
      if (reviewedItems.length !== requestedItems.rowCount ||
          requestedItems.rows.some((item) => {
            const review = byId.get(item.medicineId)
            return !review ||
              review.medicineMatches !== true ||
              !Number.isSafeInteger(review.approvedQuantity) ||
              review.approvedQuantity < item.requestedQuantity ||
              review.approvedQuantity > 10000 ||
              review.approvedQuantity < item.reservedQuantity
          })) {
        await client.query('ROLLBACK')
        return response.status(400).json({ error: 'Confirm every requested medicine and set an approved quantity that covers the request and existing reservations.' })
      }
    }
    const reviewJson = decision === 'approved'
      ? requestedItems.rows.map((item) => {
        const review = reviewedItems.find((entry) => entry.medicineId === item.medicineId)
        return {
          medicineId: item.medicineId,
          medicineMatches: true,
          requestedQuantity: item.requestedQuantity,
          approvedQuantity: review.approvedQuantity,
        }
      })
      : []
    await client.query(
      `INSERT INTO prescription_verifications
        (prescription_id, reviewer_user_account_id, decision, reason, prescription_date,
         valid_until, patient_matches, prescriber_valid, legal_requirements_satisfied, medicine_reviews)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [id, request.user.id, decision, reason,
        decision === 'approved' ? prescriptionDate : null,
        decision === 'approved' ? validUntil : null,
        patientMatches, prescriberValid, legalRequirementsSatisfied, JSON.stringify(reviewJson)],
    )
    if (decision === 'approved') {
      for (const item of reviewedItems) {
        await client.query(
          `UPDATE prescription_medicines
           SET medicine_matches = true, approved_quantity = $3
           WHERE prescription_id = $1 AND medicine_id = $2`,
          [id, item.medicineId, item.approvedQuantity],
        )
      }
    }
    const status = decision === 'correction_requested' ? 'correction_required' : decision
    const updated = await client.query(
      `UPDATE prescriptions
       SET status = $2,
           prescription_date = $3,
           valid_until = $4,
           review_reason = $5,
           reviewed_by_user_account_id = $6,
           reviewed_at = now(),
           retention_until = CASE WHEN $2 = 'approved' THEN $4::date + 30 ELSE CURRENT_DATE + 30 END
       WHERE id = $1
       RETURNING id::int AS id, status, prescription_date AS "prescriptionDate",
         valid_until AS "validUntil", reviewed_at AS "reviewedAt", retention_until AS "retentionUntil"`,
      [id, status, decision === 'approved' ? prescriptionDate : null,
        decision === 'approved' ? validUntil : null, reason, request.user.id],
    )
    await client.query(
      `INSERT INTO audit_events (actor, actor_user_id, action, entity_type, entity_id, details)
       VALUES ($1, $2, $3, 'prescription', $4, $5)`,
      [request.user.email, request.user.id, `prescription_${decision}`, id, JSON.stringify({
        pharmacyId: request.user.pharmacyId,
        validUntil: decision === 'approved' ? validUntil : null,
      })],
    )
    await client.query('COMMIT')
    response.set('Cache-Control', 'no-store')
    response.json(updated.rows[0])
  } catch (error) {
    if (client) await client.query('ROLLBACK')
    next(error)
  } finally {
    client?.release()
  }
})

const orderSelect = `
  SELECT o.id::int AS id, o.order_number AS "orderNumber", o.status,
    o.order_channel AS channel,
    o.pharmacy_id::int AS "pharmacyId", p.name AS "pharmacyName",
    o.total::float8 AS total, o.delivery_address AS "deliveryAddress",
    o.subtotal::float8 AS subtotal, o.discount_amount::float8 AS "discountAmount",
    o.discount_code AS "discountCode", o.tax_amount::float8 AS "taxAmount",
    o.delivery_fee::float8 AS "deliveryFee", o.payment_method AS "paymentMethod",
    o.payment_status AS "paymentStatus",
    o.fulfillment_method AS "fulfillmentMethod",
    o.delivery_latitude::float8 AS "deliveryLatitude",
    o.delivery_longitude::float8 AS "deliveryLongitude",
    c.full_name AS "customerName", COALESCE(o.delivery_contact_phone, c.phone) AS "customerPhone",
    o.created_at AS "createdAt", o.updated_at AS "updatedAt",
    COALESCE(
      o.status = 'delivered'
      AND (
        SELECT MAX(e.created_at)
        FROM order_status_events e
        WHERE e.order_id = o.id AND e.status = 'delivered'
      ) >= now() - interval '24 hours'
      AND NOT EXISTS (
        SELECT 1 FROM customer_returns r
        WHERE r.order_id = o.id AND r.request_type = 'return'
          AND r.status IN ('requested', 'approved')
      ),
      false
    ) AS "returnEligible",
    COALESCE((
      SELECT json_agg(json_build_object(
        'orderItemId', i.id::int,
        'medicineId', i.medicine_id::int, 'name', i.medicine_name, 'quantity', i.quantity,
        'packQuantity', i.pack_quantity_at_order, 'baseUnitQuantity', i.base_unit_quantity,
        'baseUnitName', i.base_unit_name,
        'prescriptionId', i.prescription_id::int,
        'prescriptionRequired', i.prescription_required_at_order,
        'unitPrice', i.unit_price::float8, 'discountAmount', i.discount_amount::float8,
        'taxAmount', i.tax_amount::float8, 'lineTotal', i.line_total::float8,
        'reviewEligible', o.status = 'delivered' AND i.medicine_id IS NOT NULL,
        'snapshot', i.medicine_snapshot
      ) ORDER BY i.id)
      FROM sales_order_items i WHERE i.order_id = o.id
    ), '[]'::json) AS items,
    COALESCE((
      SELECT json_agg(json_build_object(
        'status', e.status,
        'createdAt', e.created_at,
        'actorRole', e.actor_role,
        'actorName', e.actor_name,
        'note', e.note
      ) ORDER BY e.created_at, e.id)
      FROM order_status_events e WHERE e.order_id = o.id
    ), '[]'::json) AS events,
    COALESCE((
      SELECT json_agg(json_build_object(
        'id', r.id::int,
        'type', r.request_type,
        'status', r.status,
        'reason', r.reason,
        'decisionReason', r.decision_reason,
        'refundAmount', r.refund_amount::float8,
        'refundStatus', r.refund_status,
        'createdAt', r.created_at,
        'items', COALESCE((
          SELECT json_agg(json_build_object(
            'id', ri.id::int,
            'orderItemId', ri.order_item_id::int,
            'name', i.medicine_name,
            'requestedQuantity', ri.requested_quantity,
            'receivedQuantity', ri.received_quantity,
            'disposition', ri.disposition,
            'restockSellable', ri.restock_sellable,
            'prescriptionRequired', i.prescription_required_at_order
          ) ORDER BY ri.id)
          FROM customer_return_items ri
          JOIN sales_order_items i ON i.id = ri.order_item_id
          WHERE ri.return_id = r.id
        ), '[]'::json)
      ) ORDER BY r.created_at, r.id)
      FROM customer_returns r WHERE r.order_id = o.id
    ), '[]'::json) AS "returnRequests"
  FROM sales_orders o
  JOIN pharmacies p ON p.id = o.pharmacy_id
  LEFT JOIN customers c ON c.id = o.customer_id
`

async function allocateOrderInventory(client, { orderItemId, medicine, quantity, orderNumber, actorUserId }) {
  const stockUpdate = await client.query(
    `UPDATE medicines SET stock = stock - $2, updated_at = now()
     WHERE id = $1 AND stock >= $2 RETURNING id`,
    [medicine.id, quantity],
  )
  if (!stockUpdate.rowCount) {
    throw new ApiError(409, `Stock for ${medicine.name} changed while placing the order.`, 'INVENTORY_CHANGED')
  }

  if (!medicine.hasBatches) {
    await client.query(
      `INSERT INTO stock_movements
         (medicine_id, actor_user_id, movement_type, quantity_change, note)
       VALUES ($1, $2, 'sale', $3, $4)`,
      [medicine.id, actorUserId, -quantity, `Order ${orderNumber}`],
    )
    return
  }

  const batches = await client.query(
    `SELECT id::int AS id, (quantity_remaining - quantity_blocked)::int AS quantity,
       purchase_price::float8 AS "purchasePrice", purchase_cost_known AS "purchaseCostKnown"
     FROM inventory_batches
     WHERE medicine_id = $1 AND quantity_remaining > quantity_blocked
       AND (expiry_date IS NULL OR expiry_date >= ${inventoryTodayExpression})
     ORDER BY expiry_date ASC NULLS LAST, received_at, id
     FOR UPDATE`,
    [medicine.id],
  )
  const available = batches.rows.reduce((sum, batch) => sum + batch.quantity, 0)
  if (available < quantity) {
    throw new ApiError(409, `There is not enough unexpired batch stock for ${medicine.name}.`, 'INSUFFICIENT_UNEXPIRED_STOCK')
  }

  let remaining = quantity
  for (const batch of batches.rows) {
    if (remaining === 0) break
    const allocated = Math.min(remaining, batch.quantity)
    const deduction = await client.query(
      `UPDATE inventory_batches SET quantity_remaining = quantity_remaining - $2
       WHERE id = $1 AND quantity_remaining - quantity_blocked >= $2 RETURNING id`,
      [batch.id, allocated],
    )
    if (!deduction.rowCount) {
      throw new ApiError(409, 'Inventory changed while placing the order.', 'INVENTORY_CHANGED')
    }
    await client.query(
      `INSERT INTO order_item_batch_allocations
         (order_item_id, inventory_batch_id, quantity, unit_cost_at_sale)
       VALUES ($1, $2, $3, $4)`,
      [orderItemId, batch.id, allocated,
        batch.purchaseCostKnown ? batch.purchasePrice : null],
    )
    await client.query(
      `INSERT INTO sales_order_item_batches (order_item_id, inventory_batch_id, quantity)
       VALUES ($1, $2, $3)`,
      [orderItemId, batch.id, allocated],
    )
    await client.query(
      `INSERT INTO stock_movements
         (medicine_id, inventory_batch_id, actor_user_id, movement_type, quantity_change, note)
       VALUES ($1, $2, $3, 'sale', $4, $5)`,
      [medicine.id, batch.id, actorUserId, -allocated, `Order ${orderNumber}`],
    )
    remaining -= allocated
  }
}

const orderStatusNotificationLabel = {
  pending: 'pending',
  accepted: 'accepted',
  preparing: 'being prepared',
  ready: 'ready for dispatch',
  out_for_delivery: 'out for delivery',
  delivered: 'delivered',
  declined: 'declined',
  cancelled: 'cancelled',
}

async function createOrderNotification(client, {
  eventId,
  orderId,
  orderNumber,
  pharmacyId,
  recipientRole,
  status,
  note = null,
}) {
  const recipients = recipientRole === 'pharmacy_owner'
    ? await client.query(
      `SELECT id FROM user_accounts
       WHERE role = 'pharmacy_owner' AND pharmacy_id = $1
       ORDER BY id`,
      [pharmacyId],
    )
    : await client.query(
      `SELECT c.user_account_id AS id
       FROM sales_orders o
       JOIN customers c ON c.id = o.customer_id
       LEFT JOIN customer_settings s ON s.user_account_id = c.user_account_id
       WHERE o.id = $1 AND c.user_account_id IS NOT NULL
         AND COALESCE(s.order_notifications_enabled, true)`,
      [orderId],
    )
  const label = orderStatusNotificationLabel[status] ?? status.replaceAll('_', ' ')
  const type = recipientRole === 'pharmacy_owner' ? 'order_placed' : 'order_status'
  const title = recipientRole === 'pharmacy_owner' ? 'New customer order' : `Order ${label}`
  const message = recipientRole === 'pharmacy_owner'
    ? `Order ${orderNumber} is waiting for review.`
    : `Order ${orderNumber} is now ${label}.${note ? ` ${note}` : ''}`

  for (const recipient of recipients.rows) {
    await client.query(
      `INSERT INTO notifications
         (order_status_event_id, recipient_user_id, recipient_role, pharmacy_id,
          type, reference_type, reference_id, title, message, dedupe_key)
       VALUES ($1, $2, $3, $4, $5, 'sales_order', $6, $7, $8, $9)
       ON CONFLICT DO NOTHING`,
      [eventId, recipient.id, recipientRole, pharmacyId, type, orderId, title, message,
        `order-status-event:${eventId}:${recipient.id}`],
    )
  }
}

const roundMoney = (value) => Math.round((value + Number.EPSILON) * 100) / 100

function parseCheckoutRequest(body) {
  const checkoutBody = body ?? {}
  if (Object.hasOwn(checkoutBody, 'paymentReference')) {
    return {
      error: 'Customer online checkout does not accept payment references; payment remains pending until independently verified.',
      status: 400,
    }
  }
  const items = checkoutBody.items
  if (
    !Array.isArray(items) ||
    items.length === 0 ||
    items.length > 30 ||
    items.some((item) =>
      !Number.isSafeInteger(item?.medicineId) ||
      item.medicineId < 1 ||
      !Number.isSafeInteger(item?.quantity) ||
      item.quantity < 1 ||
      item.quantity > 50 ||
      (item.prescriptionId !== undefined &&
        (!Number.isSafeInteger(item.prescriptionId) || item.prescriptionId < 1)) ||
      (item.pharmacy_id !== undefined &&
        (!Number.isSafeInteger(item.pharmacy_id) || item.pharmacy_id < 1)),
    ) ||
    new Set(items.map((item) => item.medicineId)).size !== items.length
  ) {
    return { error: 'Choose between 1 and 30 medicines with valid quantities.', status: 400 }
  }
  const paymentMethod = typeof checkoutBody.paymentMethod === 'string' ? checkoutBody.paymentMethod.trim() : ''
  if (!['Cash on Delivery', 'UPI Payment'].includes(paymentMethod)) {
    return { error: 'Choose a supported payment method.', status: 400 }
  }
  const fulfillmentMethod = checkoutBody.fulfillmentMethod ?? 'delivery'
  if (!['delivery', 'pickup'].includes(fulfillmentMethod)) {
    return { error: 'Choose delivery or pharmacy pickup.', status: 400 }
  }
  const addressId = checkoutBody.addressId ?? null
  if (fulfillmentMethod === 'delivery' && (!Number.isSafeInteger(addressId) || addressId < 1)) {
    return { error: 'Choose a saved address for delivery.', status: 400 }
  }
  if (checkoutBody.discountCode !== undefined && checkoutBody.discountCode !== null && typeof checkoutBody.discountCode !== 'string') {
    return { error: 'Enter a valid discount code.', status: 400 }
  }
  const discountCode = typeof checkoutBody.discountCode === 'string' ? checkoutBody.discountCode.trim().toUpperCase() || null : null
  return {
    value: {
      items: items.map(({ medicineId, quantity, pharmacy_id, prescriptionId }) => ({
        medicineId, quantity, pharmacy_id, prescriptionId,
      }))
        .sort((left, right) => left.medicineId - right.medicineId),
      paymentMethod,
      fulfillmentMethod,
      addressId: fulfillmentMethod === 'delivery' ? addressId : null,
      discountCode,
    },
  }
}

async function buildCheckoutQuote(client, userId, checkout, { lockInventory = false } = {}) {
  const customerResult = await client.query(
    'SELECT id::int AS id FROM customers WHERE user_account_id = $1',
    [userId],
  )
  if (!customerResult.rowCount) return { error: 'Customer profile was not found.', status: 404 }

  let destination = null
  if (checkout.fulfillmentMethod === 'delivery') {
    const addressResult = await client.query(
      `SELECT id::int AS id,
        NULLIF(concat_ws(', ', NULLIF(address, ''), city, state, postal_code), '') AS address,
        contact_phone AS "contactPhone", latitude::float8 AS latitude, longitude::float8 AS longitude
       FROM customer_addresses
       WHERE id = $1 AND user_account_id = $2${lockInventory ? ' FOR SHARE' : ''}`,
      [checkout.addressId, userId],
    )
    destination = addressResult.rows[0]
    if (!destination || (!destination.address &&
        (destination.latitude === null || destination.longitude === null))) {
      return { error: 'Choose a saved address with manual details or GPS coordinates.', status: 400 }
    }
  }

  const medicineIds = checkout.items.map((item) => item.medicineId)
  const medicineResult = await client.query(
    `SELECT m.id::int AS id, m.pharmacy_id::int AS "pharmacyId", p.name AS "pharmacyName",
      m.name, m.sku, m.hsn_code AS "hsnCode", m.generic_name AS "genericName",
      m.manufacturer, m.price::float8 AS price, m.gst_rate::float8 AS "taxRate",
      m.pack_quantity AS "packQuantity", m.pack_unit AS "packUnit",
      m.prescription_required AS "prescriptionRequired",
      EXISTS (SELECT 1 FROM inventory_batches ib WHERE ib.medicine_id = m.id) AS "hasBatches",
      m.stock, ${availableStockExpression}::int AS "availableQuantity"
     FROM medicines m
     JOIN pharmacies p ON p.id = m.pharmacy_id AND p.approval_status = 'approved'
     JOIN pharmacy_subscriptions ss
       ON ss.pharmacy_id = p.id AND ss.valid_until >= CURRENT_DATE
     WHERE m.id = ANY($1::bigint[]) AND m.is_active
       AND m.customer_listing_status = 'approved'
     ORDER BY m.id${lockInventory ? ' FOR UPDATE OF m, ss' : ''}`,
    [medicineIds],
  )
  if (medicineResult.rowCount !== checkout.items.length) {
    return {
      error: 'A medicine in your cart is no longer listed by an approved pharmacy.',
      status: 409,
      corrections: checkout.items
        .filter((item) => !medicineResult.rows.some((medicine) => medicine.id === item.medicineId))
        .map((item) => ({ medicineId: item.medicineId, requestedQuantity: item.quantity, availableQuantity: 0 })),
    }
  }

  if (lockInventory) {
    await client.query(
      `SELECT id FROM inventory_batches
       WHERE medicine_id = ANY($1::bigint[])
       ORDER BY medicine_id, expiry_date ASC NULLS LAST, received_at, id
       FOR UPDATE`,
      [medicineIds],
    )
  }

  const medicineById = new Map(medicineResult.rows.map((medicine) => [medicine.id, medicine]))
  if (lockInventory) {
    const inventoryResult = await client.query(
      `SELECT m.id::int AS id,
        EXISTS (SELECT 1 FROM inventory_batches ib WHERE ib.medicine_id = m.id) AS "hasBatches",
        ${availableStockExpression}::int AS "availableQuantity"
       FROM medicines m WHERE m.id = ANY($1::bigint[])`,
      [medicineIds],
    )
    for (const inventory of inventoryResult.rows) {
      const medicine = medicineById.get(inventory.id)
      medicine.availableQuantity = inventory.availableQuantity
      medicine.hasBatches = inventory.hasBatches
    }
  }
  const pharmacyIds = new Set(medicineResult.rows.map((medicine) => medicine.pharmacyId))
  if (pharmacyIds.size !== 1) {
    return { error: 'Your cart contains medicines from multiple pharmacies. Use separate carts and orders.', status: 400 }
  }
  const claimedPharmacyIds = new Set(checkout.items
    .map((item) => item.pharmacy_id)
    .filter((pharmacyId) => pharmacyId !== undefined))
  if (claimedPharmacyIds.size > 1 || (claimedPharmacyIds.size === 1 && [...claimedPharmacyIds][0] !== [...pharmacyIds][0])) {
    return { error: 'A cart item no longer belongs to the selected pharmacy. Refresh your cart and request a new quote.', status: 409 }
  }

  for (const item of checkout.items) {
    const medicine = medicineById.get(item.medicineId)
    if (!medicine.prescriptionRequired) {
      if (item.prescriptionId !== undefined) {
        return { error: 'Remove the unrelated prescription from this item and request a new quote.', status: 400 }
      }
      continue
    }
    if (item.prescriptionId === undefined) {
      return { error: `${medicine.name} requires an approved prescription before checkout.`, status: 409 }
    }
    const prescriptionResult = await client.query(
      `SELECT p.id::int AS id, pm.approved_quantity AS "approvedQuantity",
          pm.reserved_quantity AS "reservedQuantity", p.valid_until AS "validUntil"
       FROM prescriptions p
       JOIN prescription_medicines pm
         ON pm.prescription_id = p.id AND pm.medicine_id = $4
       WHERE p.id = $1 AND p.customer_account_id = $2 AND p.pharmacy_id = $3
         AND p.status = 'approved' AND p.valid_until >= CURRENT_DATE
         AND p.storage_key IS NOT NULL AND p.document_deleted_at IS NULL
       ${lockInventory ? 'FOR UPDATE OF p, pm' : ''}`,
      [item.prescriptionId, userId, medicine.pharmacyId, item.medicineId],
    )
    const prescription = prescriptionResult.rows[0]
    if (!prescription) {
      return { error: `${medicine.name} needs a current, approved prescription for this pharmacy.`, status: 409 }
    }
    const remainingQuantity = Number(prescription.approvedQuantity) - Number(prescription.reservedQuantity)
    if (item.quantity > remainingQuantity) {
      return {
        error: `The approved prescription quantity for ${medicine.name} has been used or is insufficient.`,
        status: 409,
        corrections: [{
          medicineId: item.medicineId,
          name: medicine.name,
          requestedQuantity: item.quantity,
          availableQuantity: Math.max(0, remainingQuantity),
        }],
      }
    }
    medicine.prescriptionId = prescription.id
    medicine.prescriptionValidUntil = prescription.validUntil
  }

  const corrections = checkout.items.flatMap((item) => {
    const medicine = medicineById.get(item.medicineId)
    return item.quantity > medicine.availableQuantity
      ? [{
          medicineId: item.medicineId,
          name: medicine.name,
          requestedQuantity: item.quantity,
          availableQuantity: medicine.availableQuantity,
        }]
      : []
  })
  if (corrections.length) {
    return {
      error: 'Stock changed. Reduce the quantities shown and request a new quote.',
      status: 409,
      corrections,
    }
  }

  const pharmacyId = [...pharmacyIds][0]
  if (lockInventory) {
    const pharmacyLock = await client.query(
      `SELECT p.id FROM pharmacies p
       JOIN pharmacy_subscriptions ss
         ON ss.pharmacy_id = p.id AND ss.valid_until >= CURRENT_DATE
       WHERE p.id = $1 AND p.approval_status = 'approved'
       FOR SHARE OF p, ss`,
      [pharmacyId],
    )
    if (!pharmacyLock.rowCount) {
      return { error: 'This pharmacy is no longer approved to accept orders.', status: 409 }
    }
  }
  const marketplaceResult = await client.query(
    `SELECT COALESCE((setting_value->>'pickupAvailable')::boolean, true) AS "pickupAvailable",
        CASE WHEN jsonb_typeof(setting_value->'deliveryFee') = 'number'
          THEN (setting_value->>'deliveryFee')::float8 ELSE NULL END AS "deliveryFee",
        CASE WHEN jsonb_typeof(setting_value->'deliveryAvailable') = 'boolean'
          THEN (setting_value->>'deliveryAvailable')::boolean
          ELSE COALESCE(jsonb_typeof(setting_value->'deliveryFee') = 'number', false)
        END AS "deliveryAvailable"
     FROM pharmacy_settings WHERE setting_key = 'marketplace:' || $1::text${lockInventory ? ' FOR SHARE' : ''}`,
    [pharmacyId],
  )
  const marketplace = marketplaceResult.rows[0] ?? {
    pickupAvailable: true,
    deliveryFee: null,
    deliveryAvailable: false,
  }
  if (checkout.fulfillmentMethod === 'pickup' && !marketplace.pickupAvailable) {
    return { error: 'This pharmacy does not offer pickup. Choose delivery or another pharmacy.', status: 409 }
  }
  if (checkout.fulfillmentMethod === 'delivery' &&
      (!marketplace.deliveryAvailable || marketplace.deliveryFee === null)) {
    return { error: 'This pharmacy has not enabled delivery with a disclosed fee.', status: 409 }
  }

  const lines = checkout.items.map((item) => {
    const medicine = medicineById.get(item.medicineId)
    const packQuantity = medicine.packQuantity === null || !medicine.packUnit
      ? null
      : Number(medicine.packQuantity)
    return {
      medicineId: medicine.id,
      pharmacyId: medicine.pharmacyId,
      prescriptionId: medicine.prescriptionId ?? null,
      prescriptionRequired: medicine.prescriptionRequired,
      prescriptionValidUntil: medicine.prescriptionValidUntil ?? null,
      name: medicine.name,
      quantity: item.quantity,
      availableQuantity: medicine.availableQuantity,
      packQuantity,
      packUnit: packQuantity === null ? null : medicine.packUnit,
      baseUnitQuantity: packQuantity === null ? null : item.quantity * packQuantity,
      unitPrice: roundMoney(Number(medicine.price)),
      lineSubtotal: roundMoney(Number(medicine.price) * item.quantity),
      taxRate: Number(medicine.taxRate),
    }
  })
  const subtotal = roundMoney(lines.reduce((sum, line) => sum + line.lineSubtotal, 0))

  let discountAmount = 0
  let discount = null
  let eligibleMedicineIds = null
  if (checkout.discountCode) {
    const discountResult = await client.query(
      `SELECT id::int AS id, code, campaign_name AS "campaignName", description,
        discount_type AS "discountType", discount_value::float8 AS "discountValue",
        minimum_order::float8 AS "minimumOrder"
       FROM discounts
       WHERE upper(code) = $1 AND is_active
         AND (pharmacy_id IS NULL OR pharmacy_id = $2)
         AND (starts_at IS NULL OR starts_at <= now())
         AND (expires_at IS NULL OR expires_at > now())
       ORDER BY pharmacy_id NULLS LAST
       LIMIT 1${lockInventory ? ' FOR SHARE' : ''}`,
      [checkout.discountCode, pharmacyId],
    )
    const discountRow = discountResult.rows[0]
    if (!discountRow) return { error: 'That discount code is invalid, inactive, or expired.', status: 400 }
    const discountMedicinesResult = await client.query(
      'SELECT medicine_id::int AS id FROM discount_medicines WHERE discount_id = $1',
      [discountRow.id],
    )
    if (discountMedicinesResult.rowCount) {
      eligibleMedicineIds = new Set(discountMedicinesResult.rows.map((row) => row.id))
    }
    const eligibleLines = eligibleMedicineIds
      ? lines.filter((line) => eligibleMedicineIds.has(line.medicineId))
      : lines
    const eligibleSubtotalCents = eligibleLines.reduce(
      (sum, line) => sum + Math.round(line.lineSubtotal * 100),
      0,
    )
    const minimumOrderCents = Math.round(Number(discountRow.minimumOrder) * 100)
    if (!eligibleLines.length) {
      return { error: 'That discount does not apply to the medicines in this cart.', status: 400 }
    }
    if (eligibleSubtotalCents < minimumOrderCents) {
      return {
        error: `Eligible medicines must total at least ₹${Number(discountRow.minimumOrder).toLocaleString('en-IN')} for this code.`,
        status: 400,
      }
    }
    discountAmount = roundMoney(Math.min(
      eligibleSubtotalCents / 100,
      discountRow.discountType === 'percentage'
        ? (eligibleSubtotalCents / 100) * Number(discountRow.discountValue) / 100
        : Number(discountRow.discountValue),
    ))
    discount = {
      code: discountRow.code,
      campaignName: discountRow.campaignName,
      description: discountRow.description,
      type: discountRow.discountType,
      value: Number(discountRow.discountValue),
    }
  }

  let allocatedDiscountCents = 0
  const discountCents = Math.round(discountAmount * 100)
  const eligibleSubtotalCents = lines.reduce((sum, line) => (
    eligibleMedicineIds && !eligibleMedicineIds.has(line.medicineId)
      ? sum
      : sum + Math.round(line.lineSubtotal * 100)
  ), 0)
  const eligibleIndexes = lines.flatMap((line, index) => (
    !eligibleMedicineIds || eligibleMedicineIds.has(line.medicineId) ? [index] : []
  ))
  const lastEligibleIndex = eligibleIndexes.at(-1) ?? -1
  let taxAmount = 0
  let lineTotalAmount = 0
  const pricedLines = lines.map((line, index) => {
    const eligible = !eligibleMedicineIds || eligibleMedicineIds.has(line.medicineId)
    const lineSubtotalCents = Math.round(line.lineSubtotal * 100)
    const lineDiscountCents = !eligible
      ? 0
      : index === lastEligibleIndex
        ? discountCents - allocatedDiscountCents
        : Math.floor(discountCents * lineSubtotalCents / (eligibleSubtotalCents || 1))
    allocatedDiscountCents += lineDiscountCents
    const lineDiscount = lineDiscountCents / 100
    const taxableAmount = roundMoney(line.lineSubtotal - lineDiscount)
    const lineTax = roundMoney(taxableAmount * line.taxRate / 100)
    const lineTotal = roundMoney(taxableAmount + lineTax)
    taxAmount = roundMoney(taxAmount + lineTax)
    lineTotalAmount = roundMoney(lineTotalAmount + lineTotal)
    return { ...line, discountAmount: lineDiscount, taxAmount: lineTax, lineTotal }
  })
  const deliveryFee = checkout.fulfillmentMethod === 'pickup' ? 0 : Number(marketplace.deliveryFee)
  const total = roundMoney(lineTotalAmount + deliveryFee)
  const quote = {
    pharmacyId,
    pharmacyName: medicineResult.rows[0].pharmacyName,
    items: pricedLines,
    fulfillmentMethod: checkout.fulfillmentMethod,
    addressId: destination?.id ?? null,
    deliveryAddress: destination?.address ?? null,
    deliveryLatitude: destination?.latitude ?? null,
    deliveryLongitude: destination?.longitude ?? null,
    deliveryContactPhone: destination?.contactPhone ?? null,
    paymentMethod: checkout.paymentMethod,
    discount,
    discountCode: checkout.discountCode,
    subtotal,
    discountAmount,
    taxAmount,
    deliveryFee,
    total,
  }
  return { value: { quote, customerId: customerResult.rows[0].id, medicineById } }
}

function issueCheckoutQuote(userId, checkout, quote) {
  const now = Date.now()
  for (const [quoteId, entry] of checkoutQuotes) {
    if (entry.expiresAt <= now || entry.userId === userId) checkoutQuotes.delete(quoteId)
  }
  const quoteId = randomBytes(24).toString('hex')
  const expiresAt = now + 10 * 60 * 1000
  checkoutQuotes.set(quoteId, { userId, checkout, quote, expiresAt })
  return { ...quote, quoteId, expiresAt: new Date(expiresAt).toISOString() }
}

async function createOrderInvoice(client, orderId, pharmacyId) {
  const orderResult = await client.query(
    `SELECT o.order_number AS "orderNumber", o.subtotal::float8 AS subtotal,
       o.discount_amount::float8 AS "discountAmount", o.discount_code AS "discountCode",
       o.tax_amount::float8 AS "taxAmount", o.delivery_fee::float8 AS "deliveryFee",
       o.total::float8 AS total, o.payment_method AS "paymentMethod",
       o.fulfillment_method AS "fulfillmentMethod", o.delivery_address AS "deliveryAddress",
       COALESCE(o.delivery_contact_phone, c.phone) AS "customerPhone",
       c.full_name AS "customerName", ua.email AS "customerEmail",
       jsonb_build_object(
         'name', p.name, 'legalName', p.legal_name, 'phone', p.phone,
         'address', p.address, 'city', p.city, 'state', p.state,
         'postalCode', p.postal_code, 'gstin', p.gstin
       ) AS "pharmacySnapshot"
     FROM sales_orders o
     JOIN pharmacies p ON p.id = o.pharmacy_id
     LEFT JOIN customers c ON c.id = o.customer_id
     LEFT JOIN user_accounts ua ON ua.id = c.user_account_id
     WHERE o.id = $1 AND o.pharmacy_id = $2`,
    [orderId, pharmacyId],
  )
  if (!orderResult.rowCount) throw new Error(`Could not create an invoice for order ${orderId}.`)
  const order = orderResult.rows[0]
  const itemResult = await client.query(
    `SELECT id::int AS id, medicine_id::int AS "medicineId", medicine_name AS name,
       quantity, pack_quantity_at_order AS "packQuantity", base_unit_quantity AS "baseUnitQuantity",
       base_unit_name AS "packUnit", unit_price::float8 AS "unitPrice",
       discount_amount::float8 AS "discountAmount", tax_amount::float8 AS "taxAmount",
       line_total::float8 AS "lineTotal", medicine_snapshot AS snapshot
     FROM sales_order_items
     WHERE order_id = $1
     ORDER BY id`,
    [orderId],
  )
  const taxGroups = new Map()
  const items = itemResult.rows.map((item) => {
    const snapshot = item.snapshot ?? {}
    const unitPriceCents = Math.round(item.unitPrice * 100)
    const discountCents = Math.round(Number(item.discountAmount ?? 0) * 100)
    const taxableCents = Math.max(0, unitPriceCents * item.quantity - discountCents)
    const taxCents = Math.round(item.taxAmount * 100)
    const storedRate = Number(snapshot.gstRate)
    const rate = Number.isFinite(storedRate)
      ? storedRate
      : taxableCents > 0 ? roundMoney(taxCents / taxableCents * 100) : 0
    const group = taxGroups.get(rate) ?? { rate, taxableCents: 0, taxCents: 0 }
    group.taxableCents += taxableCents
    group.taxCents += taxCents
    taxGroups.set(rate, group)
    return {
      medicineId: item.medicineId,
      name: item.name,
      sku: snapshot.sku ?? null,
      hsnCode: snapshot.hsnCode ?? null,
      quantity: item.quantity,
      quantityUnit: item.packQuantity === null ? 'unit' : 'pack',
      packQuantity: item.packQuantity,
      packUnit: item.packUnit,
      baseUnitQuantity: item.baseUnitQuantity,
      unitPrice: unitPriceCents / 100,
      discountAmount: discountCents / 100,
      taxableAmount: taxableCents / 100,
      gstRate: rate,
      taxAmount: taxCents / 100,
      lineTotal: Number(item.lineTotal),
    }
  })
  const invoiceNumber = `PP-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${pharmacyId}-${orderId}`
  const customerSnapshot = {
    name: order.customerName,
    email: order.customerEmail,
    phone: order.customerPhone,
    address: order.deliveryAddress,
    fulfillmentMethod: order.fulfillmentMethod,
  }
  const created = await client.query(
    `INSERT INTO invoices
       (order_id, pharmacy_id, invoice_number, subtotal, discount_amount, discount_code,
        tax_amount, delivery_fee, total, tax_breakdown, items_snapshot,
        pharmacy_snapshot, customer_snapshot)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11::jsonb, $12::jsonb, $13::jsonb)
     RETURNING id::int AS id`,
    [orderId, pharmacyId, invoiceNumber, order.subtotal, order.discountAmount,
      order.discountCode, order.taxAmount, order.deliveryFee, order.total,
      JSON.stringify([...taxGroups.values()].map((group) => ({
        rate: group.rate,
        taxableAmount: group.taxableCents / 100,
        taxAmount: group.taxCents / 100,
      }))),
      JSON.stringify(items), JSON.stringify(order.pharmacySnapshot),
      JSON.stringify(customerSnapshot)],
  )
  return created.rows[0]
}

app.post('/api/checkout/quote', requireCustomer, async (request, response, next) => {
  const parsed = parseCheckoutRequest(request.body)
  if (parsed.error) return response.status(parsed.status).json({ error: parsed.error })
  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
    const result = await buildCheckoutQuote(client, request.user.id, parsed.value)
    if (result.error) {
      await client.query('ROLLBACK')
      return response.status(result.status).json({ error: result.error, corrections: result.corrections })
    }
    await client.query('COMMIT')
    response.json(issueCheckoutQuote(request.user.id, parsed.value, result.value.quote))
  } catch (error) {
    if (client) await client.query('ROLLBACK')
    next(error)
  } finally {
    client?.release()
  }
})

async function placeLegacyOrder(request, response, next) {
  const items = request.body?.items
  const paymentMethod = typeof request.body?.paymentMethod === 'string' ? request.body.paymentMethod.trim() : ''
  const requestedPharmacyId = request.body?.pharmacyId
  const idempotencyKey = request.get('idempotency-key')?.trim() || ''
  if (!Array.isArray(items) || items.length < 1 || items.length > 30 ||
      items.some((item) => !Number.isSafeInteger(item?.medicineId) || item.medicineId < 1 ||
        !Number.isSafeInteger(item?.quantity) || item.quantity < 1 || item.quantity > 50 ||
        (item.unitPrice !== undefined && (typeof item.unitPrice !== 'number' || priceToCents(item.unitPrice) === null))) ||
      new Set(items.map((item) => item.medicineId)).size !== items.length) {
    return response.status(400).json({ error: 'Choose between 1 and 30 medicines with valid quantities.' })
  }
  if (!['Cash on Delivery', 'UPI Payment'].includes(paymentMethod)) {
    return response.status(400).json({ error: 'Choose a supported payment method.' })
  }
  if (!/^[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(idempotencyKey)) {
    return response.status(400).json({ error: 'A valid Idempotency-Key UUID is required.' })
  }
  const normalizedItems = items.map((item) => ({
    medicineId: item.medicineId,
    quantity: item.quantity,
    expectedPriceCents: item.unitPrice === undefined ? null : priceToCents(item.unitPrice),
  })).sort((left, right) => left.medicineId - right.medicineId)
  const requestHash = createHash('sha256')
    .update(JSON.stringify({ items: normalizedItems, paymentMethod, pharmacyId: requestedPharmacyId ?? null }))
    .digest('hex')

  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const customer = await client.query(
      `SELECT c.id FROM customers c JOIN user_accounts u ON u.id = c.user_account_id
       WHERE c.user_account_id = $1 AND u.role = 'customer'`,
      [request.user.id],
    )
    if (!customer.rowCount) throw new ApiError(404, 'Customer profile was not found.')
    const customerId = customer.rows[0].id
    const claim = await client.query(
      `INSERT INTO order_idempotency_keys (customer_id, idempotency_key, request_hash)
       VALUES ($1, $2, $3) ON CONFLICT (customer_id, idempotency_key) DO NOTHING
       RETURNING customer_id`,
      [customerId, idempotencyKey, requestHash],
    )
    if (!claim.rowCount) {
      const previous = await client.query(
        `SELECT request_hash AS "requestHash", order_id::int AS "orderId"
         FROM order_idempotency_keys WHERE customer_id = $1 AND idempotency_key = $2`,
        [customerId, idempotencyKey],
      )
      if (previous.rows[0]?.requestHash !== requestHash) {
        throw new ApiError(409, 'This idempotency key was already used for a different order request.', 'IDEMPOTENCY_KEY_REUSED')
      }
      if (!previous.rows[0]?.orderId) {
        throw new ApiError(503, 'The previous order request is still being finalized. Retry with the same key.', 'ORDER_REQUEST_PENDING')
      }
      const replay = await client.query(
        `${orderSelect} WHERE o.id = $1 AND c.user_account_id = $2`,
        [previous.rows[0].orderId, request.user.id],
      )
      await client.query('COMMIT')
      return response.status(200).json({ ...replay.rows[0], idempotentReplay: true })
    }

    const address = await client.query(
      `SELECT NULLIF(concat_ws(', ', NULLIF(address, ''), city, state, postal_code), '') AS address,
         latitude, longitude
       FROM customer_addresses WHERE user_account_id = $1 AND is_default
       ORDER BY id LIMIT 1`,
      [request.user.id],
    )
    const savedAddress = address.rows[0]
    const deliveryAddress = savedAddress?.address ||
      (savedAddress?.latitude != null ? `GPS ${savedAddress.latitude}, ${savedAddress.longitude}` : '')
    if (!deliveryAddress) throw new ApiError(400, 'Add a delivery address or GPS location in your profile before ordering.')

    const medicineIds = normalizedItems.map((item) => item.medicineId)
    const medicines = await client.query(
      `SELECT m.id::int AS id, m.pharmacy_id::int AS "pharmacyId", m.name,
         m.generic_name AS "genericName", m.pack, m.sku, m.manufacturer,
         m.hsn_code AS "hsnCode", COALESCE(c.name, 'Uncategorized') AS category,
         m.price::text AS price,
         m.stock, m.prescription_required AS "prescriptionRequired",
         EXISTS (SELECT 1 FROM inventory_batches ib WHERE ib.medicine_id = m.id) AS "hasBatches"
       FROM medicines m
       JOIN pharmacies p ON p.id = m.pharmacy_id AND p.approval_status = 'approved'
       JOIN pharmacy_subscriptions ss
         ON ss.pharmacy_id = p.id AND ss.valid_until >= CURRENT_DATE
       LEFT JOIN categories c ON c.id = m.category_id
       WHERE m.id = ANY($1::bigint[]) AND m.is_active
         AND m.customer_listing_status = 'approved'
       ORDER BY m.id FOR UPDATE OF m, p, ss`,
      [medicineIds],
    )
    if (medicines.rowCount !== items.length) throw new ApiError(409, 'One or more medicines are no longer available.', 'MEDICINE_UNAVAILABLE')
    const pharmacyIds = new Set(medicines.rows.map((item) => item.pharmacyId))
    if (pharmacyIds.size !== 1) throw new ApiError(400, 'Place separate orders for medicines from different pharmacies.')
    const pharmacyId = [...pharmacyIds][0]
    if (requestedPharmacyId !== undefined && Number(requestedPharmacyId) !== pharmacyId) {
      throw new ApiError(409, 'The cart pharmacy changed. Refresh your cart and try again.', 'PHARMACY_CHANGED')
    }
    const medicineById = new Map(medicines.rows.map((item) => [item.id, item]))
    for (const item of normalizedItems) {
      const medicine = medicineById.get(item.medicineId)
      const currentPriceCents = priceToCents(medicine.price)
      if (item.expectedPriceCents !== null && item.expectedPriceCents !== currentPriceCents) {
        throw new ApiError(409, `The price for ${medicine.name} changed. Refresh your cart.`, 'PRICE_CHANGED')
      }
      if (medicine.prescriptionRequired) {
        throw new ApiError(403, `${medicine.name} requires a verified prescription.`, 'PRESCRIPTION_REQUIRED')
      }
      if (medicine.stock < item.quantity) throw new ApiError(409, `There is not enough stock for ${medicine.name}.`, 'INSUFFICIENT_STOCK')
    }

    const subtotalCents = normalizedItems.reduce((sum, item) =>
      sum + priceToCents(medicineById.get(item.medicineId).price) * item.quantity, 0)
    const taxCents = Math.round(subtotalCents * 0.05)
    const deliveryFeeCents = subtotalCents > 0 ? 4900 : 0
    const totalCents = subtotalCents + taxCents + deliveryFeeCents
    const orderNumber = `PH-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString('hex').toUpperCase()}`
    const inserted = await client.query(
      `INSERT INTO sales_orders
       (order_number, customer_id, pharmacy_id, status, payment_method, subtotal, tax_amount,
        delivery_fee, total, delivery_address, payment_status)
       VALUES ($1, $2, $3, 'pending', $4, $5, $6, $7, $8, $9, 'pending')
       RETURNING id::int AS id`,
      [orderNumber, customerId, pharmacyId, paymentMethod, subtotalCents / 100, taxCents / 100,
        deliveryFeeCents / 100, totalCents / 100, deliveryAddress],
    )
    const orderId = inserted.rows[0].id
    const deliveryCode = deriveDeliveryCode(deliveryCodeKeyRing, orderId)
    await client.query(
      `UPDATE sales_orders SET delivery_code_verifier = $2, delivery_code_key_version = $3 WHERE id = $1`,
      [orderId, createDeliveryCodeVerifier(deliveryCodeKeyRing, orderId, deliveryCode), deliveryCodeKeyRing.currentVersion],
    )
    await client.query(
      `INSERT INTO payments (order_id, amount, method, status) VALUES ($1, $2, $3, 'pending')`,
      [orderId, totalCents / 100, paymentMethod],
    )

    let allocatedTaxCents = 0
    for (const [index, item] of normalizedItems.entries()) {
      const medicine = medicineById.get(item.medicineId)
      const unitPriceCents = priceToCents(medicine.price)
      const lineSubtotalCents = unitPriceCents * item.quantity
      const lineTaxCents = index === normalizedItems.length - 1
        ? taxCents - allocatedTaxCents
        : Math.floor(taxCents * lineSubtotalCents / (subtotalCents || 1))
      allocatedTaxCents += lineTaxCents
      const snapshot = { medicineId: medicine.id, name: medicine.name, genericName: medicine.genericName,
        category: medicine.category, pack: medicine.pack, sku: medicine.sku,
        hsnCode: medicine.hsnCode, manufacturer: medicine.manufacturer,
        unitPrice: unitPriceCents / 100, gstRate: 5 }
      const orderItem = await client.query(
        `INSERT INTO sales_order_items
         (order_id, medicine_id, medicine_name, quantity, unit_price, tax_amount, line_total, medicine_snapshot)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb) RETURNING id::int AS id`,
        [orderId, item.medicineId, medicine.name, item.quantity, unitPriceCents / 100,
          lineTaxCents / 100, (lineSubtotalCents + lineTaxCents) / 100, JSON.stringify(snapshot)],
      )
      await allocateOrderInventory(client, {
        orderItemId: orderItem.rows[0].id,
        medicine,
        quantity: item.quantity,
        orderNumber,
        actorUserId: request.user.id,
      })
    }
    await createOrderInvoice(client, orderId, pharmacyId)
    const pendingEvent = await client.query(
      `INSERT INTO order_status_events
       (order_id, status, actor_user_id, actor_role, actor_name)
       VALUES ($1, 'pending', $2, 'customer', $3) RETURNING id`,
      [orderId, request.user.id, request.user.fullName],
    )
    await createOrderNotification(client, {
      eventId: pendingEvent.rows[0].id, orderId, orderNumber, pharmacyId,
      recipientRole: 'pharmacy_owner', status: 'pending',
    })
    await client.query(
      `INSERT INTO audit_events (actor, action, entity_type, entity_id, details)
       VALUES ($1, 'order_created', 'sales_order', $2, $3::jsonb)`,
      [request.user.email, orderId, JSON.stringify({ toStatus: 'pending', orderNumber })],
    )
    await client.query(
      `UPDATE order_idempotency_keys SET order_id = $3
       WHERE customer_id = $1 AND idempotency_key = $2`,
      [customerId, idempotencyKey, orderId],
    )
    const order = await client.query(`${orderSelect} WHERE o.id = $1`, [orderId])
    await client.query('COMMIT')
    return response.status(201).json(order.rows[0])
  } catch (error) {
    if (client) await rollbackTransaction(client)
    if (error instanceof ApiError) {
      return response.status(error.status).json({ error: error.message, code: error.code, ...error.details })
    }
    if (error.code === '40001' || error.code === '40P01') {
      return response.status(503).json({ error: 'Inventory is busy. Retry with the same Idempotency-Key.', code: 'ORDER_RETRY' })
    }
    next(error)
  } finally {
    client?.release()
  }
}

app.post(['/api/orders', '/api/customer/orders'], requireCustomer, async (request, response, next) => {
  const quoteId = typeof request.body?.quoteId === 'string' ? request.body.quoteId : ''
  if (!quoteId) return placeLegacyOrder(request, response, next)
  const parsed = parseCheckoutRequest(request.body)
  if (parsed.error) return response.status(parsed.status).json({ error: parsed.error })
  const items = parsed.value.items
  const paymentMethod = parsed.value.paymentMethod
  const requestedPharmacyId = undefined
  const idempotencyKey = request.get('idempotency-key')?.trim() || ''
  const savedQuote = checkoutQuotes.get(quoteId)
  if (!savedQuote || savedQuote.userId !== request.user.id || savedQuote.expiresAt <= Date.now()) {
    checkoutQuotes.delete(quoteId)
    return response.status(409).json({ error: 'Your quote expired. Request a fresh quote before placing the order.' })
  }
  if (JSON.stringify(savedQuote.checkout) !== JSON.stringify(parsed.value)) {
    return response.status(409).json({ error: 'Cart or checkout options changed. Request a fresh quote before placing the order.' })
  }
  if (
    requestedPharmacyId !== undefined &&
    (!Number.isSafeInteger(requestedPharmacyId) || requestedPharmacyId < 1)
  ) {
    return response.status(400).json({ error: 'Choose a valid pharmacy for this order.' })
  }
  if (!/^[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(idempotencyKey)) {
    return response.status(400).json({ error: 'A valid Idempotency-Key UUID is required.' })
  }
  if (items.some((item) =>
    item.unitPrice !== undefined &&
    (typeof item.unitPrice !== 'number' || priceToCents(item.unitPrice) === null),
  )) {
    return response.status(400).json({ error: 'Medicine prices must be valid non-negative amounts.' })
  }

  const normalizedItems = items
    .map((item) => ({
      medicineId: item.medicineId,
      quantity: item.quantity,
      expectedPriceCents: item.unitPrice === undefined ? null : priceToCents(item.unitPrice),
    }))
    .sort((left, right) => left.medicineId - right.medicineId)
  const requestHash = createHash('sha256')
    .update(JSON.stringify({ items: normalizedItems, paymentMethod, pharmacyId: requestedPharmacyId ?? null }))
    .digest('hex')
  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const customerClaim = await client.query(
      `SELECT c.id FROM customers c JOIN user_accounts u ON u.id = c.user_account_id
       WHERE c.user_account_id = $1 AND u.role = 'customer'`,
      [request.user.id],
    )
    if (!customerClaim.rowCount) throw new ApiError(404, 'Customer profile was not found.')
    const customerIdForKey = customerClaim.rows[0].id
    const claim = await client.query(
      `INSERT INTO order_idempotency_keys (customer_id, idempotency_key, request_hash)
       VALUES ($1, $2, $3) ON CONFLICT (customer_id, idempotency_key) DO NOTHING
       RETURNING customer_id`,
      [customerIdForKey, idempotencyKey, requestHash],
    )
    if (!claim.rowCount) {
      const previous = await client.query(
        `SELECT request_hash AS "requestHash", order_id::int AS "orderId"
         FROM order_idempotency_keys WHERE customer_id = $1 AND idempotency_key = $2`,
        [customerIdForKey, idempotencyKey],
      )
      if (previous.rows[0]?.requestHash !== requestHash) {
        throw new ApiError(409, 'This idempotency key was already used for a different order request.', 'IDEMPOTENCY_KEY_REUSED')
      }
      if (!previous.rows[0]?.orderId) {
        throw new ApiError(503, 'The previous order request is still being finalized. Retry with the same key.', 'ORDER_REQUEST_PENDING')
      }
      const replay = await client.query(
        `${orderSelect} WHERE o.id = $1 AND c.user_account_id = $2`,
        [previous.rows[0].orderId, request.user.id],
      )
      await client.query('COMMIT')
      return response.status(200).json({ ...replay.rows[0], idempotentReplay: true })
    }
    const currentResult = await buildCheckoutQuote(client, request.user.id, parsed.value, { lockInventory: true })
    if (currentResult.error) {
      await client.query('ROLLBACK')
      checkoutQuotes.delete(quoteId)
      return response.status(409).json({
        error: currentResult.error,
        corrections: currentResult.corrections,
      })
    }
    if (JSON.stringify(currentResult.value.quote) !== JSON.stringify(savedQuote.quote)) {
      await client.query('ROLLBACK')
      checkoutQuotes.delete(quoteId)
      return response.status(409).json({
        error: 'Price, stock, tax, discount, or fees changed. Review the updated quote before confirming.',
        quote: issueCheckoutQuote(request.user.id, parsed.value, currentResult.value.quote),
      })
    }

    const { quote, customerId, medicineById } = currentResult.value
    for (const line of quote.items) {
      if (!line.prescriptionId) continue
      const reservation = await client.query(
        `UPDATE prescription_medicines
         SET reserved_quantity = reserved_quantity + $3
         WHERE prescription_id = $1 AND medicine_id = $2
           AND approved_quantity - reserved_quantity >= $3
         RETURNING prescription_id`,
        [line.prescriptionId, line.medicineId, line.quantity],
      )
      if (!reservation.rowCount) {
        await client.query('ROLLBACK')
        checkoutQuotes.delete(quoteId)
        return response.status(409).json({
          error: `The approved prescription quantity for ${line.name} is no longer available. Review your prescription and request a new quote.`,
        })
      }
    }
    const orderNumber = `PH-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString('hex').toUpperCase()}`
    const inserted = await client.query(
      `INSERT INTO sales_orders
        (order_number, customer_id, pharmacy_id, status, payment_method,
         subtotal, discount_amount, discount_code, tax_amount, delivery_fee, total, delivery_address,
         fulfillment_method, delivery_latitude, delivery_longitude, delivery_contact_phone, payment_status)
       VALUES ($1, $2, $3, 'pending', $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, 'pending')
       RETURNING id::int AS id`,
      [orderNumber, customerId, quote.pharmacyId, quote.paymentMethod, quote.subtotal,
        quote.discountAmount, quote.discountCode, quote.taxAmount, quote.deliveryFee, quote.total,
        quote.deliveryAddress, quote.fulfillmentMethod, quote.deliveryLatitude, quote.deliveryLongitude,
        quote.deliveryContactPhone],
    )
    const orderId = inserted.rows[0].id
    const deliveryCode = deriveDeliveryCode(deliveryCodeKeyRing, orderId)
    await client.query(
      `UPDATE sales_orders SET delivery_code_verifier = $2, delivery_code_key_version = $3 WHERE id = $1`,
      [orderId, createDeliveryCodeVerifier(deliveryCodeKeyRing, orderId, deliveryCode), deliveryCodeKeyRing.currentVersion],
    )
    await client.query(
      `INSERT INTO payments (order_id, amount, method, status) VALUES ($1, $2, $3, 'pending')`,
      [orderId, quote.total, quote.paymentMethod],
    )
    for (const line of quote.items) {
      const medicine = medicineById.get(line.medicineId)
      const medicineSnapshot = {
        medicineId: medicine.id,
        name: line.name,
        sku: medicine.sku ?? null,
        hsnCode: medicine.hsnCode ?? null,
        genericName: medicine.genericName ?? null,
        manufacturer: medicine.manufacturer ?? null,
        packQuantity: line.packQuantity,
        packUnit: line.packUnit,
        gstRate: line.taxRate,
      }
      const orderItem = await client.query(
        `INSERT INTO sales_order_items
          (order_id, medicine_id, medicine_name, quantity, pack_quantity_at_order,
           base_unit_quantity, base_unit_name, unit_price, discount_amount, tax_amount, line_total,
           prescription_id, prescription_required_at_order, medicine_snapshot)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14::jsonb)
         RETURNING id::int AS id`,
        [orderId, line.medicineId, line.name, line.quantity, line.packQuantity,
          line.baseUnitQuantity, line.packUnit, line.unitPrice, line.discountAmount,
          line.taxAmount, line.lineTotal, line.prescriptionId, line.prescriptionRequired,
          JSON.stringify(medicineSnapshot)],
      )
      await allocateOrderInventory(client, {
        orderItemId: orderItem.rows[0].id,
        medicine,
        quantity: line.quantity,
        orderNumber,
        actorUserId: request.user.id,
      })
    }
    await createOrderInvoice(client, orderId, quote.pharmacyId)
    const pendingEvent = await client.query(
      `INSERT INTO order_status_events
        (order_id, status, actor_user_id, actor_role, actor_name)
       VALUES ($1, 'pending', $2, 'customer', $3)
       RETURNING id`,
      [orderId, request.user.id, request.user.fullName],
    )
    await createOrderNotification(client, {
      eventId: pendingEvent.rows[0].id,
      orderId,
      orderNumber,
      pharmacyId: quote.pharmacyId,
      recipientRole: 'pharmacy_owner',
      status: 'pending',
    })
    await client.query(
      `INSERT INTO audit_events (actor, action, entity_type, entity_id, details)
       VALUES ($1, 'order_created', 'sales_order', $2, $3::jsonb)`,
      [
        request.user.email,
        orderId,
        JSON.stringify({
          toStatus: 'pending',
          actorUserId: request.user.id,
          actorRole: 'customer',
          actorName: request.user.fullName,
          orderNumber,
        }),
      ],
    )
    await client.query(
      `UPDATE order_idempotency_keys
       SET order_id = $3
       WHERE customer_id = $1 AND idempotency_key = $2`,
      [customerId, idempotencyKey, orderId],
    )
    const order = await client.query(`${orderSelect} WHERE o.id = $1`, [orderId])
    await client.query('COMMIT')
    response.status(201).json(order.rows[0])
  } catch (error) {
    if (client) await rollbackTransaction(client)
    if (error instanceof ApiError) {
      return response.status(error.status).json({ error: error.message, code: error.code, ...error.details })
    }
    if (error.code === '40001' || error.code === '40P01') {
      return response.status(503).json({ error: 'Inventory is busy. Retry this order with the same Idempotency-Key.', code: 'ORDER_RETRY' })
    }
    next(error)
  } finally {
    client?.release()
  }
})

function posInvoiceRow(row) {
  return {
    invoiceNumber: row.invoiceNumber,
    currency: row.currency,
    subtotal: Number(row.subtotal),
    discountAmount: Number(row.discountAmount),
    discountCode: row.discountCode,
    taxAmount: Number(row.taxAmount),
    deliveryFee: Number(row.deliveryFee),
    total: Number(row.total),
    taxBreakdown: row.taxBreakdown,
    items: (row.itemsSnapshot ?? []).map((item) => ({
      ...item,
      discountAmount: Number(item.discountAmount ?? 0),
    })),
    pharmacy: row.pharmacySnapshot,
    issuedAt: row.issuedAt,
  }
}

async function loadPosSale(client, orderId, pharmacyId) {
  const [order, invoice] = await Promise.all([
    client.query(`${orderSelect} WHERE o.id = $1 AND o.pharmacy_id = $2`, [orderId, pharmacyId]),
    client.query(
      `SELECT invoice_number AS "invoiceNumber", currency,
         subtotal::float8 AS subtotal, discount_amount::float8 AS "discountAmount",
         discount_code AS "discountCode", tax_amount::float8 AS "taxAmount",
         delivery_fee::float8 AS "deliveryFee", total::float8 AS total,
         tax_breakdown AS "taxBreakdown",
         items_snapshot AS "itemsSnapshot", pharmacy_snapshot AS "pharmacySnapshot",
         issued_at AS "issuedAt"
       FROM invoices WHERE order_id = $1 AND pharmacy_id = $2`,
      [orderId, pharmacyId],
    ),
  ])
  if (!order.rowCount || !invoice.rowCount) {
    throw new Error(`POS sale ${orderId} or its invoice was not found for pharmacy ${pharmacyId}.`)
  }
  return { ...order.rows[0], invoice: posInvoiceRow(invoice.rows[0]) }
}

app.post('/api/owner/pos/sales', requireOwner, async (request, response, next) => {
  const items = request.body?.items
  const paymentMethod = request.body?.paymentMethod
  const customerId = request.body?.customerId
  const paymentReference = typeof request.body?.paymentReference === 'string'
    ? request.body.paymentReference.trim()
    : ''
  const idempotencyKey = request.get('idempotency-key')?.trim() || ''
  if (
    Object.keys(request.body ?? {}).some((key) => !['items', 'paymentMethod', 'paymentReference', 'customerId'].includes(key)) ||
    (request.body?.paymentReference !== undefined && typeof request.body.paymentReference !== 'string')
  ) {
    return response.status(400).json({ error: 'The POS sale includes unsupported fields.' })
  }
  if (
    !Array.isArray(items) || items.length < 1 || items.length > 30 ||
    items.some((item) => !Number.isSafeInteger(item?.medicineId) || item.medicineId < 1 ||
      !Number.isSafeInteger(item?.quantity) || item.quantity < 1 || item.quantity > 50 ||
      Object.keys(item ?? {}).some((key) => !['medicineId', 'quantity', 'prescriptionId'].includes(key)) ||
      (item.prescriptionId !== undefined && (!Number.isSafeInteger(item.prescriptionId) || item.prescriptionId < 1))) ||
    new Set(items.map((item) => item.medicineId)).size !== items.length
  ) {
    return response.status(400).json({ error: 'Choose between 1 and 30 distinct medicines with quantities from 1 to 50 packs.' })
  }
  if (!['cash', 'upi', 'other'].includes(paymentMethod)) {
    return response.status(400).json({ error: 'Choose cash, UPI, or other payment.' })
  }
  if (customerId !== undefined && (!Number.isSafeInteger(customerId) || customerId < 1)) {
    return response.status(400).json({ error: 'Choose a valid customer for this POS sale.' })
  }
  if (paymentReference.length > 120 || (paymentReference && paymentMethod === 'cash')) {
    return response.status(400).json({ error: 'Enter a payment reference up to 120 characters only for non-cash payments.' })
  }
  if (!/^[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(idempotencyKey)) {
    return response.status(400).json({ error: 'A valid Idempotency-Key UUID is required.' })
  }

  const normalizedItems = items
    .map((item) => ({
      medicineId: item.medicineId,
      quantity: item.quantity,
      prescriptionId: item.prescriptionId ?? null,
    }))
    .sort((left, right) => left.medicineId - right.medicineId)
  const pharmacyId = request.user.pharmacyId
  const requestHash = createHash('sha256')
    .update(JSON.stringify({ items: normalizedItems, paymentMethod, paymentReference, customerId: customerId ?? null }))
    .digest('hex')
  const methodLabel = paymentMethod === 'cash' ? 'Cash' : paymentMethod === 'upi' ? 'UPI' : 'Other'
  const paymentStatus = paymentMethod === 'cash' ? 'paid' : 'pending'
  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const pharmacy = await client.query(
      `SELECT id, name, legal_name AS "legalName", phone, address, city, state,
         postal_code AS "postalCode", gstin
       FROM pharmacies WHERE id = $1 AND approval_status = 'approved' FOR SHARE`,
      [pharmacyId],
    )
    if (!pharmacy.rowCount) throw new ApiError(403, 'Only an approved pharmacy can create POS sales.', 'PHARMACY_NOT_APPROVED')

    let associatedCustomerId = null
    if (customerId !== undefined) {
      const customer = await client.query(
        `SELECT c.id::int AS id
         FROM customers c
         JOIN sales_orders o
           ON o.customer_id = c.id AND o.pharmacy_id = $2 AND o.status = 'delivered'
         JOIN pharmacy_customer_preferences pref
           ON pref.customer_id = c.id AND pref.pharmacy_id = $2
         WHERE c.id = $1 AND pref.pos_association_consent
         LIMIT 1`,
        [customerId, pharmacyId],
      )
      if (!customer.rowCount) {
        throw new ApiError(404, 'The customer is not eligible for POS association with this pharmacy.', 'POS_CUSTOMER_NOT_FOUND')
      }
      associatedCustomerId = customer.rows[0].id
    }

    const claim = await client.query(
      `INSERT INTO pos_sale_idempotency_keys (pharmacy_id, idempotency_key, request_hash)
       VALUES ($1, $2, $3) ON CONFLICT (pharmacy_id, idempotency_key) DO NOTHING
       RETURNING pharmacy_id`,
      [pharmacyId, idempotencyKey, requestHash],
    )
    if (!claim.rowCount) {
      const previous = await client.query(
        `SELECT request_hash AS "requestHash", order_id::int AS "orderId"
         FROM pos_sale_idempotency_keys
         WHERE pharmacy_id = $1 AND idempotency_key = $2`,
        [pharmacyId, idempotencyKey],
      )
      if (previous.rows[0]?.requestHash !== requestHash) {
        throw new ApiError(409, 'This idempotency key was already used for a different sale.', 'IDEMPOTENCY_KEY_REUSED')
      }
      if (!previous.rows[0]?.orderId) {
        throw new ApiError(503, 'The previous sale is still being finalized. Retry with the same key.', 'POS_SALE_PENDING')
      }
      const replay = await loadPosSale(client, previous.rows[0].orderId, pharmacyId)
      await client.query('COMMIT')
      return response.status(200).json({ ...replay, idempotentReplay: true })
    }

    const medicineIds = normalizedItems.map((item) => item.medicineId)
    const medicineResult = await client.query(
      `SELECT m.id::int AS id, m.pharmacy_id::int AS "pharmacyId", m.name,
         m.sku, m.hsn_code AS "hsnCode", m.price::float8 AS price,
         m.gst_rate::float8 AS "gstRate", m.stock,
         m.pack_quantity AS "packQuantity", m.pack_unit AS "packUnit", m.pack,
         m.prescription_required AS "prescriptionRequired",
         EXISTS (SELECT 1 FROM inventory_batches ib WHERE ib.medicine_id = m.id) AS "hasBatches",
         ${availableStockExpression}::int AS "availableQuantity"
       FROM medicines m
       WHERE m.id = ANY($1::bigint[]) AND m.is_active
         AND m.customer_listing_status = 'approved'
       ORDER BY m.id FOR UPDATE OF m`,
      [medicineIds],
    )
    if (medicineResult.rowCount !== normalizedItems.length) {
      throw new ApiError(409, 'A selected medicine is no longer available.', 'MEDICINE_UNAVAILABLE')
    }
    const medicineById = new Map(medicineResult.rows.map((medicine) => [medicine.id, medicine]))
    for (const medicine of medicineResult.rows) {
      if (medicine.pharmacyId !== pharmacyId) {
        throw new ApiError(404, 'A selected medicine does not belong to this pharmacy.', 'MEDICINE_NOT_FOUND')
      }
    }

    await client.query(
      `SELECT id FROM inventory_batches
       WHERE medicine_id = ANY($1::bigint[])
       ORDER BY medicine_id, expiry_date ASC NULLS LAST, received_at, id
       FOR UPDATE`,
      [medicineIds],
    )
    const freshInventory = await client.query(
      `SELECT m.id::int AS id, ${availableStockExpression}::int AS "availableQuantity"
       FROM medicines m WHERE m.id = ANY($1::bigint[]) ORDER BY m.id`,
      [medicineIds],
    )
    for (const row of freshInventory.rows) {
      const requested = normalizedItems.find((item) => item.medicineId === row.id)
      if (requested.quantity > row.availableQuantity) {
        throw new ApiError(409, `Not enough unexpired stock for ${medicineById.get(row.id).name}.`, 'INSUFFICIENT_STOCK')
      }
    }

    const missingPrescription = normalizedItems.find((item) =>
      medicineById.get(item.medicineId).prescriptionRequired && item.prescriptionId === null)
    if (missingPrescription) {
      throw new ApiError(409, `${medicineById.get(missingPrescription.medicineId).name} requires a current, approved prescription.`, 'PRESCRIPTION_REQUIRED')
    }

    const pharmacistRequired = normalizedItems.some((item) => medicineById.get(item.medicineId).prescriptionRequired)
    if (pharmacistRequired) {
      const authorizationError = await pharmacistAuthorizationError(request, client)
      if (authorizationError) {
        throw new ApiError(403, authorizationError, 'PHARMACIST_AUTHORIZATION_REQUIRED')
      }
    }

    const prescriptionByMedicine = new Map()
    for (const item of normalizedItems) {
      const medicine = medicineById.get(item.medicineId)
      if (!medicine.prescriptionRequired) {
        if (item.prescriptionId !== null) {
          throw new ApiError(400, `Remove the unrelated prescription from ${medicine.name}.`, 'UNRELATED_PRESCRIPTION')
        }
        continue
      }
      if (item.prescriptionId === null) {
        throw new ApiError(409, `${medicine.name} requires a current, approved prescription.`, 'PRESCRIPTION_REQUIRED')
      }
      const prescription = await client.query(
        `SELECT p.id::int AS id, pm.approved_quantity AS "approvedQuantity",
           pm.reserved_quantity AS "reservedQuantity"
         FROM prescriptions p
         JOIN prescription_medicines pm
           ON pm.prescription_id = p.id AND pm.medicine_id = $4
         WHERE p.id = $1 AND p.pharmacy_id = $2
           AND p.status = 'approved' AND p.valid_until >= CURRENT_DATE
           AND p.storage_key IS NOT NULL AND p.document_deleted_at IS NULL
         FOR UPDATE OF p, pm`,
        [item.prescriptionId, pharmacyId, item.medicineId],
      )
      const approved = prescription.rows[0]
      if (!approved || item.quantity > Number(approved.approvedQuantity) - Number(approved.reservedQuantity)) {
        throw new ApiError(409, `${medicine.name} needs a current approved prescription with enough unreserved quantity.`, 'PRESCRIPTION_QUANTITY_UNAVAILABLE')
      }
      prescriptionByMedicine.set(item.medicineId, approved)
    }

    const lines = normalizedItems.map((item) => {
      const medicine = medicineById.get(item.medicineId)
      const unitPriceCents = priceToCents(medicine.price)
      const lineSubtotalCents = unitPriceCents * item.quantity
      const taxCents = Math.round(lineSubtotalCents * Number(medicine.gstRate) / 100)
      return {
        ...item,
        medicine,
        unitPriceCents,
        lineSubtotalCents,
        taxCents,
        lineTotalCents: lineSubtotalCents + taxCents,
        packQuantity: medicine.packQuantity === null ? null : Number(medicine.packQuantity),
        baseUnitQuantity: medicine.packQuantity === null ? null : item.quantity * Number(medicine.packQuantity),
        baseUnitName: medicine.packUnit,
      }
    })
    const subtotalCents = lines.reduce((sum, line) => sum + line.lineSubtotalCents, 0)
    const taxCents = lines.reduce((sum, line) => sum + line.taxCents, 0)
    const totalCents = subtotalCents + taxCents
    const orderNumber = `PH-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString('hex').toUpperCase()}`
    const created = await client.query(
      `INSERT INTO sales_orders
         (order_number, customer_id, pharmacy_id, status, order_channel, payment_method, payment_status,
          subtotal, tax_amount, total, fulfillment_method, delivery_address)
       VALUES ($1, $2, $3, 'delivered', 'POS', $4, $5, $6, $7, $8, 'pickup', 'Walk-in sale')
       RETURNING id::int AS id`,
      [orderNumber, associatedCustomerId, pharmacyId, methodLabel, paymentStatus,
        subtotalCents / 100, taxCents / 100, totalCents / 100],
    )
    const orderId = created.rows[0].id
    await client.query(
      `INSERT INTO payments (order_id, amount, method, status, reference)
       VALUES ($1, $2, $3, $4, $5)`,
      [orderId, totalCents / 100, methodLabel, paymentStatus, paymentReference || null],
    )

    const invoiceItems = []
    const taxGroups = new Map()
    for (const line of lines) {
      const { medicine } = line
      if (medicine.prescriptionRequired) {
        const reservation = await client.query(
          `UPDATE prescription_medicines
           SET reserved_quantity = reserved_quantity + $3
           WHERE prescription_id = $1 AND medicine_id = $2
             AND approved_quantity - reserved_quantity >= $3
           RETURNING prescription_id`,
          [line.prescriptionId, line.medicineId, line.quantity],
        )
        if (!reservation.rowCount) {
          throw new ApiError(409, `The approved prescription quantity for ${medicine.name} is no longer available.`, 'PRESCRIPTION_QUANTITY_UNAVAILABLE')
        }
      }
      const itemSnapshot = {
        medicineId: medicine.id,
        name: medicine.name,
        sku: medicine.sku,
        hsnCode: medicine.hsnCode,
        pack: medicine.pack,
        unitPrice: line.unitPriceCents / 100,
        gstRate: Number(medicine.gstRate),
      }
      const insertedItem = await client.query(
        `INSERT INTO sales_order_items
           (order_id, medicine_id, medicine_name, quantity, pack_quantity_at_order,
            base_unit_quantity, base_unit_name, unit_price, tax_amount, line_total,
            prescription_id, prescription_required_at_order, medicine_snapshot)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb)
         RETURNING id::int AS id`,
        [orderId, line.medicineId, medicine.name, line.quantity, line.packQuantity,
          line.baseUnitQuantity, line.baseUnitName, line.unitPriceCents / 100,
          line.taxCents / 100, line.lineTotalCents / 100, line.prescriptionId,
          medicine.prescriptionRequired, JSON.stringify(itemSnapshot)],
      )
      await allocateOrderInventory(client, {
        orderItemId: insertedItem.rows[0].id,
        medicine,
        quantity: line.quantity,
        orderNumber,
        actorUserId: request.user.id,
      })
      const invoiceLine = {
        medicineId: medicine.id,
        name: medicine.name,
        sku: medicine.sku,
        hsnCode: medicine.hsnCode,
        quantity: line.quantity,
        quantityUnit: line.packQuantity === null ? 'unit' : 'pack',
        packQuantity: line.packQuantity,
        packUnit: line.baseUnitName,
        baseUnitQuantity: line.baseUnitQuantity,
        unitPrice: line.unitPriceCents / 100,
        discountAmount: 0,
        taxableAmount: line.lineSubtotalCents / 100,
        gstRate: Number(medicine.gstRate),
        taxAmount: line.taxCents / 100,
        lineTotal: line.lineTotalCents / 100,
      }
      invoiceItems.push(invoiceLine)
      const rateKey = String(Number(medicine.gstRate))
      const group = taxGroups.get(rateKey) ?? { rate: Number(medicine.gstRate), taxableAmountCents: 0, taxAmountCents: 0 }
      group.taxableAmountCents += line.lineSubtotalCents
      group.taxAmountCents += line.taxCents
      taxGroups.set(rateKey, group)
    }

    const invoiceNumber = `PP-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${pharmacyId}-${orderId}`
    await client.query(
      `INSERT INTO invoices
         (order_id, pharmacy_id, invoice_number, subtotal, tax_amount, total,
          tax_breakdown, items_snapshot, pharmacy_snapshot)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9::jsonb)`,
      [orderId, pharmacyId, invoiceNumber, subtotalCents / 100, taxCents / 100,
        totalCents / 100,
        JSON.stringify([...taxGroups.values()].map((group) => ({
          rate: group.rate,
          taxableAmount: group.taxableAmountCents / 100,
          taxAmount: group.taxAmountCents / 100,
        }))),
        JSON.stringify(invoiceItems),
        JSON.stringify(pharmacy.rows[0])],
    )
    await client.query(
      `INSERT INTO order_status_events (order_id, status, actor_user_id, actor_role, actor_name, note)
       VALUES ($1, 'delivered', $2, $3, $4, 'Walk-in POS sale')`,
      [orderId, request.user.id, request.user.role, request.user.fullName],
    )
    await client.query(
      `INSERT INTO audit_events (actor, actor_user_id, action, entity_type, entity_id, details)
       VALUES ($1, $2, 'pos_sale_created', 'sales_order', $3, $4::jsonb)`,
      [request.user.email, request.user.id, orderId, JSON.stringify({ orderNumber, paymentMethod: methodLabel, paymentStatus })],
    )
    await client.query(
      `UPDATE pos_sale_idempotency_keys SET order_id = $3
       WHERE pharmacy_id = $1 AND idempotency_key = $2`,
      [pharmacyId, idempotencyKey, orderId],
    )
    const sale = await loadPosSale(client, orderId, pharmacyId)
    await client.query('COMMIT')
    response.status(201).json(sale)
  } catch (error) {
    if (client) await rollbackTransaction(client)
    if (error instanceof ApiError) {
      return response.status(error.status).json({ error: error.message, code: error.code, ...error.details })
    }
    if (error.code === '40001' || error.code === '40P01') {
      return response.status(503).json({ error: 'Inventory is busy. Retry this sale with the same Idempotency-Key.', code: 'POS_SALE_RETRY' })
    }
    next(error)
  } finally {
    client?.release()
  }
})

app.get('/api/owner/pos/sales', requireOwner, async (request, response, next) => {
  try {
    const result = await pool.query(
      `SELECT o.id::int AS id, o.order_number AS "orderNumber", o.total::float8 AS total,
         o.payment_method AS "paymentMethod", o.payment_status AS "paymentStatus",
         o.created_at AS "createdAt", i.invoice_number AS "invoiceNumber"
       FROM sales_orders o
       LEFT JOIN invoices i ON i.order_id = o.id
       WHERE o.pharmacy_id = $1 AND o.order_channel = 'POS'
       ORDER BY o.created_at DESC, o.id DESC
       LIMIT 100`,
      [request.user.pharmacyId],
    )
    response.set('Cache-Control', 'no-store')
    response.json(result.rows)
  } catch (error) {
    next(error)
  }
})

function validFollowupTimeZone(value) {
  if (typeof value !== 'string' || value.length > 64) return false
  try {
    new Intl.DateTimeFormat('en', { timeZone: value })
    return true
  } catch {
    return false
  }
}

function validZonedTimestamp(value) {
  return typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/i.test(value) &&
    Number.isFinite(Date.parse(value))
}

const followupReasons = new Set(['order_support', 'refill_request', 'general_follow_up', 'other'])
const followupContactMethods = new Set(['phone', 'email'])

app.get('/api/me/pharmacy-communications', requireCustomer, async (request, response, next) => {
  try {
    const result = await pool.query(
      `SELECT p.id::int AS "pharmacyId", p.name AS "pharmacyName",
         COALESCE(pref.communication_consent, false) AS "communicationConsent",
         pref.communication_method AS "contactMethod",
         COALESCE(pref.pos_association_consent, false) AS "posAssociationConsent",
         NULLIF(BTRIM(u.phone), '') IS NOT NULL AS "phoneAvailable",
         NULLIF(BTRIM(u.email), '') IS NOT NULL AS "emailAvailable",
         pref.updated_at AS "updatedAt"
       FROM customers c
       JOIN user_accounts u ON u.id = c.user_account_id AND u.role = 'customer'
       JOIN sales_orders o ON o.customer_id = c.id AND o.status = 'delivered'
       JOIN pharmacies p ON p.id = o.pharmacy_id
       LEFT JOIN pharmacy_customer_preferences pref
         ON pref.pharmacy_id = p.id AND pref.customer_id = c.id
       WHERE c.user_account_id = $1
       GROUP BY p.id, p.name, pref.communication_consent, pref.communication_method,
         pref.pos_association_consent, pref.updated_at, u.phone, u.email
       ORDER BY p.name, p.id`,
      [request.user.id],
    )
    response.set('Cache-Control', 'no-store')
    response.json({ pharmacies: result.rows })
  } catch (error) {
    next(error)
  }
})

app.put('/api/me/pharmacy-communications/:pharmacyId', requireCustomer, async (request, response, next) => {
  const pharmacyId = Number(request.params.pharmacyId)
  const body = request.body ?? {}
  const allowedFields = ['communicationConsent', 'contactMethod', 'posAssociationConsent']
  if (!Number.isSafeInteger(pharmacyId) || pharmacyId < 1 ||
      Object.keys(body).some((key) => !allowedFields.includes(key)) ||
      typeof body.communicationConsent !== 'boolean' ||
      typeof body.posAssociationConsent !== 'boolean' ||
      (body.communicationConsent
        ? !followupContactMethods.has(body.contactMethod)
        : body.contactMethod !== null)) {
    return response.status(400).json({ error: 'Choose explicit pharmacy communication and POS association preferences.' })
  }
  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const eligible = await client.query(
      `SELECT c.id::int AS id, u.phone, u.email
       FROM customers c
       JOIN user_accounts u ON u.id = c.user_account_id AND u.role = 'customer'
       JOIN sales_orders o ON o.customer_id = c.id AND o.pharmacy_id = $2
         AND o.status = 'delivered'
       WHERE c.user_account_id = $1
       LIMIT 1`,
      [request.user.id, pharmacyId],
    )
    if (!eligible.rowCount) throw new ApiError(404, 'A completed purchase relationship with this pharmacy is required.')
    if (body.communicationConsent &&
        ((body.contactMethod === 'phone' && !eligible.rows[0].phone) ||
          (body.contactMethod === 'email' && !eligible.rows[0].email))) {
      throw new ApiError(409, 'The selected contact method is not available on your account.')
    }
    const previous = await client.query(
      `SELECT communication_consent AS "communicationConsent",
         communication_method AS "contactMethod",
         pos_association_consent AS "posAssociationConsent"
       FROM pharmacy_customer_preferences
       WHERE pharmacy_id = $1 AND customer_id = $2
       FOR UPDATE`,
      [pharmacyId, eligible.rows[0].id],
    )
    const saved = await client.query(
      `INSERT INTO pharmacy_customer_preferences
         (pharmacy_id, customer_id, communication_consent, communication_method,
          pos_association_consent, updated_by_user_account_id, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, now())
       ON CONFLICT (pharmacy_id, customer_id) DO UPDATE SET
         communication_consent = EXCLUDED.communication_consent,
         communication_method = EXCLUDED.communication_method,
         pos_association_consent = EXCLUDED.pos_association_consent,
         updated_by_user_account_id = EXCLUDED.updated_by_user_account_id,
         updated_at = now()
       RETURNING pharmacy_id::int AS "pharmacyId", customer_id::int AS "customerId",
         communication_consent AS "communicationConsent",
         communication_method AS "contactMethod",
         pos_association_consent AS "posAssociationConsent", updated_at AS "updatedAt"`,
      [pharmacyId, eligible.rows[0].id, body.communicationConsent,
        body.communicationConsent ? body.contactMethod : null, body.posAssociationConsent, request.user.id],
    )
    const preference = saved.rows[0]
    await client.query(
      `INSERT INTO pharmacy_customer_preference_audit_events
         (pharmacy_id, customer_id, actor_user_account_id, previous_state, next_state)
       VALUES ($1, $2, $3, $4::jsonb, $5::jsonb)`,
      [pharmacyId, preference.customerId, request.user.id,
        JSON.stringify(previous.rows[0] ?? {
          communicationConsent: false,
          contactMethod: null,
          posAssociationConsent: false,
        }),
        JSON.stringify({
          communicationConsent: preference.communicationConsent,
          contactMethod: preference.contactMethod,
          posAssociationConsent: preference.posAssociationConsent,
        })],
    )
    const contactMethodChanged = previous.rows[0]?.communicationConsent === true &&
      previous.rows[0]?.contactMethod !== preference.contactMethod
    if (!preference.communicationConsent || contactMethodChanged) {
      const activeFollowups = await client.query(
        `UPDATE pharmacy_customer_followups
         SET status = 'cancelled', cancelled_at = now(), updated_at = now()
         WHERE pharmacy_id = $1 AND customer_id = $2
           AND status IN ('scheduled', 'contacted')
         RETURNING id`,
        [pharmacyId, preference.customerId],
      )
      for (const followup of activeFollowups.rows) {
        await client.query(
          `INSERT INTO pharmacy_customer_followup_audit_events
             (followup_id, pharmacy_id, actor_user_account_id, action, details)
           VALUES ($1, $2, $3, $4, $5::jsonb)`,
          [followup.id, pharmacyId, request.user.id,
            contactMethodChanged && preference.communicationConsent ? 'contact_method_changed' : 'consent_withdrawn',
            JSON.stringify({ reason: contactMethodChanged && preference.communicationConsent
              ? 'communication_method_changed'
              : 'communication_consent_withdrawn' })],
        )
      }
    }
    await client.query('COMMIT')
    response.set('Cache-Control', 'no-store')
    response.json(preference)
  } catch (error) {
    if (client) await rollbackTransaction(client)
    if (error instanceof ApiError) {
      return response.status(error.status).json({ error: error.message, code: error.code, ...error.details })
    }
    next(error)
  } finally {
    client?.release()
  }
})

app.get('/api/owner/customers', requireOwner, async (request, response, next) => {
  const query = typeof request.query.q === 'string' ? request.query.q.trim() : ''
  const filter = typeof request.query.filter === 'string' ? request.query.filter : 'all'
  const page = Number(request.query.page ?? 1)
  const pageSize = Number(request.query.pageSize ?? 20)
  if (query.length > 100 || !['all', 'repeat', 'new'].includes(filter) ||
      !Number.isSafeInteger(page) || page < 1 ||
      !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 50) {
    return response.status(400).json({ error: 'Choose a valid customer search, filter and page size.' })
  }
  const pharmacyId = request.user.pharmacyId
  const parameters = [pharmacyId, `%${query}%`, filter, pageSize, (page - 1) * pageSize]
  const summaryCte = `WITH refunds AS (
    SELECT order_id, SUM(refund_amount)::numeric AS refund_total
    FROM customer_returns
    WHERE pharmacy_id = $1 AND status = 'approved' AND refund_status = 'reconciled'
    GROUP BY order_id
  ), purchases AS (
    SELECT o.customer_id, COUNT(*)::int AS purchase_count,
      MIN(o.created_at) AS first_purchase_at, MAX(o.created_at) AS last_purchase_at,
      SUM(GREATEST(i.total - COALESCE(r.refund_total, 0), 0))::numeric AS purchase_total
    FROM sales_orders o
    JOIN invoices i ON i.order_id = o.id AND i.pharmacy_id = o.pharmacy_id
    LEFT JOIN refunds r ON r.order_id = o.id
    WHERE o.pharmacy_id = $1 AND o.status = 'delivered' AND o.customer_id IS NOT NULL
    GROUP BY o.customer_id
  )`
  try {
    const [customers, count] = await Promise.all([
      pool.query(
        `${summaryCte}
         SELECT c.id::int AS id, u.full_name AS "fullName", u.phone, u.email,
           purchases.purchase_count AS "purchaseCount",
           purchases.first_purchase_at AS "firstPurchaseAt",
           purchases.last_purchase_at AS "lastPurchaseAt",
           purchases.purchase_total::float8 AS "purchaseTotal",
           purchases.purchase_count > 1 AS "isRepeatCustomer",
           COALESCE(pref.communication_consent, false) AS "communicationConsent",
           pref.communication_method AS "contactMethod",
           COALESCE(pref.pos_association_consent, false) AS "posAssociationConsent"
         FROM purchases
         JOIN customers c ON c.id = purchases.customer_id
         JOIN user_accounts u ON u.id = c.user_account_id AND u.role = 'customer'
         LEFT JOIN pharmacy_customer_preferences pref
           ON pref.pharmacy_id = $1 AND pref.customer_id = c.id
         WHERE ($2 = '%%' OR u.full_name ILIKE $2 OR u.phone ILIKE $2 OR u.email ILIKE $2)
           AND ($3 = 'all' OR ($3 = 'repeat' AND purchases.purchase_count > 1)
             OR ($3 = 'new' AND purchases.purchase_count = 1))
         ORDER BY purchases.last_purchase_at DESC, c.id DESC
         LIMIT $4 OFFSET $5`,
        parameters,
      ),
      pool.query(
        `${summaryCte}
         SELECT COUNT(*)::int AS total
         FROM purchases
         JOIN customers c ON c.id = purchases.customer_id
         JOIN user_accounts u ON u.id = c.user_account_id AND u.role = 'customer'
         WHERE ($2 = '%%' OR u.full_name ILIKE $2 OR u.phone ILIKE $2 OR u.email ILIKE $2)
           AND ($3 = 'all' OR ($3 = 'repeat' AND purchases.purchase_count > 1)
             OR ($3 = 'new' AND purchases.purchase_count = 1))`,
        parameters.slice(0, 3),
      ),
    ])
    response.set('Cache-Control', 'no-store')
    response.json({
      customers: customers.rows,
      page,
      pageSize,
      total: count.rows[0].total,
      totalPages: Math.ceil(Number(count.rows[0].total) / pageSize),
    })
  } catch (error) {
    next(error)
  }
})

app.get('/api/owner/customers/:id', requireOwner, async (request, response, next) => {
  const customerId = Number(request.params.id)
  if (!Number.isSafeInteger(customerId) || customerId < 1) return response.status(400).json({ error: 'Invalid customer ID.' })
  const pharmacyId = request.user.pharmacyId
  try {
    const [customer, dependents, orders, invoices, followups] = await Promise.all([
      pool.query(
        `WITH refunds AS (
           SELECT order_id, SUM(refund_amount)::numeric AS refund_total
           FROM customer_returns
           WHERE pharmacy_id = $1 AND status = 'approved' AND refund_status = 'reconciled'
           GROUP BY order_id
         ), purchases AS (
           SELECT o.customer_id, COUNT(*)::int AS purchase_count,
             MIN(o.created_at) AS first_purchase_at, MAX(o.created_at) AS last_purchase_at,
             SUM(GREATEST(i.total - COALESCE(r.refund_total, 0), 0))::numeric AS purchase_total
           FROM sales_orders o
           JOIN invoices i ON i.order_id = o.id AND i.pharmacy_id = o.pharmacy_id
           LEFT JOIN refunds r ON r.order_id = o.id
           WHERE o.pharmacy_id = $1 AND o.status = 'delivered' AND o.customer_id = $2
           GROUP BY o.customer_id
         )
         SELECT c.id::int AS id, u.full_name AS "fullName", u.phone, u.email,
           purchases.purchase_count AS "purchaseCount",
           purchases.first_purchase_at AS "firstPurchaseAt",
           purchases.last_purchase_at AS "lastPurchaseAt",
           purchases.purchase_total::float8 AS "purchaseTotal",
           COALESCE(pref.communication_consent, false) AS "communicationConsent",
           pref.communication_method AS "contactMethod",
           COALESCE(pref.pos_association_consent, false) AS "posAssociationConsent"
         FROM purchases
         JOIN customers c ON c.id = purchases.customer_id
         JOIN user_accounts u ON u.id = c.user_account_id AND u.role = 'customer'
         LEFT JOIN pharmacy_customer_preferences pref
           ON pref.pharmacy_id = $1 AND pref.customer_id = c.id
         WHERE c.id = $2`,
        [pharmacyId, customerId],
      ),
        pool.query(
          `SELECT fp.id::int AS id, fp.display_name AS "displayName",
             fp.relationship, fp.member_type AS "memberType"
           FROM customers c
           JOIN family_profiles fp ON fp.owner_user_id = c.user_account_id
           WHERE c.id = $1 AND c.user_account_id IS NOT NULL
             AND fp.removed_at IS NULL AND fp.authorization_revoked_at IS NULL
             AND EXISTS (
               SELECT 1 FROM sales_orders o
               WHERE o.customer_id = c.id AND o.pharmacy_id = $2 AND o.status = 'delivered'
             )
           ORDER BY fp.display_name, fp.id`,
          [customerId, pharmacyId],
        ),
      pool.query(
        `SELECT o.id::int AS id, o.order_number AS "orderNumber", o.order_channel AS channel,
           o.status, o.payment_status AS "paymentStatus", o.total::float8 AS total,
           o.created_at AS "createdAt", i.invoice_number AS "invoiceNumber",
           i.id::int AS "invoiceId"
         FROM sales_orders o
         LEFT JOIN invoices i ON i.order_id = o.id AND i.pharmacy_id = o.pharmacy_id
         WHERE o.pharmacy_id = $1 AND o.customer_id = $2
         ORDER BY o.created_at DESC, o.id DESC
         LIMIT 100`,
        [pharmacyId, customerId],
      ),
      pool.query(
        `SELECT i.id::int AS id, i.invoice_number AS "invoiceNumber",
           i.order_id::int AS "orderId", o.order_number AS "orderNumber",
           o.order_channel AS channel, i.total::float8 AS total,
           i.currency, i.issued_at AS "issuedAt"
         FROM invoices i
         JOIN sales_orders o ON o.id = i.order_id AND o.pharmacy_id = i.pharmacy_id
         WHERE i.pharmacy_id = $1 AND o.customer_id = $2
         ORDER BY i.issued_at DESC, i.id DESC
         LIMIT 100`,
        [pharmacyId, customerId],
      ),
      pool.query(
        `SELECT f.id::int AS id, f.reason, f.contact_method AS "contactMethod",
           f.scheduled_at AS "scheduledAt", f.status, f.contacted_at AS "contactedAt",
           f.completed_at AS "completedAt", f.cancelled_at AS "cancelledAt"
         FROM pharmacy_customer_followups f
         WHERE f.pharmacy_id = $1 AND f.customer_id = $2
         ORDER BY f.scheduled_at DESC, f.id DESC
         LIMIT 100`,
        [pharmacyId, customerId],
      ),
    ])
    if (!customer.rowCount) return response.status(404).json({ error: 'Customer was not found for this pharmacy.' })
    response.set('Cache-Control', 'no-store')
    response.json({
      customer: {
        ...customer.rows[0],
        isRepeatCustomer: Number(customer.rows[0].purchaseCount) > 1,
      },
      dependents: dependents.rows,
      orders: orders.rows,
      invoices: invoices.rows,
      followups: followups.rows,
    })
  } catch (error) {
    next(error)
  }
})

app.get('/api/owner/followups/assignees', requireOwner, async (request, response, next) => {
  try {
    const result = await pool.query(
      `SELECT u.id::int AS id, u.full_name AS "fullName",
         COALESCE(s.role, 'pharmacy_owner') AS role
       FROM user_accounts u
       LEFT JOIN staff s ON s.user_account_id = u.id
         AND s.pharmacy_id = $1 AND s.is_active AND s.role = 'pharmacist'
       WHERE u.id = $2 OR s.id IS NOT NULL
       ORDER BY CASE WHEN u.id = $2 THEN 0 ELSE 1 END, u.full_name, u.id`,
      [request.user.pharmacyId, request.user.id],
    )
    response.set('Cache-Control', 'no-store')
    response.json({ assignees: result.rows })
  } catch (error) {
    next(error)
  }
})

app.get('/api/owner/followups', requireOwner, async (request, response, next) => {
  const view = typeof request.query.view === 'string' ? request.query.view : 'upcoming'
  const timeZone = typeof request.query.timeZone === 'string' ? request.query.timeZone : 'UTC'
  const query = typeof request.query.q === 'string' ? request.query.q.trim() : ''
  if (!['upcoming', 'today', 'overdue', 'completed', 'cancelled', 'all'].includes(view) ||
      !validFollowupTimeZone(timeZone) || query.length > 100) {
    return response.status(400).json({ error: 'Choose a valid follow-up view, time zone and search.' })
  }
  try {
    const result = await pool.query(
      `SELECT f.id::int AS id, f.customer_id::int AS "customerId",
         u.full_name AS "customerName",
         CASE WHEN pref.communication_consent AND pref.communication_method = f.contact_method
           AND f.contact_method = 'phone' THEN u.phone END AS "customerPhone",
         CASE WHEN pref.communication_consent AND pref.communication_method = f.contact_method
           AND f.contact_method = 'email' THEN u.email END AS "customerEmail",
         fp.display_name AS "dependentName", f.reason,
         f.contact_method AS "contactMethod", f.scheduled_at AS "scheduledAt",
         f.status, f.contacted_at AS "contactedAt", f.completed_at AS "completedAt",
         assigned.full_name AS "assignedTo", creator.full_name AS "createdBy",
         CASE WHEN f.status IN ('scheduled', 'contacted') THEN
           CASE WHEN (f.scheduled_at AT TIME ZONE $2)::date < (now() AT TIME ZONE $2)::date THEN 'overdue'
             WHEN (f.scheduled_at AT TIME ZONE $2)::date = (now() AT TIME ZONE $2)::date THEN 'today'
             ELSE 'upcoming' END
           ELSE f.status END AS "dueState"
       FROM pharmacy_customer_followups f
       JOIN customers c ON c.id = f.customer_id
       JOIN user_accounts u ON u.id = c.user_account_id
       LEFT JOIN family_profiles fp ON fp.id = f.family_profile_id
       JOIN user_accounts assigned ON assigned.id = f.assigned_to_user_account_id
       JOIN user_accounts creator ON creator.id = f.created_by_user_account_id
       LEFT JOIN pharmacy_customer_preferences pref
         ON pref.pharmacy_id = f.pharmacy_id AND pref.customer_id = f.customer_id
       WHERE f.pharmacy_id = $1
         AND ($3 = '' OR u.full_name ILIKE '%' || $3 || '%' OR u.phone ILIKE '%' || $3 || '%')
         AND ($4 = 'all'
           OR ($4 = 'upcoming' AND f.status IN ('scheduled', 'contacted')
             AND (f.scheduled_at AT TIME ZONE $2)::date > (now() AT TIME ZONE $2)::date)
           OR ($4 = 'today' AND f.status IN ('scheduled', 'contacted')
             AND (f.scheduled_at AT TIME ZONE $2)::date = (now() AT TIME ZONE $2)::date)
           OR ($4 = 'overdue' AND f.status IN ('scheduled', 'contacted')
             AND (f.scheduled_at AT TIME ZONE $2)::date < (now() AT TIME ZONE $2)::date)
           OR ($4 = 'completed' AND f.status = 'completed')
           OR ($4 = 'cancelled' AND f.status = 'cancelled'))
       ORDER BY CASE WHEN f.status IN ('scheduled', 'contacted') THEN f.scheduled_at END ASC NULLS LAST,
         f.updated_at DESC, f.id DESC
       LIMIT 200`,
      [request.user.pharmacyId, timeZone, query, view],
    )
    response.set('Cache-Control', 'no-store')
    response.json({ followups: result.rows, timeZone })
  } catch (error) {
    next(error)
  }
})

app.post('/api/owner/followups', requireOwner, async (request, response, next) => {
  const body = request.body ?? {}
  const customerId = body.customerId
  const familyProfileId = body.familyProfileId ?? null
  const assignedToUserAccountId = body.assignedToUserAccountId ?? request.user.id
  const scheduledAt = body.scheduledAt
  if (Object.keys(body).some((key) => ![
    'customerId', 'familyProfileId', 'assignedToUserAccountId', 'reason', 'contactMethod', 'scheduledAt',
  ].includes(key)) ||
      !Number.isSafeInteger(customerId) || customerId < 1 ||
      (familyProfileId !== null && (!Number.isSafeInteger(familyProfileId) || familyProfileId < 1)) ||
      !Number.isSafeInteger(assignedToUserAccountId) || assignedToUserAccountId < 1 ||
      !followupReasons.has(body.reason) || !followupContactMethods.has(body.contactMethod) ||
      !validZonedTimestamp(scheduledAt) || Date.parse(scheduledAt) <= Date.now()) {
    return response.status(400).json({ error: 'Provide an eligible customer, reason, approved contact method, assignee and future time with an explicit time zone.' })
  }
  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const eligibility = await client.query(
      `SELECT c.id, c.user_account_id, u.phone, u.email, pref.communication_method,
         pref.communication_consent
       FROM customers c
       JOIN user_accounts u ON u.id = c.user_account_id AND u.role = 'customer'
       JOIN pharmacy_customer_preferences pref
         ON pref.customer_id = c.id AND pref.pharmacy_id = $2
       WHERE c.id = $1 AND pref.communication_consent
         AND EXISTS (
           SELECT 1 FROM sales_orders o
           WHERE o.customer_id = c.id AND o.pharmacy_id = $2 AND o.status = 'delivered'
         )
       LIMIT 1
       FOR UPDATE OF pref`,
      [customerId, request.user.pharmacyId],
    )
    const customer = eligibility.rows[0]
    if (!customer) throw new ApiError(404, 'Customer is not eligible for a pharmacy follow-up.')
    if (customer.communication_method !== body.contactMethod ||
        (body.contactMethod === 'phone' && !customer.phone) ||
        (body.contactMethod === 'email' && !customer.email)) {
      throw new ApiError(409, 'Use the customer’s currently approved communication method.')
    }
    if (familyProfileId !== null) {
      const dependent = await client.query(
        `SELECT fp.id
         FROM family_profiles fp
         WHERE fp.id = $1 AND fp.owner_user_id = $2
           AND fp.removed_at IS NULL AND fp.authorization_revoked_at IS NULL`,
        [familyProfileId, customer.user_account_id],
      )
      if (!dependent.rowCount) throw new ApiError(404, 'Authorized dependent profile was not found.')
    }
    const assignee = await client.query(
      `SELECT u.id
       FROM user_accounts u
       WHERE u.id = $2
         AND (u.id = $3 OR EXISTS (
           SELECT 1 FROM staff s WHERE s.user_account_id = u.id
             AND s.pharmacy_id = $1 AND s.is_active AND s.role = 'pharmacist'
         ))`,
      [request.user.pharmacyId, assignedToUserAccountId, request.user.id],
    )
    if (!assignee.rowCount) throw new ApiError(404, 'Authorized pharmacy assignee was not found.')
    const inserted = await client.query(
      `INSERT INTO pharmacy_customer_followups
         (pharmacy_id, customer_id, family_profile_id, created_by_user_account_id,
          assigned_to_user_account_id, reason, contact_method, scheduled_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::timestamptz)
       RETURNING id::int AS id, customer_id::int AS "customerId",
         reason, contact_method AS "contactMethod", scheduled_at AS "scheduledAt", status`,
      [request.user.pharmacyId, customerId, familyProfileId, request.user.id,
        assignedToUserAccountId, body.reason, body.contactMethod, scheduledAt],
    )
    const followup = inserted.rows[0]
    await client.query(
      `INSERT INTO pharmacy_customer_followup_audit_events
         (followup_id, pharmacy_id, actor_user_account_id, action, details)
       VALUES ($1, $2, $3, 'created', $4::jsonb)`,
      [followup.id, request.user.pharmacyId, request.user.id,
        JSON.stringify({ reason: body.reason, contactMethod: body.contactMethod, scheduledAt: followup.scheduledAt })],
    )
    await client.query('COMMIT')
    response.status(201).json(followup)
  } catch (error) {
    if (client) await rollbackTransaction(client)
    if (error instanceof ApiError) {
      return response.status(error.status).json({ error: error.message, code: error.code, ...error.details })
    }
    next(error)
  } finally {
    client?.release()
  }
})

app.patch('/api/owner/followups/:id', requireOwner, async (request, response, next) => {
  const id = Number(request.params.id)
  const body = request.body ?? {}
  if (!Number.isSafeInteger(id) || id < 1 ||
      Object.keys(body).some((key) => !['action', 'scheduledAt'].includes(key)) ||
      !['reschedule', 'contacted', 'completed', 'cancelled'].includes(body.action) ||
      (body.action === 'reschedule'
        ? !validZonedTimestamp(body.scheduledAt) || Date.parse(body.scheduledAt) <= Date.now()
        : body.scheduledAt !== undefined)) {
    return response.status(400).json({ error: 'Choose a valid follow-up action and, when rescheduling, a future time with an explicit time zone.' })
  }
  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const initial = await client.query(
      `SELECT customer_id
       FROM pharmacy_customer_followups
       WHERE id = $1 AND pharmacy_id = $2`,
      [id, request.user.pharmacyId],
    )
    if (!initial.rowCount) throw new ApiError(404, 'Follow-up was not found for this pharmacy.')
    if (body.action !== 'cancelled') {
      const consent = await client.query(
        `SELECT 1 FROM pharmacy_customer_preferences
         WHERE pharmacy_id = $1 AND customer_id = $2 AND communication_consent
           AND communication_method = (
             SELECT contact_method FROM pharmacy_customer_followups
             WHERE id = $3 AND pharmacy_id = $1
           )
         FOR UPDATE`,
        [request.user.pharmacyId, initial.rows[0].customer_id, id],
      )
      if (!consent.rowCount) throw new ApiError(409, 'Customer communication consent has been withdrawn.')
    }
    const current = await client.query(
      `SELECT id, customer_id, status, scheduled_at
       FROM pharmacy_customer_followups
       WHERE id = $1 AND pharmacy_id = $2
       FOR UPDATE`,
      [id, request.user.pharmacyId],
    )
    const followup = current.rows[0]
    if (!followup) throw new ApiError(404, 'Follow-up was not found for this pharmacy.')
    if (!['scheduled', 'contacted'].includes(followup.status)) {
      throw new ApiError(409, 'Only active follow-ups can be changed.')
    }
    if (body.action === 'completed' && followup.status !== 'contacted') {
      throw new ApiError(409, 'Mark the customer as contacted before completing the follow-up.')
    }
    const update = await client.query(
      `UPDATE pharmacy_customer_followups
       SET scheduled_at = CASE WHEN $3 = 'reschedule' THEN $4::timestamptz ELSE scheduled_at END,
         status = CASE
           WHEN $3 = 'reschedule' THEN 'scheduled'
           WHEN $3 = 'contacted' THEN 'contacted'
           WHEN $3 = 'completed' THEN 'completed'
           ELSE 'cancelled' END,
         contacted_at = CASE WHEN $3 = 'contacted' THEN now() ELSE contacted_at END,
         completed_at = CASE WHEN $3 = 'completed' THEN now() ELSE NULL END,
         cancelled_at = CASE WHEN $3 = 'cancelled' THEN now() ELSE NULL END,
         updated_at = now()
       WHERE id = $1 AND pharmacy_id = $2
       RETURNING id::int AS id, customer_id::int AS "customerId", reason,
         contact_method AS "contactMethod", scheduled_at AS "scheduledAt",
         status, contacted_at AS "contactedAt", completed_at AS "completedAt",
         cancelled_at AS "cancelledAt"`,
      [id, request.user.pharmacyId, body.action, body.scheduledAt ?? null],
    )
    await client.query(
      `INSERT INTO pharmacy_customer_followup_audit_events
         (followup_id, pharmacy_id, actor_user_account_id, action, details)
       VALUES ($1, $2, $3, $4, $5::jsonb)`,
      [id, request.user.pharmacyId, request.user.id,
        body.action === 'reschedule' ? 'rescheduled' : body.action,
        JSON.stringify(body.action === 'reschedule'
          ? { previousScheduledAt: followup.scheduled_at, scheduledAt: update.rows[0].scheduledAt }
          : {})],
    )
    await client.query('COMMIT')
    response.json(update.rows[0])
  } catch (error) {
    if (client) await rollbackTransaction(client)
    if (error instanceof ApiError) {
      return response.status(error.status).json({ error: error.message, code: error.code, ...error.details })
    }
    next(error)
  } finally {
    client?.release()
  }
})

app.get('/api/owner/followups/:id/audit', requireOwner, async (request, response, next) => {
  const id = Number(request.params.id)
  if (!Number.isSafeInteger(id) || id < 1) return response.status(400).json({ error: 'Invalid follow-up ID.' })
  try {
    const result = await pool.query(
      `SELECT event.id::int AS id, event.action, event.details,
         event.created_at AS "createdAt", actor.full_name AS "actorName"
       FROM pharmacy_customer_followup_audit_events event
       JOIN user_accounts actor ON actor.id = event.actor_user_account_id
       JOIN pharmacy_customer_followups f
         ON f.id = event.followup_id AND f.pharmacy_id = event.pharmacy_id
       WHERE event.followup_id = $1 AND event.pharmacy_id = $2
       ORDER BY event.created_at, event.id`,
      [id, request.user.pharmacyId],
    )
    if (!result.rowCount) return response.status(404).json({ error: 'Follow-up was not found for this pharmacy.' })
    response.set('Cache-Control', 'no-store')
    response.json({ events: result.rows })
  } catch (error) {
    next(error)
  }
})

app.get('/api/owner/pos/prescriptions', requireOwner, requireAuthorizedPharmacist, async (request, response, next) => {
  try {
    const result = await pool.query(
      `SELECT p.id::int AS id, c.full_name AS "customerName", p.valid_until AS "validUntil",
         json_agg(json_build_object(
           'medicineId', pm.medicine_id::int,
           'medicineName', m.name,
           'remainingQuantity', GREATEST(pm.approved_quantity - pm.reserved_quantity, 0)
         ) ORDER BY m.name) AS items
       FROM prescriptions p
       JOIN user_accounts c ON c.id = p.customer_account_id
       JOIN prescription_medicines pm ON pm.prescription_id = p.id
       JOIN medicines m ON m.id = pm.medicine_id
       WHERE p.pharmacy_id = $1 AND p.status = 'approved'
         AND p.valid_until >= CURRENT_DATE
         AND p.storage_key IS NOT NULL AND p.document_deleted_at IS NULL
         AND pm.approved_quantity > pm.reserved_quantity
       GROUP BY p.id, c.full_name
       ORDER BY p.valid_until, p.id
       LIMIT 100`,
      [request.user.pharmacyId],
    )
    response.set('Cache-Control', 'no-store')
    response.json(result.rows)
  } catch (error) {
    next(error)
  }
})

app.get('/api/owner/pos/sales/:id/invoice', requireOwner, async (request, response, next) => {
  const id = Number(request.params.id)
  if (!Number.isSafeInteger(id) || id < 1) return response.status(400).json({ error: 'Invalid POS sale ID.' })
  try {
    const result = await pool.query(
      `SELECT invoice_number AS "invoiceNumber", currency,
         subtotal::float8 AS subtotal, discount_amount::float8 AS "discountAmount",
         discount_code AS "discountCode", tax_amount::float8 AS "taxAmount",
         delivery_fee::float8 AS "deliveryFee", total::float8 AS total,
         tax_breakdown AS "taxBreakdown",
         items_snapshot AS items, pharmacy_snapshot AS pharmacy,
         issued_at AS "issuedAt"
       FROM invoices
       WHERE order_id = $1 AND pharmacy_id = $2`,
      [id, request.user.pharmacyId],
    )
    if (!result.rowCount) return response.status(404).json({ error: 'Invoice was not found for this pharmacy.' })
    response.set('Cache-Control', 'no-store')
    response.json({
      ...result.rows[0],
      items: (result.rows[0].items ?? []).map((item) => ({
        ...item,
        discountAmount: Number(item.discountAmount ?? 0),
      })),
    })
  } catch (error) {
    next(error)
  }
})

function validFinanceDate(value) {
  return typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(`${value}T00:00:00.000Z`)) &&
    new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value
}

function serializeFinanceDate(value) {
  if (value instanceof Date) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(value)
    const part = (type) => parts.find((item) => item.type === type)?.value
    if (part('year') && part('month') && part('day')) {
      return `${part('year')}-${part('month')}-${part('day')}`
    }
  }
  if (typeof value === 'string') {
    const match = value.match(/^(\d{4}-\d{2}-\d{2})(?:[T ].*)?$/)
    return match ? match[1] : null
  }
  return null
}

app.get('/api/owner/analytics', requireOwner, async (request, response, next) => {
  const period = request.query.period ?? 'day'
  const channel = request.query.channel ?? 'all'
  const today = new Date().toISOString().slice(0, 10)
  const defaultFrom = new Date(Date.now() - 29 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const from = request.query.from ?? defaultFrom
  const to = request.query.to ?? today
  if (!['day', 'week', 'month'].includes(period)) {
    return response.status(400).json({ error: 'Period must be day, week, or month.' })
  }
  if (!['all', 'ONLINE', 'POS'].includes(channel)) {
    return response.status(400).json({ error: 'Channel must be all, ONLINE, or POS.' })
  }
  if (!validFinanceDate(from) || !validFinanceDate(to) || from > to ||
      Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`) > 366 * 24 * 60 * 60 * 1000) {
    return response.status(400).json({ error: 'Choose a valid date range no longer than 367 days.' })
  }
  try {
    const pharmacyResult = await pool.query(
      'SELECT id::int AS id, name FROM pharmacies WHERE id = $1',
      [request.user.pharmacyId],
    )
    if (!pharmacyResult.rowCount) return response.status(404).json({ error: 'Pharmacy was not found.' })
    const result = await pool.query(
      `WITH filtered_orders AS (
         SELECT o.id, o.created_at, o.order_channel, o.payment_status,
           o.subtotal, o.discount_amount, o.tax_amount, o.delivery_fee, o.total,
           date_trunc($4, o.created_at)::date AS period_start
         FROM sales_orders o
         WHERE o.pharmacy_id = $1 AND o.created_at >= $2::date
           AND o.created_at < ($3::date + INTERVAL '1 day')
           AND ($5 = 'all' OR o.order_channel = $5)
       ),
       allocation_costs AS (
         SELECT order_item_id,
           SUM(quantity)::int AS allocated_quantity,
           SUM(quantity) FILTER (WHERE unit_cost_at_sale IS NOT NULL)::int AS costed_quantity,
           SUM(quantity * unit_cost_at_sale) FILTER (WHERE unit_cost_at_sale IS NOT NULL) AS cogs
         FROM order_item_batch_allocations
         GROUP BY order_item_id
       ),
       paid_order_costs AS (
         SELECT o.id, o.period_start, o.order_channel,
           BOOL_AND(COALESCE(a.allocated_quantity, 0) = i.quantity
             AND COALESCE(a.costed_quantity, 0) = i.quantity) AS costs_complete,
           SUM(COALESCE(a.cogs, 0)) AS cogs
         FROM filtered_orders o
         JOIN sales_order_items i ON i.order_id = o.id
         LEFT JOIN allocation_costs a ON a.order_item_id = i.id
         WHERE o.payment_status = 'paid'
         GROUP BY o.id, o.period_start, o.order_channel
       )
       SELECT o.period_start AS "periodStart", o.order_channel AS channel,
         COUNT(*)::int AS "orderCount",
         COUNT(*) FILTER (WHERE o.payment_status = 'paid')::int AS "paidOrderCount",
         COUNT(*) FILTER (WHERE o.payment_status = 'pending')::int AS "pendingOrderCount",
         COUNT(*) FILTER (WHERE o.payment_status = 'failed')::int AS "failedOrderCount",
         COUNT(*) FILTER (WHERE o.payment_status = 'refunded')::int AS "refundedOrderCount",
         COALESCE(SUM(o.subtotal - o.discount_amount)
           FILTER (WHERE o.payment_status = 'paid'), 0)::float8 AS "paidMerchandiseRevenue",
         COALESCE(SUM(o.discount_amount)
           FILTER (WHERE o.payment_status = 'paid'), 0)::float8 AS "paidDiscounts",
         COALESCE(SUM(o.tax_amount)
           FILTER (WHERE o.payment_status = 'paid'), 0)::float8 AS "paidTax",
         COALESCE(SUM(o.delivery_fee)
           FILTER (WHERE o.payment_status = 'paid'), 0)::float8 AS "paidDeliveryFees",
         COALESCE(SUM(o.total)
           FILTER (WHERE o.payment_status = 'pending'), 0)::float8 AS "pendingAmount",
         COALESCE(SUM(o.total)
           FILTER (WHERE o.payment_status = 'failed'), 0)::float8 AS "failedAmount",
         COALESCE(SUM(o.total)
           FILTER (WHERE o.payment_status = 'refunded'), 0)::float8 AS "refundedAmount",
         COUNT(poc.id) FILTER (WHERE o.payment_status = 'paid')::int AS "paidCostOrderCount",
         COALESCE(BOOL_AND(poc.costs_complete)
           FILTER (WHERE o.payment_status = 'paid' AND poc.id IS NOT NULL), false)
           AND COUNT(*) FILTER (WHERE o.payment_status = 'paid') > 0
           AND COUNT(poc.id) FILTER (WHERE o.payment_status = 'paid')
             = COUNT(*) FILTER (WHERE o.payment_status = 'paid') AS "costsComplete",
         COALESCE(SUM(poc.cogs) FILTER (WHERE o.payment_status = 'paid'), 0)::float8 AS cogs
       FROM filtered_orders o
       LEFT JOIN paid_order_costs poc
         ON poc.id = o.id AND poc.period_start = o.period_start AND poc.order_channel = o.order_channel
       GROUP BY o.period_start, o.order_channel
       ORDER BY o.period_start, o.order_channel`,
      [request.user.pharmacyId, from, to, period, channel],
    )
    const series = result.rows.map((row) => {
      const costsComplete = row.costsComplete
      const revenue = Number(row.paidMerchandiseRevenue)
      const cogs = costsComplete ? Number(row.cogs) : null
      const grossProfit = cogs === null ? null : roundMoney(revenue - cogs)
      return {
        ...row,
        periodStart: serializeFinanceDate(row.periodStart),
        paidMerchandiseRevenue: revenue,
        paidDiscounts: Number(row.paidDiscounts),
        paidTax: Number(row.paidTax),
        paidDeliveryFees: Number(row.paidDeliveryFees),
        pendingAmount: Number(row.pendingAmount),
        failedAmount: Number(row.failedAmount),
        refundedAmount: Number(row.refundedAmount),
        cogs,
        grossProfit,
        grossMarginPercent: grossProfit === null || revenue === 0
          ? null
          : roundMoney(grossProfit / revenue * 100),
      }
    })
    const totals = series.reduce((accumulator, row) => {
      accumulator.orderCount += row.orderCount
      accumulator.paidOrderCount += row.paidOrderCount
      accumulator.pendingOrderCount += row.pendingOrderCount
      accumulator.failedOrderCount += row.failedOrderCount
      accumulator.refundedOrderCount += row.refundedOrderCount
      accumulator.paidMerchandiseRevenue = roundMoney(accumulator.paidMerchandiseRevenue + row.paidMerchandiseRevenue)
      accumulator.paidDiscounts = roundMoney(accumulator.paidDiscounts + row.paidDiscounts)
      accumulator.paidTax = roundMoney(accumulator.paidTax + row.paidTax)
      accumulator.paidDeliveryFees = roundMoney(accumulator.paidDeliveryFees + row.paidDeliveryFees)
      accumulator.pendingAmount = roundMoney(accumulator.pendingAmount + row.pendingAmount)
      accumulator.failedAmount = roundMoney(accumulator.failedAmount + row.failedAmount)
      accumulator.refundedAmount = roundMoney(accumulator.refundedAmount + row.refundedAmount)
      if (row.paidOrderCount > 0 && row.cogs !== null) {
        accumulator.cogs = roundMoney(accumulator.cogs + row.cogs)
      } else if (row.paidOrderCount > 0) {
        accumulator.costsComplete = false
      }
      return accumulator
    }, {
      orderCount: 0, paidOrderCount: 0, pendingOrderCount: 0, failedOrderCount: 0,
      refundedOrderCount: 0, paidMerchandiseRevenue: 0, paidDiscounts: 0,
      paidTax: 0, paidDeliveryFees: 0, pendingAmount: 0, failedAmount: 0,
      refundedAmount: 0, cogs: 0, costsComplete: true,
    })
    const completeCogs = totals.costsComplete && totals.paidOrderCount > 0
      ? totals.cogs
      : null
    const grossProfit = completeCogs === null
      ? null
      : roundMoney(totals.paidMerchandiseRevenue - completeCogs)
    response.set('Cache-Control', 'no-store')
    response.json({
      pharmacy: pharmacyResult.rows[0],
      period,
      from,
      to,
      channel,
      financialDefinition: 'Paid merchandise revenue is subtotal less discounts, excluding tax and delivery. Pending, failed, and refunded orders are excluded from revenue. Gross margin is withheld unless all paid order item quantities have known allocated batch costs.',
      totals: {
        ...totals,
        cogs: completeCogs,
        grossProfit,
        grossMarginPercent: grossProfit === null || totals.paidMerchandiseRevenue === 0
          ? null
          : roundMoney(grossProfit / totals.paidMerchandiseRevenue * 100),
      },
      series,
    })
  } catch (error) {
    next(error)
  }
})

app.get('/api/owner/invoices', requireOwner, async (request, response, next) => {
  try {
    const result = await pool.query(
      `SELECT i.id::int AS id, i.order_id::int AS "orderId",
         o.order_number AS "orderNumber", o.order_channel AS channel,
         o.payment_status AS "paymentStatus", i.invoice_number AS "invoiceNumber",
         i.currency, i.subtotal::float8 AS subtotal,
         i.discount_amount::float8 AS "discountAmount", i.discount_code AS "discountCode",
         i.tax_amount::float8 AS "taxAmount", i.delivery_fee::float8 AS "deliveryFee",
         i.total::float8 AS total, i.issued_at AS "issuedAt",
         i.customer_snapshot->>'name' AS "customerName"
       FROM invoices i
       JOIN sales_orders o ON o.id = i.order_id AND o.pharmacy_id = i.pharmacy_id
       WHERE i.pharmacy_id = $1
       ORDER BY i.issued_at DESC, i.id DESC
       LIMIT 100`,
      [request.user.pharmacyId],
    )
    response.set('Cache-Control', 'no-store')
    response.json(result.rows)
  } catch (error) {
    next(error)
  }
})

app.get('/api/owner/invoices/:id', requireOwner, async (request, response, next) => {
  const id = Number(request.params.id)
  if (!Number.isSafeInteger(id) || id < 1) return response.status(400).json({ error: 'Invalid invoice ID.' })
  try {
    const result = await pool.query(
      `SELECT i.id::int AS id, i.order_id::int AS "orderId",
         o.order_number AS "orderNumber", o.order_channel AS channel,
         o.payment_status AS "paymentStatus", i.invoice_number AS "invoiceNumber",
         i.currency, i.subtotal::float8 AS subtotal,
         i.discount_amount::float8 AS "discountAmount", i.discount_code AS "discountCode",
         i.tax_amount::float8 AS "taxAmount", i.delivery_fee::float8 AS "deliveryFee",
         i.total::float8 AS total, i.tax_breakdown AS "taxBreakdown",
         i.items_snapshot AS items, i.pharmacy_snapshot AS pharmacy,
         i.customer_snapshot AS customer, i.issued_at AS "issuedAt"
       FROM invoices i
       JOIN sales_orders o ON o.id = i.order_id AND o.pharmacy_id = i.pharmacy_id
       WHERE i.id = $1 AND i.pharmacy_id = $2`,
      [id, request.user.pharmacyId],
    )
    if (!result.rowCount) return response.status(404).json({ error: 'Invoice was not found for this pharmacy.' })
    response.set('Cache-Control', 'no-store')
    response.json(result.rows[0])
  } catch (error) {
    next(error)
  }
})

function parseDiscountPayload(body) {
  const allowed = ['code', 'campaignName', 'description', 'discountType', 'discountValue',
    'minimumOrder', 'startsAt', 'expiresAt', 'isActive', 'medicineIds']
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      Object.keys(body).some((key) => !allowed.includes(key)) ||
      (body.campaignName !== undefined && body.campaignName !== null && typeof body.campaignName !== 'string') ||
      (body.description !== undefined && body.description !== null && typeof body.description !== 'string') ||
      typeof body.discountValue !== 'number' ||
      (body.minimumOrder !== undefined && typeof body.minimumOrder !== 'number') ||
      (body.startsAt !== undefined && body.startsAt !== null && typeof body.startsAt !== 'string') ||
      (body.expiresAt !== undefined && body.expiresAt !== null && typeof body.expiresAt !== 'string') ||
      (body.medicineIds !== undefined && (
        !Array.isArray(body.medicineIds) ||
        body.medicineIds.length > 500 ||
        body.medicineIds.some((id) => !Number.isSafeInteger(id) || id < 1)
      ))) return null
  const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : ''
  const campaignName = body.campaignName === undefined || body.campaignName === null
    ? null
    : String(body.campaignName).trim()
  const description = body.description === undefined || body.description === null
    ? null
    : String(body.description).trim()
  const discountType = body.discountType
  const discountValue = body.discountValue
  const minimumOrder = body.minimumOrder === undefined ? 0 : body.minimumOrder
  const startsAt = body.startsAt ? new Date(body.startsAt) : null
  const expiresAt = body.expiresAt ? new Date(body.expiresAt) : null
  if (!/^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(code) ||
      !['percentage', 'fixed'].includes(discountType) ||
      !Number.isFinite(discountValue) || discountValue <= 0 ||
      discountValue > 9999999999.99 ||
      (discountType === 'percentage' && discountValue > 100) ||
      !Number.isFinite(minimumOrder) || minimumOrder < 0 || minimumOrder > 9999999999.99 ||
      (campaignName !== null && campaignName.length > 120) ||
      (description !== null && description.length > 500) ||
      (body.isActive !== undefined && typeof body.isActive !== 'boolean') ||
      (startsAt !== null && Number.isNaN(startsAt.getTime())) ||
      (expiresAt !== null && Number.isNaN(expiresAt.getTime())) ||
      (startsAt && expiresAt && startsAt >= expiresAt)) return null
  return {
    code,
    campaignName,
    description,
    discountType,
    discountValue: roundMoney(discountValue),
    minimumOrder: roundMoney(minimumOrder),
    startsAt: startsAt?.toISOString() ?? null,
    expiresAt: expiresAt?.toISOString() ?? null,
    isActive: body.isActive ?? true,
    medicineIds: body.medicineIds === undefined ? null : [...new Set(body.medicineIds)],
  }
}

async function discountMedicinesBelongToPharmacy(client, medicineIds, pharmacyId) {
  if (!medicineIds.length) return true
  const result = await client.query(
    `SELECT COUNT(*)::int AS count
     FROM medicines
     WHERE pharmacy_id = $1 AND is_active AND id = ANY($2::bigint[])`,
    [pharmacyId, medicineIds],
  )
  return result.rows[0].count === medicineIds.length
}

app.get('/api/owner/discounts', requireOwner, async (request, response, next) => {
  try {
    const result = await pool.query(
      `SELECT id::int AS id, code, campaign_name AS "campaignName", description,
         discount_type AS "discountType", discount_value::float8 AS "discountValue",
         minimum_order::float8 AS "minimumOrder", starts_at AS "startsAt",
         expires_at AS "expiresAt", is_active AS "isActive", created_at AS "createdAt",
         ARRAY(
           SELECT medicine_id::int FROM discount_medicines
           WHERE discount_id = d.id ORDER BY medicine_id
         ) AS "medicineIds"
       FROM discounts d WHERE pharmacy_id = $1
       ORDER BY created_at DESC, id DESC`,
      [request.user.pharmacyId],
    )
    response.json(result.rows)
  } catch (error) {
    next(error)
  }
})

app.post('/api/owner/discounts', requireOwner, async (request, response, next) => {
  const discount = parseDiscountPayload(request.body)
  if (!discount) return response.status(400).json({ error: 'Enter a valid discount code, type, value, and optional campaign dates.' })
  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    if (discount.medicineIds && !await discountMedicinesBelongToPharmacy(
      client,
      discount.medicineIds,
      request.user.pharmacyId,
    )) {
      await client.query('ROLLBACK')
      return response.status(400).json({ error: 'Choose active medicines from this pharmacy only.' })
    }
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [discount.code])
    const duplicate = await client.query('SELECT 1 FROM discounts WHERE upper(code) = $1', [discount.code])
    if (duplicate.rowCount) {
      await client.query('ROLLBACK')
      return response.status(409).json({ error: 'That discount code is already in use.' })
    }
    const result = await client.query(
      `INSERT INTO discounts
         (code, pharmacy_id, campaign_name, created_by_user_id, description,
          discount_type, discount_value, minimum_order, starts_at, expires_at, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING id::int AS id, code, campaign_name AS "campaignName", description,
         discount_type AS "discountType", discount_value::float8 AS "discountValue",
         minimum_order::float8 AS "minimumOrder", starts_at AS "startsAt",
         expires_at AS "expiresAt", is_active AS "isActive", created_at AS "createdAt"`,
      [discount.code, request.user.pharmacyId, discount.campaignName, request.user.id,
        discount.description, discount.discountType, discount.discountValue,
        discount.minimumOrder, discount.startsAt, discount.expiresAt, discount.isActive],
    )
    const createdDiscount = result.rows[0]
    if (discount.medicineIds?.length) {
      await client.query(
        `INSERT INTO discount_medicines (discount_id, medicine_id)
         SELECT $1, unnest($2::bigint[])`,
        [createdDiscount.id, discount.medicineIds],
      )
    }
    await client.query(
      `INSERT INTO audit_events (actor, action, entity_type, entity_id, details)
       VALUES ($1, 'discount_created', 'discount', $2, $3::jsonb)`,
      [request.user.email, createdDiscount.id, JSON.stringify({
        pharmacyId: request.user.pharmacyId, code: discount.code, isActive: discount.isActive,
        medicineCount: discount.medicineIds?.length ?? 0,
      })],
    )
    await client.query('COMMIT')
    response.status(201).json({ ...createdDiscount, medicineIds: discount.medicineIds ?? [] })
  } catch (error) {
    if (client) await client.query('ROLLBACK')
    next(error)
  } finally {
    client?.release()
  }
})

app.patch('/api/owner/discounts/:id', requireOwner, async (request, response, next) => {
  const id = Number(request.params.id)
  const body = request.body
  if (!Number.isSafeInteger(id) || id < 1 || !body || typeof body !== 'object' || Array.isArray(body)) {
    return response.status(400).json({ error: 'Provide a valid discount update.' })
  }
  const isStatusOnlyUpdate = Object.keys(body).length === 1 && typeof body.isActive === 'boolean'
  const discount = isStatusOnlyUpdate ? null : parseDiscountPayload(body)
  if (!isStatusOnlyUpdate && (!discount || discount.medicineIds === null)) {
    return response.status(400).json({ error: 'Provide valid campaign details and product eligibility.' })
  }
  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    if (isStatusOnlyUpdate) {
      const result = await client.query(
        `UPDATE discounts SET is_active = $3, updated_at = now()
         WHERE id = $1 AND pharmacy_id = $2
         RETURNING id::int AS id, code, is_active AS "isActive"`,
        [id, request.user.pharmacyId, body.isActive],
      )
      if (!result.rowCount) {
        await client.query('ROLLBACK')
        return response.status(404).json({ error: 'Discount was not found for this pharmacy.' })
      }
      await client.query(
        `INSERT INTO audit_events (actor, action, entity_type, entity_id, details)
         VALUES ($1, 'discount_status_changed', 'discount', $2, $3::jsonb)`,
        [request.user.email, id, JSON.stringify({
          pharmacyId: request.user.pharmacyId, isActive: body.isActive,
        })],
      )
      await client.query('COMMIT')
      return response.json(result.rows[0])
    }
    const current = await client.query(
      'SELECT id FROM discounts WHERE id = $1 AND pharmacy_id = $2 FOR UPDATE',
      [id, request.user.pharmacyId],
    )
    if (!current.rowCount) {
      await client.query('ROLLBACK')
      return response.status(404).json({ error: 'Discount was not found for this pharmacy.' })
    }
    if (!await discountMedicinesBelongToPharmacy(client, discount.medicineIds, request.user.pharmacyId)) {
      await client.query('ROLLBACK')
      return response.status(400).json({ error: 'Choose active medicines from this pharmacy only.' })
    }
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [discount.code])
    const duplicate = await client.query(
      'SELECT 1 FROM discounts WHERE upper(code) = $1 AND id <> $2',
      [discount.code, id],
    )
    if (duplicate.rowCount) {
      await client.query('ROLLBACK')
      return response.status(409).json({ error: 'That discount code is already in use.' })
    }
    const result = await client.query(
      `UPDATE discounts SET code = $3, campaign_name = $4, description = $5,
         discount_type = $6, discount_value = $7, minimum_order = $8,
         starts_at = $9, expires_at = $10, is_active = $11, updated_at = now()
       WHERE id = $1 AND pharmacy_id = $2
       RETURNING id::int AS id, code, campaign_name AS "campaignName",
         description, discount_type AS "discountType",
         discount_value::float8 AS "discountValue",
         minimum_order::float8 AS "minimumOrder", starts_at AS "startsAt",
         expires_at AS "expiresAt", is_active AS "isActive", created_at AS "createdAt"`,
      [id, request.user.pharmacyId, discount.code, discount.campaignName,
        discount.description, discount.discountType, discount.discountValue,
        discount.minimumOrder, discount.startsAt, discount.expiresAt, discount.isActive],
    )
    await client.query('DELETE FROM discount_medicines WHERE discount_id = $1', [id])
    if (discount.medicineIds.length) {
      await client.query(
        `INSERT INTO discount_medicines (discount_id, medicine_id)
         SELECT $1, unnest($2::bigint[])`,
        [id, discount.medicineIds],
      )
    }
    await client.query(
      `INSERT INTO audit_events (actor, action, entity_type, entity_id, details)
       VALUES ($1, 'discount_updated', 'discount', $2, $3::jsonb)`,
      [request.user.email, id, JSON.stringify({
        pharmacyId: request.user.pharmacyId, code: discount.code,
        medicineCount: discount.medicineIds.length,
      })],
    )
    await client.query('COMMIT')
    response.json({ ...result.rows[0], medicineIds: discount.medicineIds })
  } catch (error) {
    if (client) await client.query('ROLLBACK')
    next(error)
  } finally {
    client?.release()
  }
})

app.get(['/api/orders/:id', '/api/customer/orders/:id'], requireAuth, async (request, response, next) => {
  const id = Number(request.params.id)
  if (!Number.isSafeInteger(id) || id < 1) return response.status(400).json({ error: 'Invalid order ID.' })
  if (!['customer', 'pharmacy_owner'].includes(request.user.role)) {
    return response.status(403).json({ error: 'This account cannot view orders.' })
  }

  try {
    const predicate = request.user.role === 'customer'
      ? 'o.id = $1 AND c.user_account_id = $2'
      : 'o.id = $1 AND o.pharmacy_id = $2'
    const result = await pool.query(
      `${orderSelect} WHERE ${predicate}`,
      [id, request.user.role === 'customer' ? request.user.id : request.user.pharmacyId],
    )
    if (!result.rowCount) return response.status(404).json({ error: 'Order was not found.' })
    response.json(result.rows[0])
  } catch (error) {
    next(error)
  }
})

app.get('/api/me/orders/:id/delivery-code', requireCustomer, async (request, response, next) => {
  const id = Number(request.params.id)
  if (!Number.isSafeInteger(id) || id < 1) return response.status(400).json({ error: 'Invalid order ID.' })
  try {
    const result = await pool.query(
      `SELECT o.id, o.status, o.delivery_code_verifier AS verifier,
         o.delivery_code_key_version AS "keyVersion"
       FROM sales_orders o
       JOIN customers c ON c.id = o.customer_id
       WHERE o.id = $1 AND c.user_account_id = $2`,
      [id, request.user.id],
    )
    if (!result.rowCount) return response.status(404).json({ error: 'Order was not found.' })
    const order = result.rows[0]
    if (order.status !== 'out_for_delivery') {
      return response.status(409).json({ error: 'The delivery code is available only while your order is out for delivery.' })
    }
    if (!order.verifier || !order.keyVersion) {
      return response.status(503).json({ error: 'The delivery code is not available. Contact the pharmacy.' })
    }
    const code = deriveDeliveryCode(deliveryCodeKeyRing, id, order.keyVersion)
    if (!verifyDeliveryCode(deliveryCodeKeyRing, id, code, order.verifier, order.keyVersion)) {
      throw new Error(`Delivery-code verifier mismatch for order ${id}.`)
    }
    response.set('Cache-Control', 'no-store')
    response.json({ code })
  } catch (error) {
    next(error)
  }
})

app.get('/api/me/orders/:id/events', requireCustomer, async (request, response, next) => {
  const id = Number(request.params.id)
  if (!Number.isSafeInteger(id) || id < 1) return response.status(400).json({ error: 'Invalid order ID.' })

  try {
    const result = await pool.query(
      `SELECT e.status, e.created_at AS "createdAt",
         e.actor_role AS "actorRole", e.actor_name AS "actorName", e.note
       FROM sales_orders o
       JOIN customers c ON c.id = o.customer_id
       LEFT JOIN order_status_events e ON e.order_id = o.id
       WHERE o.id = $1 AND c.user_account_id = $2
       ORDER BY e.created_at NULLS FIRST, e.id`,
      [id, request.user.id],
    )
    if (!result.rowCount) return response.status(404).json({ error: 'Order was not found.' })
    response.json(result.rows.filter((event) => event.status !== null))
  } catch (error) {
    next(error)
  }
})

function customerReturnRequestInput(body) {
  const input = body && typeof body === 'object' && !Array.isArray(body) ? body : {}
  const reason = typeof input.reason === 'string' ? input.reason.trim() : ''
  if (reason.length < 3 || reason.length > 1000) {
    return { error: 'Provide a return reason between 3 and 1000 characters.' }
  }
  if (!Array.isArray(input.items) || input.items.length < 1 || input.items.length > 30) {
    return { error: 'Select at least one order item to return.' }
  }
  const items = input.items.map((item) => ({
    orderItemId: item?.orderItemId,
    quantity: item?.quantity,
  }))
  if (items.some((item) =>
    !Number.isSafeInteger(item.orderItemId) || item.orderItemId < 1 ||
    !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 50
  )) {
    return { error: 'Each selected item needs a valid positive return quantity.' }
  }
  if (new Set(items.map((item) => item.orderItemId)).size !== items.length) {
    return { error: 'An order item can appear only once in a return request.' }
  }
  return { value: { reason, items } }
}

async function restoreCancelledOrderInventory(client, orderId, reason) {
  const items = await client.query(
    `SELECT i.id::int AS id, i.medicine_id::int AS "medicineId", i.quantity,
       EXISTS (SELECT 1 FROM inventory_batches b WHERE b.medicine_id = i.medicine_id) AS "hasBatches"
     FROM sales_order_items i
     WHERE i.order_id = $1
     ORDER BY i.medicine_id, i.id
     FOR UPDATE OF i`,
    [orderId],
  )
  if (!items.rowCount || items.rows.some((item) => item.medicineId === null)) {
    throw new ApiError(409, 'The original order items cannot be matched to inventory for an exact cancellation.', 'ORDER_ALLOCATION_MISMATCH')
  }

  const medicineIds = [...new Set(items.rows.map((item) => item.medicineId))].sort((a, b) => a - b)
  const medicines = await client.query(
    `SELECT id::int AS id, stock FROM medicines
     WHERE id = ANY($1::bigint[])
     ORDER BY id
     FOR UPDATE`,
    [medicineIds],
  )
  if (medicines.rowCount !== medicineIds.length) {
    throw new ApiError(409, 'The original medicines cannot be locked for cancellation.', 'ORDER_ALLOCATION_MISMATCH')
  }

  const allocations = await client.query(
    `SELECT a.order_item_id::int AS "orderItemId", a.inventory_batch_id::int AS "batchId",
       a.quantity, b.medicine_id::int AS "batchMedicineId"
     FROM order_item_batch_allocations a
     JOIN sales_order_items i ON i.id = a.order_item_id
     JOIN inventory_batches b ON b.id = a.inventory_batch_id
     WHERE i.order_id = $1
     ORDER BY i.medicine_id, b.expiry_date ASC NULLS LAST, b.received_at, b.id
     FOR UPDATE OF a, b`,
    [orderId],
  )
  const quantityByItem = new Map()
  for (const allocation of allocations.rows) {
    if (allocation.batchMedicineId !== items.rows.find((item) => item.id === allocation.orderItemId)?.medicineId) {
      throw new ApiError(409, 'An order allocation points to a different medicine batch.', 'ORDER_ALLOCATION_MISMATCH')
    }
    quantityByItem.set(
      allocation.orderItemId,
      (quantityByItem.get(allocation.orderItemId) ?? 0) + allocation.quantity,
    )
  }
  if (items.rows.some((item) =>
    item.hasBatches
      ? quantityByItem.get(item.id) !== item.quantity
      : (quantityByItem.get(item.id) ?? 0) !== 0
  )) {
    throw new ApiError(409, 'The original batch allocations do not match the order quantities; no stock was restored.', 'ORDER_ALLOCATION_MISMATCH')
  }

  const quantityByMedicine = new Map()
  for (const item of items.rows) {
    quantityByMedicine.set(item.medicineId, (quantityByMedicine.get(item.medicineId) ?? 0) + item.quantity)
  }
  for (const allocation of allocations.rows) {
    await client.query(
      `UPDATE inventory_batches SET quantity_remaining = quantity_remaining + $2 WHERE id = $1`,
      [allocation.batchId, allocation.quantity],
    )
    await client.query(
      `INSERT INTO stock_movements (medicine_id, inventory_batch_id, movement_type, quantity_change, note)
       VALUES ($1, $2, 'return', $3, $4)`,
      [allocation.batchMedicineId, allocation.batchId, allocation.quantity, `Order ${orderId} cancelled: ${reason}`],
    )
  }
  for (const item of items.rows.filter((entry) => !entry.hasBatches)) {
    await client.query(
      `INSERT INTO stock_movements (medicine_id, movement_type, quantity_change, note)
       VALUES ($1, 'return', $2, $3)`,
      [item.medicineId, item.quantity, `Order ${orderId} cancelled: ${reason}`],
    )
  }
  for (const [medicineId, quantity] of quantityByMedicine) {
    const updated = await client.query(
      `UPDATE medicines SET stock = stock + $2, updated_at = now()
       WHERE id = $1 AND stock <= 2147483647 - $2
       RETURNING id`,
      [medicineId, quantity],
    )
    if (!updated.rowCount) {
      throw new ApiError(409, 'Restoring this cancellation would exceed the supported inventory quantity.', 'INVENTORY_LIMIT')
    }
  }
}

app.post('/api/me/orders/:id/cancel', requireCustomer, async (request, response, next) => {
  const id = Number(request.params.id)
  const reason = typeof request.body?.reason === 'string' ? request.body.reason.trim() : ''
  if (!Number.isSafeInteger(id) || id < 1) return response.status(400).json({ error: 'Invalid order ID.' })
  if (reason.length < 3 || reason.length > 1000) {
    return response.status(400).json({ error: 'Provide a cancellation reason between 3 and 1000 characters.' })
  }

  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const order = await client.query(
      `SELECT o.id, o.status, o.order_number AS "orderNumber", o.pharmacy_id AS "pharmacyId",
         o.payment_status AS "paymentStatus", o.total::float8 AS total
       FROM sales_orders o
       JOIN customers c ON c.id = o.customer_id
       WHERE o.id = $1 AND c.user_account_id = $2
       FOR UPDATE OF o`,
      [id, request.user.id],
    )
    if (!order.rowCount) {
      await client.query('ROLLBACK')
      return response.status(404).json({ error: 'Order was not found.' })
    }
    const current = order.rows[0]
    if (current.status === 'cancelled') {
      const previous = await client.query(
        `SELECT reason FROM customer_returns
         WHERE order_id = $1 AND request_type = 'cancellation'`,
        [id],
      )
      if (previous.rows[0]?.reason !== reason) {
        await client.query('ROLLBACK')
        return response.status(409).json({ error: 'This order has already been cancelled.' })
      }
      const replay = await client.query(`${orderSelect} WHERE o.id = $1 AND c.user_account_id = $2`, [id, request.user.id])
      await client.query('COMMIT')
      return response.json({ ...replay.rows[0], idempotentReplay: true })
    }
    if (current.status !== 'pending') {
      await client.query('ROLLBACK')
      return response.status(409).json({
        error: 'Orders can only be cancelled before the pharmacy accepts them.',
        code: 'ORDER_NOT_CANCELLABLE',
        currentStatus: current.status,
      })
    }

    await restoreCancelledOrderInventory(client, id, reason)
    const updated = await client.query(
      `UPDATE sales_orders
       SET status = 'cancelled', delivery_otp_hash = NULL,
           delivery_code_verifier = NULL, delivery_code_key_version = NULL,
           delivery_failed_attempts = 0, delivery_locked_until = NULL, updated_at = now()
       WHERE id = $1 AND status = 'pending'
       RETURNING id`,
      [id],
    )
    if (!updated.rowCount) throw new ApiError(409, 'The order changed and can no longer be cancelled.', 'ORDER_NOT_CANCELLABLE')

    const refundStatus = current.paymentStatus === 'paid' && current.total > 0
      ? 'pending_reconciliation'
      : 'not_required'
    await client.query(
      `INSERT INTO customer_returns
        (order_id, customer_user_account_id, pharmacy_id, request_type, status, reason,
         refund_amount, refund_status, decided_by_user_account_id, decided_at)
       VALUES ($1, $2, $3, 'cancellation', 'approved', $4, $5, $6, $2, now())`,
      [id, request.user.id, current.pharmacyId, reason,
        refundStatus === 'pending_reconciliation' ? current.total : 0, refundStatus],
    )
    const event = await client.query(
      `INSERT INTO order_status_events (order_id, status, actor_user_id, actor_role, actor_name, note)
       VALUES ($1, 'cancelled', $2, 'customer', $3, $4)
       RETURNING id`,
      [id, request.user.id, request.user.fullName, reason],
    )
    await createOrderNotification(client, {
      eventId: event.rows[0].id,
      orderId: id,
      orderNumber: current.orderNumber,
      pharmacyId: current.pharmacyId,
      recipientRole: 'pharmacy_owner',
      status: 'cancelled',
      note: reason,
    })
    await client.query(
      `INSERT INTO audit_events (actor, action, entity_type, entity_id, details)
       VALUES ($1, 'customer_order_cancelled', 'sales_order', $2, $3::jsonb)`,
      [request.user.email, id, JSON.stringify({
        fromStatus: 'pending',
        toStatus: 'cancelled',
        reason,
        refundStatus,
      })],
    )
    const result = await client.query(
      `${orderSelect} WHERE o.id = $1 AND c.user_account_id = $2`,
      [id, request.user.id],
    )
    await client.query('COMMIT')
    response.json(result.rows[0])
  } catch (error) {
    if (client) await rollbackTransaction(client)
    if (error?.code === '23505') {
      return response.status(409).json({ error: 'This cancellation has already been recorded.' })
    }
    next(error)
  } finally {
    client?.release()
  }
})

app.get('/api/customer/orders', requireCustomer, async (request, response, next) => {
  try {
    const result = await pool.query(
      `${orderSelect}
       WHERE c.user_account_id = $1
       ORDER BY o.created_at DESC, o.id DESC`,
      [request.user.id],
    )
    response.json(result.rows)
  } catch (error) {
    next(error)
  }
})

app.get('/api/owner/orders', requireOwner, async (request, response, next) => {
  try {
    const result = await pool.query(
      `${orderSelect} WHERE o.pharmacy_id = $1 ORDER BY o.created_at DESC, o.id DESC`,
      [request.user.pharmacyId],
    )
    response.json(result.rows)
  } catch (error) {
    next(error)
  }
})

app.post('/api/me/returns', requireCustomer, async (request, response, next) => {
  const parsed = customerReturnRequestInput(request.body)
  if (parsed.error) return response.status(400).json({ error: parsed.error })
  const orderId = request.body?.orderId
  if (!Number.isSafeInteger(orderId) || orderId < 1) {
    return response.status(400).json({ error: 'A valid order ID is required.' })
  }

  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const order = await client.query(
      `SELECT o.id, o.status, o.pharmacy_id AS "pharmacyId", c.user_account_id AS "customerUserId",
         (SELECT MAX(e.created_at) FROM order_status_events e
          WHERE e.order_id = o.id AND e.status = 'delivered') AS "deliveredAt"
       FROM sales_orders o
       JOIN customers c ON c.id = o.customer_id
       WHERE o.id = $1 AND c.user_account_id = $2
       FOR UPDATE OF o`,
      [orderId, request.user.id],
    )
    if (!order.rowCount) {
      await client.query('ROLLBACK')
      return response.status(404).json({ error: 'Order was not found.' })
    }
    if (order.rows[0].status !== 'delivered' || !order.rows[0].deliveredAt) {
      await client.query('ROLLBACK')
      return response.status(409).json({ error: 'Return requests are available only for delivered orders.' })
    }
    const deliveredMs = new Date(order.rows[0].deliveredAt).getTime()
    if (!Number.isFinite(deliveredMs) || deliveredMs < Date.now() - 24 * 60 * 60 * 1000) {
      await client.query('ROLLBACK')
      return response.status(409).json({ error: 'Return requests must be submitted within 24 hours after delivery.' })
    }

    const itemIds = parsed.value.items.map((item) => item.orderItemId)
    const orderItems = await client.query(
      `SELECT id::int AS id, quantity
       FROM sales_order_items
       WHERE order_id = $1 AND id = ANY($2::bigint[])
       ORDER BY id
       FOR UPDATE`,
      [orderId, itemIds],
    )
    if (orderItems.rowCount !== parsed.value.items.length) {
      await client.query('ROLLBACK')
      return response.status(400).json({ error: 'Select items from this order only.' })
    }
    const quantityById = new Map(orderItems.rows.map((item) => [item.id, item.quantity]))
    if (parsed.value.items.some((item) => item.quantity > quantityById.get(item.orderItemId))) {
      await client.query('ROLLBACK')
      return response.status(400).json({ error: 'Return quantities cannot exceed the quantities purchased.' })
    }

    const existing = await client.query(
      `SELECT id, status FROM customer_returns
       WHERE order_id = $1 AND request_type = 'return'
         AND status IN ('requested', 'approved')
       LIMIT 1`,
      [orderId],
    )
    if (existing.rowCount) {
      await client.query('ROLLBACK')
      return response.status(409).json({ error: 'An active return request already exists for this order.' })
    }

    const inserted = await client.query(
      `INSERT INTO customer_returns
        (order_id, customer_user_account_id, pharmacy_id, request_type, status, reason)
       VALUES ($1, $2, $3, 'return', 'requested', $4)
       RETURNING id::int AS id`,
      [orderId, request.user.id, order.rows[0].pharmacyId, parsed.value.reason],
    )
    for (const item of parsed.value.items) {
      await client.query(
        `INSERT INTO customer_return_items (return_id, order_item_id, requested_quantity)
         VALUES ($1, $2, $3)`,
        [inserted.rows[0].id, item.orderItemId, item.quantity],
      )
    }

    const owners = await client.query(
      `SELECT id FROM user_accounts
       WHERE role = 'pharmacy_owner' AND pharmacy_id = $1`,
      [order.rows[0].pharmacyId],
    )
    for (const owner of owners.rows) {
      await client.query(
        `INSERT INTO notifications
          (recipient_user_id, recipient_role, pharmacy_id, type, reference_type,
           reference_id, title, message, dedupe_key)
         VALUES ($1, 'pharmacy_owner', $2, 'order_status', 'sales_order', $3,
           'Customer return request', $4, $5)
         ON CONFLICT DO NOTHING`,
        [owner.id, order.rows[0].pharmacyId, orderId,
          `A return was requested for order ${orderId}: ${parsed.value.reason}`,
          `return-request:${inserted.rows[0].id}:${owner.id}`],
      )
    }
    await client.query(
      `INSERT INTO audit_events (actor, action, entity_type, entity_id, details)
       VALUES ($1, 'customer_return_requested', 'customer_return', $2, $3::jsonb)`,
      [request.user.email, inserted.rows[0].id, JSON.stringify({
        orderId,
        reason: parsed.value.reason,
        items: parsed.value.items,
      })],
    )
    const result = await client.query(
      `${orderSelect} WHERE o.id = $1 AND c.user_account_id = $2`,
      [orderId, request.user.id],
    )
    await client.query('COMMIT')
    response.status(201).json(result.rows[0])
  } catch (error) {
    if (client) await rollbackTransaction(client)
    if (error?.code === '23505') {
      return response.status(409).json({ error: 'An active return request already exists for this order.' })
    }
    next(error)
  } finally {
    client?.release()
  }
})

app.post('/api/owner/returns/:id/decision', requireOwner, async (request, response, next) => {
  const returnId = Number(request.params.id)
  const decision = request.body?.decision
  const decisionReason = typeof request.body?.reason === 'string' ? request.body.reason.trim() : ''
  if (!Number.isSafeInteger(returnId) || returnId < 1) return response.status(400).json({ error: 'Invalid return request ID.' })
  if (!['approved', 'rejected'].includes(decision)) {
    return response.status(400).json({ error: 'Choose approve or reject for this return request.' })
  }
  if (decisionReason.length < 3 || decisionReason.length > 1000) {
    return response.status(400).json({ error: 'Provide a decision reason between 3 and 1000 characters.' })
  }

  const dispositionValues = ['quarantine', 'damaged', 'non_returnable', 'inspected']
  const decisionItems = request.body?.items
  if (decision === 'approved' && (!Array.isArray(decisionItems) || decisionItems.length < 1 || decisionItems.length > 30)) {
    return response.status(400).json({ error: 'Record a disposition for each returned order item.' })
  }
  if (decision === 'approved' && decisionItems.some((item) =>
    !Number.isSafeInteger(item?.returnItemId) || item.returnItemId < 1 ||
    !Number.isSafeInteger(item?.receivedQuantity) || item.receivedQuantity < 0 ||
    typeof item?.disposition !== 'string' || !dispositionValues.includes(item.disposition) ||
    typeof item?.restockSellable !== 'boolean' ||
    typeof item?.lawfulRestockConfirmed !== 'boolean' ||
    (item.restockSellable && item.receivedQuantity < 1)
  )) {
    return response.status(400).json({ error: 'Return quantities, dispositions, and restock authorization must be valid.' })
  }
  if (decision === 'approved' && new Set(decisionItems.map((item) => item.returnItemId)).size !== decisionItems.length) {
    return response.status(400).json({ error: 'A returned order item can be recorded only once.' })
  }

  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const result = await client.query(
      `SELECT r.id::int AS id, r.order_id::int AS "orderId", r.status,
         r.request_type AS "requestType", r.reason, r.decision_reason AS "decisionReason",
         o.order_number AS "orderNumber",
         o.status AS "orderStatus", o.payment_status AS "paymentStatus", o.pharmacy_id AS "pharmacyId",
         c.user_account_id::int AS "customerUserId"
       FROM customer_returns r
       JOIN sales_orders o ON o.id = r.order_id
       JOIN customers c ON c.id = o.customer_id
       WHERE r.id = $1 AND r.pharmacy_id = $2
       FOR UPDATE OF r, o`,
      [returnId, request.user.pharmacyId],
    )
    if (!result.rowCount) {
      await client.query('ROLLBACK')
      return response.status(404).json({ error: 'Return request was not found for this pharmacy.' })
    }
    const current = result.rows[0]
    if (current.requestType !== 'return' || current.orderStatus !== 'delivered') {
      await client.query('ROLLBACK')
      return response.status(409).json({ error: 'Only delivered-order return requests can be reviewed here.' })
    }
    if (current.status !== 'requested') {
      if (current.status === decision && current.decisionReason === decisionReason) {
        const replay = await client.query(
          `${orderSelect} WHERE o.id = $1 AND o.pharmacy_id = $2`,
          [current.orderId, request.user.pharmacyId],
        )
        await client.query('COMMIT')
        return response.json({ ...replay.rows[0], idempotentReplay: true })
      }
      await client.query('ROLLBACK')
      return response.status(409).json({ error: 'This return request has already been decided.' })
    }

    const returnItems = await client.query(
      `SELECT ri.id::int AS "returnItemId", ri.order_item_id::int AS "orderItemId",
         ri.requested_quantity AS "requestedQuantity", i.quantity AS "orderedQuantity",
         i.medicine_id::int AS "medicineId", i.medicine_name AS "medicineName",
         i.prescription_required_at_order AS "prescriptionRequired"
       FROM customer_return_items ri
       JOIN sales_order_items i ON i.id = ri.order_item_id
       WHERE ri.return_id = $1
       ORDER BY ri.id
       FOR UPDATE OF ri, i`,
      [returnId],
    )
    if (!returnItems.rowCount) {
      await client.query('ROLLBACK')
      return response.status(409).json({ error: 'The return request has no items to review.' })
    }

    if (decision === 'approved') {
      if (decisionItems.length !== returnItems.rowCount) {
        await client.query('ROLLBACK')
        return response.status(400).json({ error: 'Provide a disposition for every requested return item.' })
      }
      const inputById = new Map(decisionItems.map((item) => [item.returnItemId, item]))
      if (returnItems.rows.some((item) => !inputById.has(item.returnItemId))) {
        await client.query('ROLLBACK')
        return response.status(400).json({ error: 'The decision includes a return item that does not belong to this request.' })
      }
      let totalReceived = 0
      for (const item of returnItems.rows) {
        const decisionItem = inputById.get(item.returnItemId)
        if (decisionItem.receivedQuantity > item.requestedQuantity) {
          await client.query('ROLLBACK')
          return response.status(400).json({ error: `Received quantity cannot exceed the request for ${item.medicineName}.` })
        }
        if (decisionItem.restockSellable &&
            (decisionItem.disposition !== 'inspected' || !decisionItem.lawfulRestockConfirmed || item.prescriptionRequired)) {
          await client.query('ROLLBACK')
          return response.status(400).json({ error: 'Sellable restock requires inspection, lawful-policy confirmation, and a non-prescription item.' })
        }
        totalReceived += decisionItem.receivedQuantity
      }
      if (totalReceived < 1) {
        await client.query('ROLLBACK')
        return response.status(400).json({ error: 'Record at least one physically received item before approving the return.' })
      }

      const medicineIds = [...new Set(returnItems.rows.filter((item) => item.medicineId !== null).map((item) => item.medicineId))].sort((a, b) => a - b)
      const medicines = await client.query(
        `SELECT id::int AS id, stock, is_active AS "isActive"
         FROM medicines WHERE id = ANY($1::bigint[]) ORDER BY id FOR UPDATE`,
        [medicineIds],
      )
      if (medicines.rowCount !== medicineIds.length) {
        await client.query('ROLLBACK')
        return response.status(409).json({ error: 'The original medicine inventory is unavailable for return tracking.' })
      }
      const medicineById = new Map(medicines.rows.map((medicine) => [medicine.id, medicine]))
      const receivedByMedicine = new Map()
      for (const item of returnItems.rows) {
        const decisionItem = inputById.get(item.returnItemId)
        if (decisionItem.receivedQuantity && item.medicineId === null) {
          await client.query('ROLLBACK')
          return response.status(409).json({ error: 'A returned product has no original medicine record for stock tracking.' })
        }
        if (decisionItem.restockSellable && !medicineById.get(item.medicineId)?.isActive) {
          await client.query('ROLLBACK')
          return response.status(409).json({ error: 'Archived medicines cannot be returned to sellable stock.' })
        }
        receivedByMedicine.set(
          item.medicineId,
          (receivedByMedicine.get(item.medicineId) ?? 0) + decisionItem.receivedQuantity,
        )
      }

      const receivedItemIds = returnItems.rows
        .filter((item) => inputById.get(item.returnItemId).receivedQuantity > 0)
        .map((item) => item.orderItemId)
      const allocations = receivedItemIds.length
        ? await client.query(
          `SELECT a.order_item_id::int AS "orderItemId", a.inventory_batch_id::int AS "batchId",
             a.quantity, b.medicine_id::int AS "medicineId", b.expiry_date::text AS "expiryDate",
             b.quantity_remaining AS "quantityRemaining", b.quantity_blocked AS "quantityBlocked",
             (b.expiry_date IS NULL OR b.expiry_date >= ${inventoryTodayExpression}) AS "isCurrentlyValid"
           FROM order_item_batch_allocations a
           JOIN inventory_batches b ON b.id = a.inventory_batch_id
           WHERE a.order_item_id = ANY($1::bigint[])
           ORDER BY a.order_item_id, b.expiry_date ASC NULLS LAST, b.received_at, b.id
           FOR UPDATE OF a, b`,
          [receivedItemIds],
        )
        : { rows: [] }
      const availableByOrderItem = new Map()
      for (const allocation of allocations.rows) {
        availableByOrderItem.set(
          allocation.orderItemId,
          (availableByOrderItem.get(allocation.orderItemId) ?? 0) + allocation.quantity,
        )
      }
      const orderItemById = new Map(returnItems.rows.map((item) => [item.orderItemId, item]))
      if (receivedItemIds.some((itemId) =>
        availableByOrderItem.get(itemId) !== orderItemById.get(itemId)?.orderedQuantity
      )) {
        await client.query('ROLLBACK')
        return response.status(409).json({ error: 'Original batch allocations are incomplete; no returned stock was changed.' })
      }

      const inventoryAuditSessionId = randomUUID()
      for (const item of returnItems.rows) {
        const decisionItem = inputById.get(item.returnItemId)
        await client.query(
          `UPDATE customer_return_items
           SET received_quantity = $2, disposition = $3, restock_sellable = $4,
               lawful_restock_confirmed = $5
           WHERE id = $1`,
          [item.returnItemId, decisionItem.receivedQuantity, decisionItem.disposition,
            decisionItem.restockSellable, decisionItem.lawfulRestockConfirmed],
        )
        let remainingToAllocate = decisionItem.receivedQuantity
        for (const allocation of allocations.rows.filter((entry) => entry.orderItemId === item.orderItemId)) {
          if (remainingToAllocate === 0) break
          const quantity = Math.min(remainingToAllocate, allocation.quantity)
          if (decisionItem.restockSellable && !allocation.isCurrentlyValid) {
            await client.query('ROLLBACK')
            return response.status(400).json({ error: 'Expired batches cannot receive sellable returns.' })
          }
          const blockedIncrease = decisionItem.restockSellable ? 0 : quantity
          const updatedBatch = await client.query(
            `UPDATE inventory_batches
             SET quantity_remaining = quantity_remaining + $2,
                 quantity_blocked = quantity_blocked + $3
             WHERE id = $1
               AND quantity_remaining <= 2147483647 - $2
               AND quantity_blocked <= 2147483647 - $3
             RETURNING quantity_remaining AS "newQuantity",
               CASE WHEN expiry_date IS NOT NULL AND expiry_date < ${inventoryTodayExpression}
                 THEN 0 ELSE (quantity_remaining - quantity_blocked)::int
               END AS "newSellableQuantity"`,
            [allocation.batchId, quantity, blockedIncrease],
          )
          if (!updatedBatch.rowCount) throw new ApiError(409, 'Returned stock exceeds the supported batch quantity.', 'INVENTORY_LIMIT')
          await client.query(
            `INSERT INTO customer_return_item_batches
              (return_item_id, inventory_batch_id, quantity, restocked_sellable)
             VALUES ($1, $2, $3, $4)`,
            [item.returnItemId, allocation.batchId, quantity, decisionItem.restockSellable],
          )
          await client.query(
            `INSERT INTO stock_movements (medicine_id, inventory_batch_id, movement_type, quantity_change, note)
             VALUES ($1, $2, 'return', $3, $4)`,
            [item.medicineId, allocation.batchId, quantity,
              `Return ${returnId}: ${decisionItem.disposition}; ${decisionItem.restockSellable ? 'inspected sellable restock' : 'held non-sellable'}; ${decisionReason}`],
          )
          const previousQuantity = allocation.quantityRemaining
          const previousSellable = allocation.isCurrentlyValid
            ? allocation.quantityRemaining - allocation.quantityBlocked
            : 0
          await client.query(
            `INSERT INTO inventory_audits
              (session_id, pharmacy_id, medicine_id, inventory_batch_id,
               system_quantity, counted_quantity, quantity_change,
               system_sellable_quantity, counted_sellable_quantity, sellable_quantity_change,
               reason, authorizer_user_id, authorizer_name)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
            [inventoryAuditSessionId, current.pharmacyId, item.medicineId, allocation.batchId,
              previousQuantity, previousQuantity + quantity, quantity,
              previousSellable, Number(updatedBatch.rows[0].newSellableQuantity),
              Number(updatedBatch.rows[0].newSellableQuantity) - previousSellable,
              `Authorized customer return ${returnId}; ${decisionItem.disposition}; ${decisionReason}`,
              request.user.id, request.user.fullName],
          )
          remainingToAllocate -= quantity
        }
        if (remainingToAllocate > 0) {
          await client.query('ROLLBACK')
          return response.status(409).json({ error: 'The received quantity could not be matched to the original batches.' })
        }
      }
      for (const [medicineId, quantity] of receivedByMedicine) {
        if (!medicineId || quantity === 0) continue
        const updatedMedicine = await client.query(
          `UPDATE medicines SET stock = stock + $2, updated_at = now()
           WHERE id = $1 AND pharmacy_id = $3 AND stock <= 2147483647 - $2
           RETURNING id`,
          [medicineId, quantity, current.pharmacyId],
        )
        if (!updatedMedicine.rowCount) throw new ApiError(409, 'Returned stock exceeds the supported medicine quantity.', 'INVENTORY_LIMIT')
      }
    }

    let refundAmount = 0
    let refundStatus = 'not_required'
    if (decision === 'approved' && current.paymentStatus === 'paid') {
      const amount = await client.query(
        `SELECT COALESCE(SUM(ROUND(i.line_total * ri.received_quantity::numeric / i.quantity, 2)), 0)::float8 AS amount
         FROM customer_return_items ri
         JOIN sales_order_items i ON i.id = ri.order_item_id
         WHERE ri.return_id = $1`,
        [returnId],
      )
      refundAmount = amount.rows[0].amount
      if (refundAmount > 0) refundStatus = 'pending_reconciliation'
    }
    await client.query(
      `UPDATE customer_returns
       SET status = $2, decision_reason = $3, refund_amount = $4,
           refund_status = $5, decided_by_user_account_id = $6,
           decided_at = now(), updated_at = now()
       WHERE id = $1`,
      [returnId, decision, decisionReason, refundAmount, refundStatus, request.user.id],
    )
    await client.query(
      `INSERT INTO notifications
        (recipient_user_id, recipient_role, pharmacy_id, type, reference_type,
         reference_id, title, message, dedupe_key)
       VALUES ($1, 'customer', $2, 'order_status', 'sales_order', $3, $4, $5, $6)
       ON CONFLICT DO NOTHING`,
      [current.customerUserId, current.pharmacyId, current.orderId,
        decision === 'approved' ? 'Return request approved' : 'Return request declined',
        decision === 'approved'
          ? `Return ${returnId} for order ${current.orderNumber} was approved. Refund status: ${refundStatus.replaceAll('_', ' ')}.`
          : `Return ${returnId} for order ${current.orderNumber} was declined: ${decisionReason}`,
        `return-decision:${returnId}:${current.customerUserId}`],
    )
    await client.query(
      `INSERT INTO audit_events (actor, action, entity_type, entity_id, details)
       VALUES ($1, $2, 'customer_return', $3, $4::jsonb)`,
      [request.user.email, `customer_return_${decision}`, returnId, JSON.stringify({
        orderId: current.orderId,
        decision,
        decisionReason,
        refundAmount,
        refundStatus,
        items: decision === 'approved' ? decisionItems : [],
      })],
    )
    const orderResult = await client.query(
      `${orderSelect} WHERE o.id = $1 AND o.pharmacy_id = $2`,
      [current.orderId, request.user.pharmacyId],
    )
    await client.query('COMMIT')
    response.json(orderResult.rows[0])
  } catch (error) {
    if (client) await rollbackTransaction(client)
    if (error?.code === '23505') {
      return response.status(409).json({ error: 'The return decision has already been recorded.' })
    }
    next(error)
  } finally {
    client?.release()
  }
})

async function getOwnerLowStock(pharmacyId) {
  const result = await pool.query(
    `SELECT m.id::int AS "medicineId", m.name, m.reorder_level AS "reorderLevel",
       ${availableStockExpression}::int AS "sellableStock"
     FROM medicines m
     WHERE m.pharmacy_id = $1 AND m.is_active
       AND (${availableStockExpression}) <= m.reorder_level
     ORDER BY ${availableStockExpression}, m.name`,
    [pharmacyId],
  )
  return {
    lowStock: result.rows.filter((item) => item.sellableStock > 0),
    outOfStock: result.rows.filter((item) => item.sellableStock === 0),
  }
}

async function getOwnerInventorySummary(pharmacyId) {
  const result = await pool.query(
    `WITH reserved_by_medicine AS (
       SELECT i.medicine_id, SUM(i.quantity)::int AS quantity
       FROM sales_order_items i
       JOIN sales_orders o ON o.id = i.order_id
       JOIN medicines m ON m.id = i.medicine_id
       WHERE o.pharmacy_id = $1 AND m.pharmacy_id = $1
         AND o.status IN ('pending', 'accepted', 'preparing', 'ready', 'out_for_delivery')
       GROUP BY i.medicine_id
     ),
     reserved_by_batch AS (
       SELECT a.inventory_batch_id, SUM(a.quantity)::int AS quantity
       FROM order_item_batch_allocations a
       JOIN sales_order_items i ON i.id = a.order_item_id
       JOIN sales_orders o ON o.id = i.order_id
       JOIN inventory_batches ib ON ib.id = a.inventory_batch_id
       JOIN medicines m ON m.id = ib.medicine_id
       WHERE o.pharmacy_id = $1 AND m.pharmacy_id = $1
         AND o.status IN ('pending', 'accepted', 'preparing', 'ready', 'out_for_delivery')
       GROUP BY a.inventory_batch_id
     ),
     medicine_inventory AS (
       SELECT m.id, m.is_active, m.price, m.reorder_level, m.stock, m.expiry_date,
         ${availableStockExpression}::int AS sellable_stock,
         COALESCE(rbm.quantity, 0)::int AS reserved_stock,
         CASE WHEN batch_state.batch_count > 0
           THEN (COALESCE(batch_state.physical_stock, 0) + COALESCE(rbm.quantity, 0))::int
           ELSE (m.stock + COALESCE(rbm.quantity, 0))::int
         END AS physical_stock,
         batch_state.batch_count
       FROM medicines m
       LEFT JOIN reserved_by_medicine rbm ON rbm.medicine_id = m.id
       LEFT JOIN LATERAL (
         SELECT COUNT(*)::int AS batch_count, COALESCE(SUM(ib.quantity_remaining), 0)::int AS physical_stock
         FROM inventory_batches ib
         WHERE ib.medicine_id = m.id
       ) batch_state ON true
       WHERE m.pharmacy_id = $1
     ),
     batch_summary AS (
       SELECT
         COALESCE(SUM(ib.purchase_price * (ib.quantity_remaining + COALESCE(rbb.quantity, 0)))
           FILTER (WHERE ib.purchase_cost_known), 0)::float8 AS "inventoryPurchaseValueKnown",
         COALESCE(SUM(ib.quantity_remaining + COALESCE(rbb.quantity, 0))
           FILTER (WHERE ib.quantity_remaining + COALESCE(rbb.quantity, 0) > 0
             AND NOT ib.purchase_cost_known), 0)::int AS "unitsWithoutKnownPurchaseCost",
         COUNT(*) FILTER (
           WHERE ib.quantity_remaining + COALESCE(rbb.quantity, 0) > 0
             AND ib.expiry_date >= ${inventoryTodayExpression}
             AND ib.expiry_date <= ${inventoryTodayExpression} + 30
         )::int AS "expiringBatches30Days",
         COUNT(DISTINCT ib.medicine_id) FILTER (
           WHERE ib.quantity_remaining + COALESCE(rbb.quantity, 0) > 0
             AND ib.expiry_date >= ${inventoryTodayExpression}
             AND ib.expiry_date <= ${inventoryTodayExpression} + 30
         )::int AS "expiringBatchMedicines",
         COUNT(DISTINCT ib.medicine_id) FILTER (
           WHERE ib.quantity_remaining + COALESCE(rbb.quantity, 0) > 0
             AND ib.expiry_date < ${inventoryTodayExpression}
         )::int AS "expiredBatchMedicines",
         COALESCE(SUM(ib.quantity_remaining + COALESCE(rbb.quantity, 0))
           FILTER (WHERE ib.quantity_remaining + COALESCE(rbb.quantity, 0) > 0
             AND ib.expiry_date < ${inventoryTodayExpression}), 0)::int AS "expiredBatchUnits"
       FROM inventory_batches ib
       JOIN medicines m ON m.id = ib.medicine_id
       LEFT JOIN reserved_by_batch rbb ON rbb.inventory_batch_id = ib.id
       WHERE m.pharmacy_id = $1
     )
     SELECT
       COUNT(id)::int AS "totalMedicines",
       COUNT(*) FILTER (WHERE is_active)::int AS "activeMedicines",
       COALESCE(SUM(physical_stock), 0)::int AS "physicalStock",
       COALESCE(SUM(reserved_stock), 0)::int AS "reservedStock",
       COALESCE(SUM(sellable_stock) FILTER (WHERE is_active), 0)::int AS "sellableUnits",
       COUNT(*) FILTER (WHERE is_active AND sellable_stock > 0
       AND sellable_stock <= reorder_level)::int AS "lowStock",
       COUNT(*) FILTER (WHERE is_active AND sellable_stock = 0)::int AS "outOfStock",
       COUNT(*) FILTER (WHERE batch_count = 0 AND stock + reserved_stock > 0
         AND expiry_date >= ${inventoryTodayExpression}
         AND expiry_date <= ${inventoryTodayExpression} + 30)::int
         + batch_summary."expiringBatchMedicines" AS "expiringMedicines",
       COUNT(*) FILTER (WHERE batch_count = 0 AND stock + reserved_stock > 0
         AND expiry_date < ${inventoryTodayExpression})::int
         + batch_summary."expiredBatchMedicines" AS "expiredMedicines",
       COALESCE(SUM(price * sellable_stock) FILTER (WHERE is_active), 0)::float8 AS "potentialSalesValue",
       batch_summary."expiredBatchUnits" + COALESCE(SUM(stock + reserved_stock)
       FILTER (WHERE batch_count = 0 AND stock + reserved_stock > 0
           AND expiry_date < ${inventoryTodayExpression}), 0)::int AS "expiredUnits",
       batch_summary."inventoryPurchaseValueKnown",
       batch_summary."unitsWithoutKnownPurchaseCost" + COALESCE(SUM(stock + reserved_stock)
       FILTER (WHERE batch_count = 0), 0)::int AS "unitsWithoutKnownPurchaseCost",
       batch_summary."expiringBatches30Days"
     FROM batch_summary
     LEFT JOIN medicine_inventory ON true
     GROUP BY batch_summary."expiringBatches30Days",
       batch_summary."expiringBatchMedicines",
       batch_summary."expiredBatchMedicines",
       batch_summary."expiredBatchUnits",
       batch_summary."inventoryPurchaseValueKnown",
       batch_summary."unitsWithoutKnownPurchaseCost"`,
    [pharmacyId],
  )
  return result.rows[0]
}

async function getOwnerExpiryData(pharmacyId) {
  const [summary, batches] = await Promise.all([
    pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE expiry_date <= ${inventoryTodayExpression} + 7)::int AS "batches7Days",
         COALESCE(SUM(sellable_quantity) FILTER (WHERE expiry_date <= ${inventoryTodayExpression} + 7), 0)::int AS "units7Days",
         COALESCE(SUM(purchase_price * sellable_quantity) FILTER (WHERE expiry_date <= ${inventoryTodayExpression} + 7), 0)::float8 AS "purchaseCostAtRisk7Days",
         COUNT(*) FILTER (WHERE expiry_date <= ${inventoryTodayExpression} + 30)::int AS "batches30Days",
         COALESCE(SUM(sellable_quantity) FILTER (WHERE expiry_date <= ${inventoryTodayExpression} + 30), 0)::int AS "units30Days",
         COALESCE(SUM(purchase_price * sellable_quantity) FILTER (WHERE expiry_date <= ${inventoryTodayExpression} + 30), 0)::float8 AS "purchaseCostAtRisk30Days",
         COUNT(*) FILTER (WHERE expiry_date <= ${inventoryTodayExpression} + 90)::int AS "batches90Days",
         COALESCE(SUM(sellable_quantity) FILTER (WHERE expiry_date <= ${inventoryTodayExpression} + 90), 0)::int AS "units90Days",
         COALESCE(SUM(purchase_price * sellable_quantity) FILTER (WHERE expiry_date <= ${inventoryTodayExpression} + 90), 0)::float8 AS "purchaseCostAtRisk90Days"
       FROM (
         SELECT ib.expiry_date, ib.purchase_price,
           (ib.quantity_remaining - ib.quantity_blocked)::bigint AS sellable_quantity
         FROM inventory_batches ib
         JOIN medicines m ON m.id = ib.medicine_id
         WHERE m.pharmacy_id = $1 AND m.is_active
           AND ib.quantity_remaining > ib.quantity_blocked
           AND ib.expiry_date >= ${inventoryTodayExpression}
           AND ib.expiry_date <= ${inventoryTodayExpression} + 90
       ) expiring`,
      [pharmacyId],
    ),
    pool.query(
      `SELECT m.id::int AS "medicineId", m.name AS "medicineName",
         ib.id::int AS "batchId", ib.batch_number AS "batchNumber",
         to_char(ib.expiry_date, 'YYYY-MM-DD') AS "expiryDate",
         (ib.expiry_date - ${inventoryTodayExpression})::int AS "daysUntilExpiry",
         (ib.quantity_remaining - ib.quantity_blocked)::int AS "sellableQuantity",
         ib.purchase_price::float8 AS "purchasePrice",
         ((ib.quantity_remaining - ib.quantity_blocked)::numeric * ib.purchase_price)::float8 AS "purchaseCostAtRisk"
       FROM inventory_batches ib
       JOIN medicines m ON m.id = ib.medicine_id
       WHERE m.pharmacy_id = $1 AND m.is_active
         AND ib.quantity_remaining > ib.quantity_blocked
         AND ib.expiry_date >= ${inventoryTodayExpression}
         AND ib.expiry_date <= ${inventoryTodayExpression} + 90
       ORDER BY ib.expiry_date, m.name, ib.id`,
      [pharmacyId],
    ),
  ])
  return { summary: summary.rows[0], batches: batches.rows }
}

async function getOwnerUnsellableBatches(pharmacyId) {
  const result = await pool.query(
    `SELECT m.id::int AS "medicineId", m.name AS "medicineName",
       ib.id::int AS "batchId", ib.batch_number AS "batchNumber",
       to_char(ib.expiry_date, 'YYYY-MM-DD') AS "expiryDate",
       (ib.expiry_date IS NOT NULL AND ib.expiry_date < ${inventoryTodayExpression}) AS "isExpired",
       CASE
         WHEN ib.expiry_date IS NOT NULL AND ib.expiry_date < ${inventoryTodayExpression}
           THEN 'expired'
         WHEN NOT m.is_active THEN 'inactive'
         ELSE 'blocked'
       END AS reason,
       CASE
         WHEN NOT m.is_active OR (
           ib.expiry_date IS NOT NULL AND ib.expiry_date < ${inventoryTodayExpression}
         ) THEN ib.quantity_remaining::int
         ELSE ib.quantity_blocked::int
       END AS "unsellableQuantity"
     FROM inventory_batches ib
     JOIN medicines m ON m.id = ib.medicine_id
     WHERE m.pharmacy_id = $1
       AND ib.quantity_remaining > 0
       AND (
         (ib.expiry_date IS NOT NULL AND ib.expiry_date < ${inventoryTodayExpression})
         OR ib.quantity_blocked > 0
         OR NOT m.is_active
       )
     ORDER BY
       CASE
         WHEN ib.expiry_date IS NOT NULL AND ib.expiry_date < ${inventoryTodayExpression} THEN 0
         WHEN NOT m.is_active THEN 1
         ELSE 2
       END,
       ib.expiry_date ASC NULLS LAST, m.name, ib.id`,
    [pharmacyId],
  )
  return result.rows
}

app.get('/api/owner/low-stock', requireOwner, async (request, response, next) => {
  try {
    response.json(await getOwnerLowStock(request.user.pharmacyId))
  } catch (error) {
    next(error)
  }
})

app.get('/api/owner/inventory/summary', requireOwner, async (request, response, next) => {
  try {
    response.set('Cache-Control', 'no-store')
    response.json(await getOwnerInventorySummary(request.user.pharmacyId))
  } catch (error) {
    next(error)
  }
})

app.get('/api/owner/expiry', requireOwner, async (request, response, next) => {
  try {
    response.json(await getOwnerExpiryData(request.user.pharmacyId))
  } catch (error) {
    next(error)
  }
})

app.get('/api/owner/dashboard', requireOwner, async (request, response, next) => {
  const range = request.query.range || 'week'
  if (!['today', 'week', 'month'].includes(range)) {
    return response.status(400).json({ error: 'Choose a valid dashboard range.' })
  }
  const days = range === 'today' ? 1 : range === 'week' ? 7 : 30

  try {
    const [summary, expiry, sales, movements, orderEvents] = await Promise.all([
      pool.query(
        `WITH medicine_stock AS (
           SELECT m.id, m.reorder_level, ${availableStockExpression}::int AS sellable_stock
           FROM medicines m
           WHERE m.pharmacy_id = $1 AND m.is_active
         )
         SELECT COUNT(*)::int AS "activeMedicines",
           COALESCE(SUM(sellable_stock), 0)::int AS "sellableUnits",
           COUNT(*) FILTER (WHERE sellable_stock > 0 AND sellable_stock <= reorder_level)::int AS "lowStock",
           COUNT(*) FILTER (WHERE sellable_stock = 0)::int AS "outOfStock",
           (SELECT COUNT(*)::int FROM sales_orders
             WHERE pharmacy_id = $1 AND status = 'pending') AS "pendingOrders",
           (SELECT COUNT(*)::int FROM sales_orders
             WHERE pharmacy_id = $1 AND order_channel = 'ONLINE'
               AND created_at >= date_trunc('day', now())) AS "todayOnlineOrders",
           (SELECT COUNT(*)::int FROM sales_orders
             WHERE pharmacy_id = $1 AND order_channel = 'ONLINE' AND status = 'pending') AS "pendingOnlineOrders",
           COALESCE((SELECT SUM(total)::float8 FROM sales_orders
             WHERE pharmacy_id = $1 AND created_at >= date_trunc('day', now())
               AND status NOT IN ('cancelled', 'declined')), 0)::float8 AS "todayGrossSales",
           (SELECT approval_status FROM pharmacies WHERE id = $1) AS "pharmacyApprovalStatus"
         FROM medicine_stock`,
        [request.user.pharmacyId],
      ),
      getOwnerExpiryData(request.user.pharmacyId),
      pool.query(
        `WITH bounds AS (
           SELECT CASE WHEN $2 = 'today' THEN date_trunc('day', now())
             ELSE date_trunc('day', now()) - (($3::int - 1) * INTERVAL '1 day') END AS starts_at,
             CASE WHEN $2 = 'today' THEN date_trunc('hour', now())
             ELSE date_trunc('day', now()) END AS ends_at,
             CASE WHEN $2 = 'today' THEN INTERVAL '1 hour'
             ELSE INTERVAL '1 day' END AS step
         ), buckets AS (
           SELECT generate_series(starts_at, ends_at, step) AS bucket
           FROM bounds
         ), gross AS (
           SELECT date_trunc(CASE WHEN $2 = 'today' THEN 'hour' ELSE 'day' END, o.created_at) AS bucket,
             SUM(o.total)::float8 AS amount
           FROM sales_orders o, bounds b
           WHERE o.pharmacy_id = $1 AND o.created_at >= b.starts_at AND o.created_at < now()
             AND o.status NOT IN ('cancelled', 'declined')
           GROUP BY 1
         ), collected AS (
           SELECT date_trunc(CASE WHEN $2 = 'today' THEN 'hour' ELSE 'day' END, p.created_at) AS bucket,
             SUM(p.amount)::float8 AS amount
           FROM payments p
           JOIN sales_orders o ON o.id = p.order_id
           CROSS JOIN bounds b
           WHERE o.pharmacy_id = $1 AND p.status = 'paid'
             AND p.created_at >= b.starts_at AND p.created_at < now()
           GROUP BY 1
         )
         SELECT b.bucket,
           CASE WHEN $2 = 'today' THEN to_char(b.bucket, 'HH24:00')
             ELSE to_char(b.bucket, 'Mon DD') END AS label,
           COALESCE(g.amount, 0)::float8 AS "grossSales",
           COALESCE(c.amount, 0)::float8 AS "collectedPayments"
         FROM buckets b
         LEFT JOIN gross g USING (bucket)
         LEFT JOIN collected c USING (bucket)
         ORDER BY b.bucket`,
        [request.user.pharmacyId, range, days],
      ),
      pool.query(
        `SELECT sm.id::int AS id, sm.movement_type AS type, sm.quantity_change AS "quantityChange",
           sm.note, sm.created_at AS "createdAt", m.id::int AS "medicineId",
           m.name AS "medicineName", m.sku
         FROM stock_movements sm
         JOIN medicines m ON m.id = sm.medicine_id
         WHERE m.pharmacy_id = $1
         ORDER BY sm.created_at DESC, sm.id DESC
         LIMIT 8`,
        [request.user.pharmacyId],
      ),
      pool.query(
        `SELECT e.id::int AS id, o.id::int AS "orderId", o.order_number AS "orderNumber",
           e.status, e.actor_name AS "actorName", e.created_at AS "createdAt", e.note
         FROM order_status_events e
         JOIN sales_orders o ON o.id = e.order_id
         WHERE o.pharmacy_id = $1
         ORDER BY e.created_at DESC, e.id DESC
         LIMIT 8`,
        [request.user.pharmacyId],
      ),
    ])

    const { pharmacyApprovalStatus, ...dashboardKpis } = summary.rows[0]
    response.json({
      range,
      kpis: { ...dashboardKpis, ...expiry.summary },
      pharmacyApprovalStatus,
      sales: sales.rows,
      recentStockMovements: movements.rows,
      recentOrderEvents: orderEvents.rows,
    })
  } catch (error) {
    next(error)
  }
})

app.get('/api/owner/alerts', requireOwner, async (request, response, next) => {
  try {
    const [stock, expiry, unsellableBatches] = await Promise.all([
      getOwnerLowStock(request.user.pharmacyId),
      getOwnerExpiryData(request.user.pharmacyId),
      getOwnerUnsellableBatches(request.user.pharmacyId),
    ])
    response.json({
      ...stock,
      expiringBatches: expiry.batches,
      unsellableBatches,
      expiryRisk: expiry.summary,
    })
  } catch (error) {
    next(error)
  }
})

async function listNotifications(request, response, next, recipientRole) {
  const owner = recipientRole === 'pharmacy_owner'
  try {
    const values = owner
      ? [request.user.id, recipientRole, request.user.pharmacyId]
      : [request.user.id, recipientRole]
    const pharmacyFilter = owner ? 'AND n.pharmacy_id = $3' : ''
    const [notifications, unreadCount] = await Promise.all([
      pool.query(
        `SELECT n.id::int AS id, n.type, n.title, n.message,
           n.reference_type AS "referenceType", n.reference_id::int AS "referenceId",
           n.is_read AS "isRead", n.created_at AS "createdAt",
           e.status AS "eventStatus", COALESCE(e.created_at, n.created_at) AS "eventTime",
           o.order_number AS "orderNumber", o.status AS "currentStatus",
           m.name AS "medicineName", m.pharmacy_id::int AS "medicinePharmacyId",
           notification_pharmacy.name AS "pharmacyName"
         FROM notifications n
         LEFT JOIN order_status_events e ON e.id = n.order_status_event_id
         LEFT JOIN sales_orders o ON o.id = n.reference_id AND n.reference_type = 'sales_order'
         LEFT JOIN medicines m ON m.id = n.reference_id AND n.reference_type = 'medicine'
         LEFT JOIN medicine_enquiries enquiry
           ON enquiry.id = n.reference_id AND n.reference_type = 'medicine_enquiry'
         LEFT JOIN pharmacies notification_pharmacy ON notification_pharmacy.id = enquiry.pharmacy_id
         WHERE n.recipient_user_id = $1 AND n.recipient_role = $2 ${pharmacyFilter}
         ORDER BY n.created_at DESC, n.id DESC
         LIMIT 100`,
        values,
      ),
      pool.query(
        `SELECT COUNT(*)::int AS count
         FROM notifications n
         WHERE n.recipient_user_id = $1 AND n.recipient_role = $2
          AND NOT n.is_read
           ${pharmacyFilter}`,
        values,
      ),
    ])
    response.set('Cache-Control', 'no-store')
    response.json({
      notifications: notifications.rows,
      unreadCount: unreadCount.rows[0].count,
    })
  } catch (error) {
    next(error)
  }
}

function publishNotificationChange(notificationId) {
  const parsedId = Number(notificationId)
  if (!Number.isSafeInteger(parsedId) || parsedId < 1) return
  void pool.query(
    `SELECT recipient_user_id::text AS "recipientUserId", recipient_role AS "recipientRole",
       pharmacy_id::text AS "pharmacyId"
     FROM notifications
     WHERE id = $1`,
    [parsedId],
  ).then(({ rows }) => {
    const notification = rows[0]
    if (!notification) return
    for (const stream of liveNotificationStreams) {
      if (stream.userId !== notification.recipientUserId || stream.role !== notification.recipientRole) continue
      if (stream.role === 'pharmacy_owner' && stream.pharmacyId !== notification.pharmacyId) continue
      if (!stream.response.destroyed && !stream.response.writableEnded) {
        stream.response.write(`event: notifications_changed\ndata: {"id":${parsedId}}\n\n`)
      }
    }
  }).catch((error) => logBackgroundFailure('notification_publish', error))
}

function openNotificationStream(request, response, recipientRole) {
  response.status(200).set({
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'Content-Type': 'text/event-stream; charset=utf-8',
    'X-Accel-Buffering': 'no',
  })
  response.flushHeaders()
  response.write('event: ready\ndata: {}\n\n')
  const stream = {
    userId: String(request.user.id),
    role: recipientRole,
    pharmacyId: recipientRole === 'pharmacy_owner' ? String(request.user.pharmacyId) : null,
    response,
  }
  const heartbeat = setInterval(() => {
    if (!response.destroyed && !response.writableEnded) response.write(': keep-alive\n\n')
  }, 25_000)
  heartbeat.unref()
  const closeStream = () => {
    clearInterval(heartbeat)
    liveNotificationStreams.delete(stream)
  }
  request.once('close', closeStream)
  response.once('close', closeStream)
  response.once('error', closeStream)
  liveNotificationStreams.add(stream)
}

function scheduleNotificationListenerReconnect() {
  if (notificationListenerReconnectTimer) return
  notificationListenerReconnectTimer = setTimeout(() => {
    notificationListenerReconnectTimer = null
    void startNotificationListener()
  }, 5_000)
  notificationListenerReconnectTimer.unref()
}

async function startNotificationListener() {
  let client
  try {
    client = await pool.connect()
    await client.query('LISTEN pharma_plus_notifications')
    notificationListenerClient = client
    const handleDisconnect = (error) => {
      if (notificationListenerClient !== client) return
      notificationListenerClient = null
      client.release(true)
      if (error) logBackgroundFailure('notification_listener_disconnect', error)
      scheduleNotificationListenerReconnect()
    }
    client.on('notification', ({ channel, payload }) => {
      if (channel === 'pharma_plus_notifications') publishNotificationChange(payload)
    })
    client.on('error', handleDisconnect)
    client.once('end', () => handleDisconnect())
  } catch (error) {
    if (client && notificationListenerClient !== client) client.release(true)
    logBackgroundFailure('notification_listener_start', error)
    scheduleNotificationListenerReconnect()
  }
}

app.get('/api/me/notifications/stream', requireCustomer, (request, response) => {
  openNotificationStream(request, response, 'customer')
})
app.get('/api/owner/notifications/stream', requireOwner, (request, response) => {
  openNotificationStream(request, response, 'pharmacy_owner')
})
app.get('/api/me/notifications', requireCustomer, (request, response, next) => {
  void listNotifications(request, response, next, 'customer')
})
app.get('/api/owner/notifications', requireOwner, (request, response, next) => {
  void listNotifications(request, response, next, 'pharmacy_owner')
})

function pushRecipientScope(request) {
  if (request.user.role === 'customer') {
    return { role: 'customer', pharmacyId: null }
  }
  if (!Number.isSafeInteger(request.user.pharmacyId) || request.user.pharmacyId < 1) {
    return null
  }
  return { role: 'pharmacy_owner', pharmacyId: request.user.pharmacyId }
}

app.post(['/api/me/push-devices', '/api/owner/push-devices'], requireAuth, async (request, response, next) => {
  const scope = pushRecipientScope(request)
  const { platform, token, deviceInstanceId } = request.body ?? {}
  const validToken = platform === 'android'
    ? typeof token === 'string' && token.length >= 20 && token.length <= 4096 && !/\s/.test(token)
    : platform === 'ios' && typeof token === 'string' && /^[a-f\d]{64}$/i.test(token)
  if (!scope || !['android', 'ios'].includes(platform) || !validToken ||
      typeof deviceInstanceId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(deviceInstanceId) ||
      Object.keys(request.body ?? {}).some((key) => !['platform', 'token', 'deviceInstanceId'].includes(key))) {
    return response.status(400).json({ error: 'Provide a valid platform, device identifier, and push token.' })
  }
  if (request.user.role !== 'customer' && request.user.role !== 'pharmacy_owner' &&
      request.user.role !== 'pharmacy_staff') {
    return response.status(403).json({ error: 'This account cannot register push notifications.' })
  }
  if (!isPushTokenEncryptionConfigured()) {
    return response.status(503).json({
      error: 'Push token registration is unavailable until token encryption is configured.',
      code: 'PUSH_TOKEN_ENCRYPTION_NOT_CONFIGURED',
    })
  }
  try {
    const encrypted = encryptPushToken(token)
    const fingerprint = createHash('sha256').update(token).digest('hex')
    const result = await pool.query(
      `INSERT INTO push_devices
         (user_account_id, recipient_role, pharmacy_id, platform, device_instance_id,
          token_fingerprint, token_ciphertext, token_nonce, token_auth_tag,
          is_active, registered_at, last_seen_at, invalidated_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, true, now(), now(), NULL, now())
       ON CONFLICT (user_account_id, device_instance_id) DO UPDATE
       SET platform = EXCLUDED.platform,
         token_fingerprint = EXCLUDED.token_fingerprint,
         token_ciphertext = EXCLUDED.token_ciphertext,
         token_nonce = EXCLUDED.token_nonce,
         token_auth_tag = EXCLUDED.token_auth_tag,
         is_active = true, last_seen_at = now(), invalidated_at = NULL, updated_at = now()
       WHERE push_devices.recipient_role = EXCLUDED.recipient_role
         AND push_devices.pharmacy_id IS NOT DISTINCT FROM EXCLUDED.pharmacy_id
       RETURNING id::text AS "deviceId"`,
      [request.user.id, scope.role, scope.pharmacyId, platform, deviceInstanceId,
        fingerprint, encrypted.ciphertext, encrypted.nonce, encrypted.authTag],
    )
    if (!result.rowCount) {
      return response.status(409).json({ error: 'The device registration does not match this account.' })
    }
    response.status(200).json({ deviceId: result.rows[0].deviceId })
  } catch (error) {
    if (error.code === '23505') {
      return response.status(409).json({ error: 'This push token is already registered to another device.' })
    }
    next(error)
  }
})

app.delete(['/api/me/push-devices/:deviceInstanceId', '/api/owner/push-devices/:deviceInstanceId'], requireAuth, async (request, response, next) => {
  const scope = pushRecipientScope(request)
  const { deviceInstanceId } = request.params
  if (!scope || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(deviceInstanceId)) {
    return response.status(400).json({ error: 'Invalid device identifier.' })
  }
  try {
    const result = await pool.query(
      `UPDATE push_devices
       SET is_active = false, invalidated_at = now(), updated_at = now()
       WHERE user_account_id = $1 AND recipient_role = $2
         AND pharmacy_id IS NOT DISTINCT FROM $3
         AND device_instance_id = $4 AND is_active
       RETURNING id`,
      [request.user.id, scope.role, scope.pharmacyId, deviceInstanceId],
    )
    response.json({ invalidated: result.rowCount > 0 })
  } catch (error) {
    next(error)
  }
})

async function markAllNotificationsRead(request, response, next, recipientRole) {
  try {
    const result = await pool.query(
      `UPDATE notifications
       SET is_read = true, read_at = COALESCE(read_at, now())
       WHERE recipient_user_id = $1 AND recipient_role = $2 AND NOT is_read
         AND ($3::bigint IS NULL OR pharmacy_id = $3)
       RETURNING id`,
      [request.user.id, recipientRole, recipientRole === 'pharmacy_owner' ? request.user.pharmacyId : null],
    )
    response.json({ updatedCount: result.rowCount })
  } catch (error) {
    next(error)
  }
}

app.patch('/api/me/notifications/read-all', requireCustomer, (request, response, next) => {
  void markAllNotificationsRead(request, response, next, 'customer')
})
app.patch('/api/owner/notifications/read-all', requireOwner, (request, response, next) => {
  void markAllNotificationsRead(request, response, next, 'pharmacy_owner')
})

async function updateNotificationReadState(request, response, next, recipientRole) {
  const id = Number(request.params.id)
  if (!Number.isSafeInteger(id) || id < 1) return response.status(400).json({ error: 'Invalid notification ID.' })
  const isRead = request.body?.isRead === undefined ? true : request.body.isRead
  if (typeof isRead !== 'boolean' ||
      Object.keys(request.body ?? {}).some((key) => key !== 'isRead')) {
    return response.status(400).json({ error: 'isRead must be a boolean.' })
  }
  try {
    const result = await pool.query(
      `UPDATE notifications
       SET is_read = $5, read_at = CASE WHEN $5 THEN COALESCE(read_at, now()) ELSE NULL END
       WHERE id = $1 AND recipient_user_id = $2 AND recipient_role = $3
         AND ($4::bigint IS NULL OR pharmacy_id = $4)
         AND is_read IS DISTINCT FROM $5
       RETURNING id::int AS id, is_read AS "isRead", read_at AS "readAt"`,
      [id, request.user.id, recipientRole, recipientRole === 'pharmacy_owner' ? request.user.pharmacyId : null, isRead],
    )
    if (!result.rowCount) {
      const existing = await pool.query(
        `SELECT id::int AS id, is_read AS "isRead", read_at AS "readAt"
         FROM notifications
         WHERE id = $1 AND recipient_user_id = $2 AND recipient_role = $3
           AND ($4::bigint IS NULL OR pharmacy_id = $4)`,
        [id, request.user.id, recipientRole, recipientRole === 'pharmacy_owner' ? request.user.pharmacyId : null],
      )
      if (!existing.rowCount) return response.status(404).json({ error: 'Notification was not found.' })
      return response.json(existing.rows[0])
    }
    response.json(result.rows[0])
  } catch (error) {
    next(error)
  }
}

app.patch('/api/me/notifications/:id', requireCustomer, (request, response, next) => {
  void updateNotificationReadState(request, response, next, 'customer')
})
app.patch('/api/owner/notifications/:id', requireOwner, (request, response, next) => {
  void updateNotificationReadState(request, response, next, 'pharmacy_owner')
})

app.get('/api/me/reminders', requireCustomer, async (request, response, next) => {
  try {
    const [reminders, stockAlerts, history] = await Promise.all([
      pool.query(
        `SELECT r.id::int AS id, r.medicine_id::int AS "medicineId", m.name AS "medicineName",
           r.pharmacy_id::int AS "pharmacyId", p.name AS "pharmacyName", r.opt_in AS "optIn",
           r.next_reminder_date::text AS "nextReminderDate", r.interval_days AS "intervalDays",
           r.last_sent_at AS "lastSentAt", r.cancelled_at AS "cancelledAt"
         FROM medicine_reminders r
         JOIN medicines m ON m.id = r.medicine_id
         JOIN pharmacies p ON p.id = r.pharmacy_id
         JOIN pharmacy_subscriptions ss
           ON ss.pharmacy_id = p.id AND ss.valid_until >= CURRENT_DATE
         WHERE r.customer_account_id = $1
         ORDER BY r.updated_at DESC, r.id DESC`,
        [request.user.id],
      ),
      pool.query(
        `SELECT s.id::int AS id, s.medicine_id::int AS "medicineId", m.name AS "medicineName",
           s.pharmacy_id::int AS "pharmacyId", p.name AS "pharmacyName", s.active,
           s.last_sent_at AS "lastSentAt", s.cancelled_at AS "cancelledAt"
         FROM stock_alert_subscriptions s
         JOIN medicines m ON m.id = s.medicine_id
         LEFT JOIN pharmacies p ON p.id = s.pharmacy_id
         LEFT JOIN pharmacy_subscriptions ss
           ON ss.pharmacy_id = p.id AND ss.valid_until >= CURRENT_DATE
         WHERE s.customer_account_id = $1
           AND ss.pharmacy_id IS NOT NULL
         ORDER BY s.updated_at DESC, s.id DESC`,
        [request.user.id],
      ),
      pool.query(
        `SELECT id::int AS id, medicine_id::int AS "medicineId", pharmacy_id::int AS "pharmacyId",
           alert_type AS "alertType", status, reason, created_at AS "createdAt"
         FROM medicine_alert_events
         WHERE customer_account_id = $1
         ORDER BY created_at DESC, id DESC
         LIMIT 100`,
        [request.user.id],
      ),
    ])
    response.json({ reminders: reminders.rows, stockAlerts: stockAlerts.rows, history: history.rows })
  } catch (error) {
    next(error)
  }
})

app.post('/api/me/reminders', requireCustomer, async (request, response, next) => {
  const medicineId = Number(request.body?.medicineId)
  const pharmacyId = request.body?.pharmacyId === undefined ? null : Number(request.body?.pharmacyId)
  const nextReminderDate = typeof request.body?.nextReminderDate === 'string'
    ? request.body.nextReminderDate
    : ''
  const intervalDays = request.body?.intervalDays === undefined ? 30 : Number(request.body?.intervalDays)
  if (!Number.isSafeInteger(medicineId) || medicineId < 1 ||
      (pharmacyId !== null && (!Number.isSafeInteger(pharmacyId) || pharmacyId < 1)) ||
      !isValidReminderDate(nextReminderDate) ||
      !Number.isSafeInteger(intervalDays) || intervalDays < 1 || intervalDays > 365) {
    return response.status(400).json({ error: 'Choose a valid medicine, reminder date today or later, and 1–365 day interval.' })
  }
  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const medicine = await client.query(
      `SELECT m.id::int AS id, m.pharmacy_id::int AS "pharmacyId"
       FROM medicines m JOIN pharmacies p ON p.id = m.pharmacy_id
       JOIN pharmacy_subscriptions ss
         ON ss.pharmacy_id = p.id AND ss.valid_until >= CURRENT_DATE
       WHERE m.id = $1 AND m.is_active AND p.approval_status = 'approved'
         AND m.customer_listing_status = 'approved'
       FOR SHARE OF p, ss`,
      [medicineId],
    )
    if (!medicine.rowCount ||
        (pharmacyId !== null && medicine.rows[0].pharmacyId !== pharmacyId)) {
      await client.query('ROLLBACK')
      return response.status(404).json({ error: 'This medicine is not available from the selected verified pharmacy.' })
    }
    const saved = await client.query(
      `INSERT INTO medicine_reminders
         (customer_account_id, medicine_id, pharmacy_id, opt_in, next_reminder_date, interval_days)
       VALUES ($1, $2, $3, true, $4, $5)
       ON CONFLICT (customer_account_id, medicine_id) DO UPDATE SET
         pharmacy_id = EXCLUDED.pharmacy_id,
         opt_in = true,
         next_reminder_date = EXCLUDED.next_reminder_date,
         interval_days = EXCLUDED.interval_days,
         cancelled_at = NULL,
         updated_at = now()
       RETURNING id::int AS id, medicine_id::int AS "medicineId",
         pharmacy_id::int AS "pharmacyId", opt_in AS "optIn",
         next_reminder_date::text AS "nextReminderDate", interval_days AS "intervalDays"`,
      [request.user.id, medicineId, pharmacyId ?? medicine.rows[0].pharmacyId, nextReminderDate, intervalDays],
    )
    await client.query('COMMIT')
    response.status(201).json(saved.rows[0])
  } catch (error) {
    if (client) await rollbackTransaction(client)
    next(error)
  } finally {
    client?.release()
  }
})

app.patch('/api/me/reminders/:id', requireCustomer, async (request, response, next) => {
  const id = Number(request.params.id)
  const optIn = request.body?.optIn
  const nextReminderDate = request.body?.nextReminderDate
  const intervalDays = request.body?.intervalDays
  if (!Number.isSafeInteger(id) || id < 1) return response.status(400).json({ error: 'Invalid reminder ID.' })
  if (optIn !== undefined && typeof optIn !== 'boolean') {
    return response.status(400).json({ error: 'optIn must be true or false.' })
  }
  if (intervalDays !== undefined &&
      (!Number.isSafeInteger(intervalDays) || intervalDays < 1 || intervalDays > 365)) {
    return response.status(400).json({ error: 'Interval must be 1–365 days.' })
  }
  if (nextReminderDate !== undefined &&
      !isValidReminderDate(nextReminderDate)) {
    return response.status(400).json({ error: 'Choose a reminder date that is today or later.' })
  }
  try {
    const result = await pool.query(
      `UPDATE medicine_reminders r
       SET opt_in = COALESCE($3, r.opt_in),
           next_reminder_date = COALESCE($4::date, r.next_reminder_date),
           interval_days = COALESCE($5, r.interval_days),
           cancelled_at = CASE WHEN $3 = false THEN now() ELSE NULL END,
           updated_at = now()
       WHERE r.id = $1
         AND r.customer_account_id = $2
       RETURNING r.id::int AS id, r.opt_in AS "optIn",
         r.next_reminder_date::text AS "nextReminderDate", r.interval_days AS "intervalDays",
         r.cancelled_at AS "cancelledAt"`,
      [id, request.user.id, optIn, nextReminderDate ?? null, intervalDays ?? null],
    )
    if (!result.rowCount) return response.status(404).json({ error: 'Reminder was not found.' })
    response.json(result.rows[0])
  } catch (error) {
    next(error)
  }
})

app.post('/api/me/stock-alerts', requireCustomer, async (request, response, next) => {
  const medicineId = Number(request.body?.medicineId)
  if (!Number.isSafeInteger(medicineId) || medicineId < 1) {
    return response.status(400).json({ error: 'Choose a valid medicine.' })
  }
  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const medicine = await client.query(
      `SELECT m.id, m.pharmacy_id AS "pharmacyId"
       FROM medicines m JOIN pharmacies p ON p.id = m.pharmacy_id
       WHERE m.id = $1 AND m.is_active AND p.approval_status = 'approved'
         AND m.customer_listing_status = 'approved'
       FOR SHARE`,
      [medicineId],
    )
    if (!medicine.rowCount) {
      await client.query('ROLLBACK')
      return response.status(404).json({ error: 'This medicine is not available from a verified pharmacy.' })
    }
    const saved = await client.query(
      `INSERT INTO stock_alert_subscriptions
         (customer_account_id, medicine_id, pharmacy_id, active)
       VALUES ($1, $2, $3, true)
       ON CONFLICT (customer_account_id, medicine_id) DO UPDATE SET
         pharmacy_id = EXCLUDED.pharmacy_id,
         active = true,
         cancelled_at = NULL,
         updated_at = now()
       RETURNING id::int AS id, medicine_id::int AS "medicineId",
         pharmacy_id::int AS "pharmacyId", active,
         last_sent_at AS "lastSentAt"`,
      [request.user.id, medicineId, medicine.rows[0].pharmacyId],
    )
    await client.query('COMMIT')
    response.status(201).json(saved.rows[0])
  } catch (error) {
    if (client) await rollbackTransaction(client)
    next(error)
  } finally {
    client?.release()
  }
})

app.patch('/api/me/stock-alerts/:id', requireCustomer, async (request, response, next) => {
  const id = Number(request.params.id)
  if (!Number.isSafeInteger(id) || id < 1) return response.status(400).json({ error: 'Invalid stock alert ID.' })
  try {
    const result = await pool.query(
      `UPDATE stock_alert_subscriptions s
       SET active = false, cancelled_at = now(), updated_at = now()
       WHERE s.id = $1
         AND s.customer_account_id = $2
       RETURNING s.id::int AS id, s.active, s.cancelled_at AS "cancelledAt"`,
      [id, request.user.id],
    )
    if (!result.rowCount) return response.status(404).json({ error: 'Stock alert was not found.' })
    response.json(result.rows[0])
  } catch (error) {
    next(error)
  }
})

async function loadPurchaseOrders(db, pharmacyId, orderIds = null) {
  const headers = await db.query(
    `SELECT po.id::int AS id, po.po_number AS "orderNumber", po.status,
       po.approval_status AS "approvalStatus", po.created_at AS "createdAt",
       po.submitted_at AS "submittedAt", po.approved_at AS "approvedAt",
       po.rejection_reason AS "rejectionReason", s.id::int AS "supplierId",
       s.name AS "supplierName", s.phone AS "supplierPhone", s.email AS "supplierEmail"
     FROM purchase_orders po
     JOIN suppliers s ON s.id = po.supplier_id AND s.pharmacy_id = po.pharmacy_id
     WHERE po.pharmacy_id = $1 AND ($2::bigint[] IS NULL OR po.id = ANY($2::bigint[]))
     ORDER BY po.created_at DESC, po.id DESC`,
    [pharmacyId, orderIds],
  )
  if (!headers.rowCount) return []
  const ids = headers.rows.map((row) => row.id)
  const [lines, receiptHeaders, receiptLines, events] = await Promise.all([
    db.query(
      `SELECT poi.id::int AS id, poi.purchase_order_id::int AS "purchaseOrderId",
         poi.medicine_id::int AS "medicineId", m.name AS "medicineName",
         poi.ordered_quantity AS "orderedQuantity", poi.received_quantity AS "receivedQuantity",
         poi.ordered_quantity - poi.received_quantity AS "remainingQuantity",
         poi.quoted_unit_cost::float8 AS "quotedUnitCost"
       FROM purchase_order_items poi
       JOIN medicines m ON m.id = poi.medicine_id AND m.pharmacy_id = poi.pharmacy_id
       WHERE poi.pharmacy_id = $1 AND poi.purchase_order_id = ANY($2::bigint[])
       ORDER BY poi.id`,
      [pharmacyId, ids],
    ),
    db.query(
      `SELECT id::int AS id, purchase_order_id::int AS "purchaseOrderId",
         receipt_number AS "receiptNumber", supplier_invoice_number AS "supplierInvoiceNumber",
         supplier_invoice_date::text AS "supplierInvoiceDate",
         supplier_invoice_total::float8 AS "supplierInvoiceTotal",
         item_subtotal::float8 AS "itemSubtotal", other_charges::float8 AS "otherCharges",
         reconciliation_variance::float8 AS "reconciliationVariance",
         reconciliation_status AS "reconciliationStatus",
         reconciliation_note AS "reconciliationNote", received_at AS "receivedAt"
       FROM purchase_order_receipts
       WHERE pharmacy_id = $1 AND purchase_order_id = ANY($2::bigint[])
       ORDER BY received_at DESC, id DESC`,
      [pharmacyId, ids],
    ),
    db.query(
      `SELECT pri.id::int AS id, pri.receipt_id::int AS "receiptId",
         pri.purchase_order_item_id::int AS "purchaseOrderItemId",
         pri.inventory_batch_id::int AS "inventoryBatchId",
         ib.batch_number AS "batchNumber", pri.quantity_received AS quantity,
         pri.unit_cost::float8 AS "unitCost", ib.expiry_date::text AS "expiryDate",
         m.name AS "medicineName"
       FROM purchase_order_receipt_items pri
       JOIN inventory_batches ib ON ib.id = pri.inventory_batch_id
       JOIN purchase_order_items poi ON poi.id = pri.purchase_order_item_id
       JOIN medicines m ON m.id = poi.medicine_id
       WHERE pri.pharmacy_id = $1 AND poi.purchase_order_id = ANY($2::bigint[])
       ORDER BY pri.id`,
      [pharmacyId, ids],
    ),
    db.query(
      `SELECT purchase_order_id::int AS "purchaseOrderId", action, details,
         created_at AS "createdAt"
       FROM purchase_order_audit_events
       WHERE pharmacy_id = $1 AND purchase_order_id = ANY($2::bigint[])
       ORDER BY created_at DESC, id DESC`,
      [pharmacyId, ids],
    ),
  ])
  const byId = new Map(headers.rows.map((header) => [
    header.id,
    { ...header, lines: [], receipts: [], events: [] },
  ]))
  for (const line of lines.rows) byId.get(line.purchaseOrderId)?.lines.push(line)
  const receiptById = new Map()
  for (const receipt of receiptHeaders.rows) {
    const order = byId.get(receipt.purchaseOrderId)
    if (!order) continue
    receipt.lines = []
    order.receipts.push(receipt)
    receiptById.set(receipt.id, receipt)
  }
  for (const line of receiptLines.rows) receiptById.get(line.receiptId)?.lines.push(line)
  for (const event of events.rows) byId.get(event.purchaseOrderId)?.events.push(event)
  return headers.rows.map((header) => byId.get(header.id))
}

app.get('/api/owner/suppliers', requireOwner, async (request, response, next) => {
  try {
    const result = await pool.query(
      `SELECT id::int AS id, name, contact_name AS "contactName", phone, email,
         address, gstin, is_active AS "isActive", created_at AS "createdAt",
         updated_at AS "updatedAt"
       FROM suppliers
       WHERE pharmacy_id = $1
       ORDER BY is_active DESC, lower(name), id`,
      [request.user.pharmacyId],
    )
    response.json(result.rows)
  } catch (error) {
    next(error)
  }
})

app.post('/api/owner/suppliers', requireOwner, async (request, response, next) => {
  const parsed = supplierInput(request.body, { allowActive: true })
  if (parsed.error) return response.status(400).json({ error: parsed.error })
  const pharmacyId = request.user.pharmacyId
  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    await client.query('SELECT id FROM pharmacies WHERE id = $1 FOR UPDATE', [pharmacyId])
    const duplicate = await client.query(
      `SELECT 1 FROM suppliers WHERE pharmacy_id = $1 AND lower(btrim(name)) = lower(btrim($2))`,
      [pharmacyId, parsed.value.name],
    )
    if (duplicate.rowCount) throw new ApiError(409, 'A supplier with this name already exists.', 'SUPPLIER_EXISTS')
    const result = await client.query(
      `INSERT INTO suppliers
         (pharmacy_id, name, contact_name, phone, email, address, gstin, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id::int AS id, name, contact_name AS "contactName", phone, email,
         address, gstin, is_active AS "isActive", created_at AS "createdAt",
         updated_at AS "updatedAt"`,
      [pharmacyId, parsed.value.name, parsed.value.contactName, parsed.value.phone,
        parsed.value.email, parsed.value.address, parsed.value.gstin, parsed.value.isActive],
    )
    await client.query('COMMIT')
    response.status(201).json(result.rows[0])
  } catch (error) {
    if (client) await rollbackTransaction(client)
    if (error instanceof ApiError) {
      return response.status(error.status).json({ error: error.message, code: error.code })
    }
    next(error)
  } finally {
    client?.release()
  }
})

app.patch('/api/owner/suppliers/:id', requireOwner, async (request, response, next) => {
  const id = Number(request.params.id)
  if (!Number.isSafeInteger(id) || id < 1) return response.status(400).json({ error: 'Invalid supplier ID.' })
  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    await client.query('SELECT id FROM pharmacies WHERE id = $1 FOR UPDATE', [request.user.pharmacyId])
    const current = await client.query(
      `SELECT id, name, contact_name AS "contactName", phone, email, address, gstin,
         is_active AS "isActive"
       FROM suppliers WHERE id = $1 AND pharmacy_id = $2 FOR UPDATE`,
      [id, request.user.pharmacyId],
    )
    if (!current.rowCount) throw new ApiError(404, 'Supplier was not found.')
    const body = request.body
    if (
      !body || typeof body !== 'object' || Array.isArray(body) ||
      Object.keys(body).some((key) => !['name', 'contactName', 'phone', 'email', 'address', 'gstin', 'isActive'].includes(key))
    ) throw new ApiError(400, 'The supplier includes unsupported fields.')
    const merged = { ...current.rows[0] }
    for (const key of ['name', 'contactName', 'phone', 'email', 'address', 'gstin', 'isActive']) {
      if (Object.hasOwn(body, key)) merged[key] = body[key]
    }
    const parsed = supplierInput(merged, { allowActive: true })
    if (parsed.error) throw new ApiError(400, parsed.error)
    const duplicate = await client.query(
      `SELECT 1 FROM suppliers
       WHERE pharmacy_id = $1 AND id <> $2 AND lower(btrim(name)) = lower(btrim($3))`,
      [request.user.pharmacyId, id, parsed.value.name],
    )
    if (duplicate.rowCount) throw new ApiError(409, 'A supplier with this name already exists.', 'SUPPLIER_EXISTS')
    const result = await client.query(
      `UPDATE suppliers SET name = $3, contact_name = $4, phone = $5, email = $6,
         address = $7, gstin = $8, is_active = $9, updated_at = now()
       WHERE id = $1 AND pharmacy_id = $2
       RETURNING id::int AS id, name, contact_name AS "contactName", phone, email,
         address, gstin, is_active AS "isActive", created_at AS "createdAt",
         updated_at AS "updatedAt"`,
      [id, request.user.pharmacyId, parsed.value.name, parsed.value.contactName,
        parsed.value.phone, parsed.value.email, parsed.value.address, parsed.value.gstin,
        parsed.value.isActive],
    )
    await client.query('COMMIT')
    response.json(result.rows[0])
  } catch (error) {
    if (client) await rollbackTransaction(client)
    if (error instanceof ApiError) {
      return response.status(error.status).json({ error: error.message, code: error.code })
    }
    next(error)
  } finally {
    client?.release()
  }
})

app.get('/api/owner/purchase-orders', requireOwner, async (request, response, next) => {
  try {
    response.json(await loadPurchaseOrders(pool, request.user.pharmacyId))
  } catch (error) {
    next(error)
  }
})

app.get('/api/owner/purchase-orders/:id', requireOwner, async (request, response, next) => {
  const id = Number(request.params.id)
  if (!Number.isSafeInteger(id) || id < 1) return response.status(400).json({ error: 'Invalid purchase order ID.' })
  try {
    const [order] = await loadPurchaseOrders(pool, request.user.pharmacyId, [id])
    if (!order) return response.status(404).json({ error: 'Purchase order was not found.' })
    response.json(order)
  } catch (error) {
    next(error)
  }
})

app.post('/api/owner/purchase-orders', requireOwner, async (request, response, next) => {
  const parsed = purchaseOrderInput(request.body)
  if (parsed.error) return response.status(400).json({ error: parsed.error })
  const pharmacyId = request.user.pharmacyId
  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const supplier = await client.query(
      `SELECT id FROM suppliers
       WHERE id = $1 AND pharmacy_id = $2 AND is_active
       FOR SHARE`,
      [parsed.value.supplierId, pharmacyId],
    )
    if (!supplier.rowCount) throw new ApiError(404, 'Active supplier was not found for this pharmacy.')
    const medicineIds = parsed.value.lines.map((line) => line.medicineId)
    const medicines = await client.query(
      `SELECT id FROM medicines
       WHERE pharmacy_id = $1 AND is_active AND id = ANY($2::bigint[])
       ORDER BY id FOR SHARE`,
      [pharmacyId, medicineIds],
    )
    if (medicines.rowCount !== medicineIds.length) {
      throw new ApiError(404, 'One or more medicines were not found in this pharmacy catalog.')
    }
    const poNumber = `PO-${Date.now().toString(36).toUpperCase()}-${randomBytes(4).toString('hex').toUpperCase()}`
    const inserted = await client.query(
      `INSERT INTO purchase_orders (pharmacy_id, supplier_id, po_number, created_by)
       VALUES ($1, $2, $3, $4) RETURNING id::int AS id`,
      [pharmacyId, parsed.value.supplierId, poNumber, request.user.id],
    )
    const orderId = inserted.rows[0].id
    for (const line of parsed.value.lines) {
      await client.query(
        `INSERT INTO purchase_order_items
           (purchase_order_id, pharmacy_id, medicine_id, ordered_quantity, quoted_unit_cost)
         VALUES ($1, $2, $3, $4, $5)`,
        [orderId, pharmacyId, line.medicineId, line.orderedQuantity, line.quotedUnitCostCents / 100],
      )
    }
    await client.query(
      `INSERT INTO purchase_order_audit_events
         (purchase_order_id, pharmacy_id, actor_user_id, action, details)
       VALUES ($1, $2, $3, 'created', $4::jsonb)`,
      [orderId, pharmacyId, request.user.id, JSON.stringify({ lineCount: parsed.value.lines.length })],
    )
    await client.query('COMMIT')
    const [order] = await loadPurchaseOrders(pool, pharmacyId, [orderId])
    response.status(201).json(order)
  } catch (error) {
    if (client) await rollbackTransaction(client)
    if (error instanceof ApiError) {
      return response.status(error.status).json({ error: error.message, code: error.code })
    }
    next(error)
  } finally {
    client?.release()
  }
})

app.patch('/api/owner/purchase-orders/:id', requireOwner, async (request, response, next) => {
  const id = Number(request.params.id)
  if (!Number.isSafeInteger(id) || id < 1) return response.status(400).json({ error: 'Invalid purchase order ID.' })
  const parsed = purchaseOrderInput(request.body)
  if (parsed.error) return response.status(400).json({ error: parsed.error })
  const pharmacyId = request.user.pharmacyId
  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const order = await client.query(
      `SELECT id FROM purchase_orders WHERE id = $1 AND pharmacy_id = $2 AND status = 'draft' FOR UPDATE`,
      [id, pharmacyId],
    )
    if (!order.rowCount) throw new ApiError(404, 'Editable draft purchase order was not found.')
    const supplier = await client.query(
      `SELECT id FROM suppliers WHERE id = $1 AND pharmacy_id = $2 AND is_active FOR SHARE`,
      [parsed.value.supplierId, pharmacyId],
    )
    if (!supplier.rowCount) throw new ApiError(404, 'Active supplier was not found for this pharmacy.')
    const medicineIds = parsed.value.lines.map((line) => line.medicineId)
    const medicines = await client.query(
      `SELECT id FROM medicines
       WHERE pharmacy_id = $1 AND is_active AND id = ANY($2::bigint[])
       ORDER BY id FOR SHARE`,
      [pharmacyId, medicineIds],
    )
    if (medicines.rowCount !== medicineIds.length) {
      throw new ApiError(404, 'One or more medicines were not found in this pharmacy catalog.')
    }
    await client.query(
      `UPDATE purchase_orders SET supplier_id = $3, updated_at = now()
       WHERE id = $1 AND pharmacy_id = $2`,
      [id, pharmacyId, parsed.value.supplierId],
    )
    await client.query('DELETE FROM purchase_order_items WHERE purchase_order_id = $1 AND pharmacy_id = $2', [id, pharmacyId])
    for (const line of parsed.value.lines) {
      await client.query(
        `INSERT INTO purchase_order_items
           (purchase_order_id, pharmacy_id, medicine_id, ordered_quantity, quoted_unit_cost)
         VALUES ($1, $2, $3, $4, $5)`,
        [id, pharmacyId, line.medicineId, line.orderedQuantity, line.quotedUnitCostCents / 100],
      )
    }
    await client.query(
      `INSERT INTO purchase_order_audit_events
         (purchase_order_id, pharmacy_id, actor_user_id, action, details)
       VALUES ($1, $2, $3, 'updated', $4::jsonb)`,
      [id, pharmacyId, request.user.id, JSON.stringify({ lineCount: parsed.value.lines.length })],
    )
    await client.query('COMMIT')
    const [updated] = await loadPurchaseOrders(pool, pharmacyId, [id])
    response.json(updated)
  } catch (error) {
    if (client) await rollbackTransaction(client)
    if (error instanceof ApiError) {
      return response.status(error.status).json({ error: error.message, code: error.code })
    }
    next(error)
  } finally {
    client?.release()
  }
})

async function transitionPurchaseOrder(request, response, next, action) {
  const id = Number(request.params.id)
  if (!Number.isSafeInteger(id) || id < 1) return response.status(400).json({ error: 'Invalid purchase order ID.' })
  const body = request.body ?? {}
  let reason = ''
  if (action === 'reject') {
    reason = typeof body.reason === 'string' ? body.reason.trim() : ''
    if (Object.keys(body).some((key) => key !== 'reason') || !reason || reason.length > 500) {
      return response.status(400).json({ error: 'A rejection reason up to 500 characters is required.' })
    }
  } else if (action === 'cancel') {
    reason = typeof body.reason === 'string' ? body.reason.trim() : ''
    if (Object.keys(body).some((key) => key !== 'reason') || reason.length > 500) {
      return response.status(400).json({ error: 'The cancellation reason must be 500 characters or fewer.' })
    }
  } else if (Object.keys(body).length) {
    return response.status(400).json({ error: 'This purchase-order action does not accept a request body.' })
  }

  const pharmacyId = request.user.pharmacyId
  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const order = await client.query(
      `SELECT id, po_number AS "orderNumber", status, approval_status AS "approvalStatus"
       FROM purchase_orders WHERE id = $1 AND pharmacy_id = $2 FOR UPDATE`,
      [id, pharmacyId],
    )
    if (!order.rowCount) throw new ApiError(404, 'Purchase order was not found.')
    const current = order.rows[0]
    let updateSql
    let values
    if (action === 'submit') {
      if (current.status !== 'draft') throw new ApiError(409, 'Only a draft purchase order can be submitted.', 'PURCHASE_ORDER_CONFLICT')
      const lineCount = await client.query(
        'SELECT count(*)::int AS count FROM purchase_order_items WHERE purchase_order_id = $1 AND pharmacy_id = $2',
        [id, pharmacyId],
      )
      if (!lineCount.rows[0].count) throw new ApiError(409, 'Add at least one line before submitting the purchase order.', 'PURCHASE_ORDER_EMPTY')
      updateSql = `UPDATE purchase_orders SET status = 'submitted', submitted_by = $3,
        submitted_at = now(), updated_at = now() WHERE id = $1 AND pharmacy_id = $2`
      values = [id, pharmacyId, request.user.id]
    } else if (action === 'approve') {
      if (current.status !== 'submitted' || current.approvalStatus !== 'pending') {
        throw new ApiError(409, 'Only a submitted purchase order awaiting approval can be approved.', 'PURCHASE_ORDER_CONFLICT')
      }
      updateSql = `UPDATE purchase_orders SET status = 'ordered', approval_status = 'approved',
        approved_by = $3, approved_at = now(), updated_at = now()
        WHERE id = $1 AND pharmacy_id = $2`
      values = [id, pharmacyId, request.user.id]
    } else if (action === 'reject') {
      if (current.status !== 'submitted' || current.approvalStatus !== 'pending') {
        throw new ApiError(409, 'Only a submitted purchase order awaiting approval can be rejected.', 'PURCHASE_ORDER_CONFLICT')
      }
      updateSql = `UPDATE purchase_orders SET status = 'cancelled', approval_status = 'rejected',
        rejection_reason = $3, updated_at = now() WHERE id = $1 AND pharmacy_id = $2`
      values = [id, pharmacyId, reason]
    } else {
      if (!['draft', 'submitted', 'ordered'].includes(current.status)) {
        throw new ApiError(409, 'This purchase order can no longer be cancelled.', 'PURCHASE_ORDER_CONFLICT')
      }
      const received = await client.query(
        `SELECT COALESCE(sum(received_quantity), 0)::int AS quantity
         FROM purchase_order_items WHERE purchase_order_id = $1 AND pharmacy_id = $2`,
        [id, pharmacyId],
      )
      if (received.rows[0].quantity > 0) {
        throw new ApiError(409, 'A purchase order with received stock cannot be cancelled.', 'PURCHASE_ORDER_RECEIVED')
      }
      updateSql = `UPDATE purchase_orders SET status = 'cancelled', rejection_reason = $3,
        updated_at = now() WHERE id = $1 AND pharmacy_id = $2`
      values = [id, pharmacyId, reason || null]
    }

    await client.query(updateSql, values)
    await client.query(
      `INSERT INTO purchase_order_audit_events
         (purchase_order_id, pharmacy_id, actor_user_id, action, details)
       VALUES ($1, $2, $3, $4, $5::jsonb)`,
      [id, pharmacyId, request.user.id, {
        submit: 'submitted',
        approve: 'approved',
        reject: 'rejected',
        cancel: 'cancelled',
      }[action],
        JSON.stringify(reason ? { reason } : {})],
    )
    await client.query('COMMIT')
    const [updated] = await loadPurchaseOrders(pool, pharmacyId, [id])
    response.json(updated)
  } catch (error) {
    if (client) await rollbackTransaction(client)
    if (error instanceof ApiError) {
      return response.status(error.status).json({ error: error.message, code: error.code })
    }
    next(error)
  } finally {
    client?.release()
  }
}

app.post('/api/owner/purchase-orders/:id/submit', requireOwner, (request, response, next) =>
  transitionPurchaseOrder(request, response, next, 'submit'))
app.post('/api/owner/purchase-orders/:id/approve', requireOwner, (request, response, next) =>
  transitionPurchaseOrder(request, response, next, 'approve'))
app.post('/api/owner/purchase-orders/:id/reject', requireOwner, (request, response, next) =>
  transitionPurchaseOrder(request, response, next, 'reject'))
app.post('/api/owner/purchase-orders/:id/cancel', requireOwner, (request, response, next) =>
  transitionPurchaseOrder(request, response, next, 'cancel'))

app.post('/api/owner/purchase-orders/:id/receive', requireOwner, async (request, response, next) => {
  const id = Number(request.params.id)
  if (!Number.isSafeInteger(id) || id < 1) return response.status(400).json({ error: 'Invalid purchase order ID.' })
  const parsed = purchaseReceiptInput(request.body)
  if (parsed.error) return response.status(400).json({ error: parsed.error })
  const pharmacyId = request.user.pharmacyId
  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const order = await client.query(
      `SELECT id, po_number AS "orderNumber", supplier_id AS "supplierId", status, approval_status AS "approvalStatus"
       FROM purchase_orders WHERE id = $1 AND pharmacy_id = $2 FOR UPDATE`,
      [id, pharmacyId],
    )
    if (!order.rowCount) throw new ApiError(404, 'Purchase order was not found.')
    if (!['ordered', 'partially_received'].includes(order.rows[0].status) ||
        order.rows[0].approvalStatus !== 'approved') {
      throw new ApiError(409, 'Only an approved and ordered purchase order can receive stock.', 'PURCHASE_ORDER_CONFLICT')
    }
    const orderLines = await client.query(
      `SELECT id::int AS id, medicine_id::int AS "medicineId",
         ordered_quantity AS "orderedQuantity", received_quantity AS "receivedQuantity"
       FROM purchase_order_items
       WHERE purchase_order_id = $1 AND pharmacy_id = $2
       ORDER BY medicine_id, id FOR UPDATE`,
      [id, pharmacyId],
    )
    if (!orderLines.rowCount) throw new ApiError(409, 'This purchase order has no lines.', 'PURCHASE_ORDER_EMPTY')
    const lineById = new Map(orderLines.rows.map((line) => [line.id, line]))
    let subtotalCents = 0
    for (const line of parsed.value.lines) {
      const orderLine = lineById.get(line.purchaseOrderItemId)
      if (!orderLine) throw new ApiError(404, 'A received line does not belong to this purchase order.')
      if (line.quantity > orderLine.orderedQuantity - orderLine.receivedQuantity) {
        throw new ApiError(409, 'Received quantity exceeds the outstanding purchase-order quantity.', 'RECEIPT_QUANTITY_EXCEEDED', {
          purchaseOrderItemId: line.purchaseOrderItemId,
          remainingQuantity: orderLine.orderedQuantity - orderLine.receivedQuantity,
        })
      }
      const lineAmountCents = line.quantity * line.unitCostCents
      if (!Number.isSafeInteger(lineAmountCents) || lineAmountCents > 999999999999) {
        throw new ApiError(400, 'A received line total exceeds the supported invoice amount.')
      }
      subtotalCents += lineAmountCents
    }
    if (subtotalCents > 999999999999) {
      throw new ApiError(400, 'The receipt subtotal exceeds the supported invoice amount.')
    }
    const varianceCents = parsed.value.invoiceTotalCents - subtotalCents - parsed.value.otherChargesCents
    if (Math.abs(varianceCents) > 999999999999) {
      throw new ApiError(400, 'Invoice reconciliation variance exceeds the supported amount.')
    }
    const medicineIds = [...new Set(parsed.value.lines.map((line) => lineById.get(line.purchaseOrderItemId).medicineId))]
    const lockedMedicines = await client.query(
      `SELECT id FROM medicines
       WHERE pharmacy_id = $1 AND id = ANY($2::bigint[])
       ORDER BY id FOR UPDATE`,
      [pharmacyId, medicineIds],
    )
    if (lockedMedicines.rowCount !== medicineIds.length) {
      throw new ApiError(409, 'A purchase-order medicine is no longer available in this pharmacy.')
    }

    const receiptNumber = `RC-${id}-${randomBytes(4).toString('hex').toUpperCase()}`
    const reconciliationStatus = Math.abs(varianceCents) <= 1 ? 'balanced' : 'variance'
    const receipt = await client.query(
      `INSERT INTO purchase_order_receipts
         (purchase_order_id, pharmacy_id, receipt_number, supplier_invoice_number,
          supplier_invoice_date, supplier_invoice_total, item_subtotal, other_charges,
          reconciliation_variance, reconciliation_status, reconciliation_note, received_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING id::int AS id`,
      [id, pharmacyId, receiptNumber, parsed.value.supplierInvoiceNumber,
        parsed.value.supplierInvoiceDate, parsed.value.invoiceTotalCents / 100,
        subtotalCents / 100, parsed.value.otherChargesCents / 100,
        varianceCents / 100, reconciliationStatus, parsed.value.reconciliationNote,
        request.user.id],
    )
    const receiptId = receipt.rows[0].id
    const auditLines = []
    for (const line of parsed.value.lines) {
      const orderLine = lineById.get(line.purchaseOrderItemId)
      const batch = await client.query(
        `INSERT INTO inventory_batches
           (medicine_id, supplier_id, batch_number, quantity_received, quantity_remaining,
            purchase_price, purchase_cost_known, expiry_date)
         VALUES ($1, $2, $3, $4, $4, $5, true, $6)
         RETURNING id::int AS id`,
        [orderLine.medicineId, order.rows[0].supplierId, line.batchNumber, line.quantity,
          line.unitCostCents / 100, line.expiryDate],
      )
      const stock = await client.query(
        `UPDATE medicines SET stock = stock + $3, updated_at = now()
         WHERE id = $1 AND pharmacy_id = $2 AND stock <= 2147483647 - $3
         RETURNING id`,
        [orderLine.medicineId, pharmacyId, line.quantity],
      )
      if (!stock.rowCount) throw new ApiError(409, 'The received quantity would exceed the medicine stock limit.', 'STOCK_LIMIT')
      await client.query(
        `UPDATE purchase_order_items SET received_quantity = received_quantity + $2
         WHERE id = $1 AND pharmacy_id = $3`,
        [line.purchaseOrderItemId, line.quantity, pharmacyId],
      )
      await client.query(
        `INSERT INTO stock_movements
           (medicine_id, inventory_batch_id, actor_user_id, movement_type, quantity_change, note)
         VALUES ($1, $2, $3, 'purchase', $4, $5)`,
        [orderLine.medicineId, batch.rows[0].id, request.user.id, line.quantity,
          `PO ${order.rows[0].orderNumber}, invoice ${parsed.value.supplierInvoiceNumber}`],
      )
      await client.query(
        `INSERT INTO purchase_order_receipt_items
           (receipt_id, purchase_order_item_id, pharmacy_id, inventory_batch_id, quantity_received, unit_cost)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [receiptId, line.purchaseOrderItemId, pharmacyId, batch.rows[0].id,
          line.quantity, line.unitCostCents / 100],
      )
      auditLines.push({
        purchaseOrderItemId: line.purchaseOrderItemId,
        medicineId: orderLine.medicineId,
        quantity: line.quantity,
        batchNumber: line.batchNumber,
        inventoryBatchId: batch.rows[0].id,
      })
    }
    const refreshedLines = await client.query(
      `SELECT ordered_quantity, received_quantity
       FROM purchase_order_items WHERE purchase_order_id = $1 AND pharmacy_id = $2`,
      [id, pharmacyId],
    )
    const isComplete = refreshedLines.rows.every((line) => line.received_quantity === line.ordered_quantity)
    const hasReceived = refreshedLines.rows.some((line) => line.received_quantity > 0)
    const nextStatus = isComplete ? 'received' : hasReceived ? 'partially_received' : 'ordered'
    await client.query(
      `UPDATE purchase_orders SET status = $3, updated_at = now()
       WHERE id = $1 AND pharmacy_id = $2`,
      [id, pharmacyId, nextStatus],
    )
    await client.query(
      `INSERT INTO purchase_order_audit_events
         (purchase_order_id, pharmacy_id, actor_user_id, action, details)
       VALUES ($1, $2, $3, 'received', $4::jsonb)`,
      [id, pharmacyId, request.user.id, JSON.stringify({
        receiptId,
        receiptNumber,
        supplierInvoiceNumber: parsed.value.supplierInvoiceNumber,
        lines: auditLines,
        invoiceVariance: varianceCents / 100,
        reconciliationStatus,
      })],
    )
    await client.query('COMMIT')
    const [updated] = await loadPurchaseOrders(pool, pharmacyId, [id])
    response.status(201).json({ order: updated, receiptId, receiptNumber })
  } catch (error) {
    if (client) await rollbackTransaction(client)
    if (error instanceof ApiError) {
      return response.status(error.status).json({ error: error.message, code: error.code, ...error.details })
    }
    if (error.code === '23505') {
      return response.status(409).json({ error: 'That batch number is already recorded for this medicine.', code: 'BATCH_EXISTS' })
    }
    next(error)
  } finally {
    client?.release()
  }
})

app.patch('/api/owner/purchase-orders/:id/receipts/:receiptId', requireOwner, async (request, response, next) => {
  const orderId = Number(request.params.id)
  const receiptId = Number(request.params.receiptId)
  if (!Number.isSafeInteger(orderId) || orderId < 1 || !Number.isSafeInteger(receiptId) || receiptId < 1) {
    return response.status(400).json({ error: 'Invalid purchase order or receipt ID.' })
  }
  const parsed = purchaseReceiptCorrectionInput(request.body)
  if (parsed.error) return response.status(400).json({ error: parsed.error })
  const pharmacyId = request.user.pharmacyId
  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const order = await client.query(
      `SELECT id, po_number AS "orderNumber", status
       FROM purchase_orders WHERE id = $1 AND pharmacy_id = $2 FOR UPDATE`,
      [orderId, pharmacyId],
    )
    if (!order.rowCount) throw new ApiError(404, 'Purchase order was not found.')
    if (!['ordered', 'partially_received', 'received'].includes(order.rows[0].status)) {
      throw new ApiError(409, 'Receipts cannot be corrected for a cancelled or unapproved purchase order.', 'PURCHASE_ORDER_CONFLICT')
    }
    const receipt = await client.query(
      `SELECT id, supplier_invoice_total::float8 AS "supplierInvoiceTotal",
         other_charges::float8 AS "otherCharges"
       FROM purchase_order_receipts
       WHERE id = $1 AND purchase_order_id = $2 AND pharmacy_id = $3
       FOR UPDATE`,
      [receiptId, orderId, pharmacyId],
    )
    if (!receipt.rowCount) throw new ApiError(404, 'Receipt was not found for this purchase order.')
    const scopedLines = await client.query(
      `SELECT pri.id::int AS id, pri.purchase_order_item_id::int AS "purchaseOrderItemId",
         pri.inventory_batch_id::int AS "inventoryBatchId", poi.medicine_id::int AS "medicineId"
       FROM purchase_order_receipt_items pri
       JOIN purchase_order_items poi
         ON poi.id = pri.purchase_order_item_id AND poi.pharmacy_id = pri.pharmacy_id
       WHERE pri.receipt_id = $1 AND pri.pharmacy_id = $2`,
      [receiptId, pharmacyId],
    )
    const correctionIds = new Set(parsed.value.lines.map((line) => line.receiptItemId))
    if (parsed.value.lines.some((line) => !scopedLines.rows.some((existing) => existing.id === line.receiptItemId))) {
      throw new ApiError(404, 'A corrected receipt line was not found in this receipt.')
    }
    const medicineIds = [...new Set(scopedLines.rows.map((line) => line.medicineId))].sort((a, b) => a - b)
    const lockedMedicines = await client.query(
      `SELECT id::int AS id, stock FROM medicines
       WHERE pharmacy_id = $1 AND id = ANY($2::bigint[])
       ORDER BY id FOR UPDATE`,
      [pharmacyId, medicineIds],
    )
    if (lockedMedicines.rowCount !== medicineIds.length) {
      throw new ApiError(409, 'A receipt medicine is no longer available in this pharmacy.')
    }
    const stockByMedicine = new Map(lockedMedicines.rows.map((medicine) => [medicine.id, medicine.stock]))
    const lockedLines = await client.query(
      `SELECT pri.id::int AS id, pri.purchase_order_item_id::int AS "purchaseOrderItemId",
         pri.inventory_batch_id::int AS "inventoryBatchId",
         pri.quantity_received AS "oldQuantity", pri.unit_cost::float8 AS "unitCost",
         poi.medicine_id::int AS "medicineId", poi.ordered_quantity AS "orderedQuantity",
         poi.received_quantity AS "orderReceivedQuantity",
         ib.quantity_received AS "batchReceivedQuantity",
         ib.quantity_remaining AS "batchRemainingQuantity"
       FROM purchase_order_receipt_items pri
       JOIN purchase_order_items poi
         ON poi.id = pri.purchase_order_item_id AND poi.pharmacy_id = pri.pharmacy_id
       JOIN inventory_batches ib ON ib.id = pri.inventory_batch_id
       WHERE pri.receipt_id = $1 AND pri.pharmacy_id = $2
       ORDER BY poi.medicine_id, pri.id
       FOR UPDATE OF pri, poi, ib`,
      [receiptId, pharmacyId],
    )
    const lineById = new Map(lockedLines.rows.map((line) => [line.id, line]))
    const correctionById = new Map(parsed.value.lines.map((line) => [line.receiptItemId, line.quantity]))
    const changes = []
    for (const receiptLineId of correctionIds) {
      const line = lineById.get(receiptLineId)
      const newQuantity = correctionById.get(receiptLineId)
      const delta = newQuantity - line.oldQuantity
      const nextOrderReceived = line.orderReceivedQuantity + delta
      if (nextOrderReceived < 0 || nextOrderReceived > line.orderedQuantity) {
        throw new ApiError(409, 'Corrected quantity would exceed the purchase-order quantity.', 'RECEIPT_QUANTITY_EXCEEDED')
      }
      if (delta < 0 && line.batchRemainingQuantity < -delta) {
        throw new ApiError(409, 'Cannot reverse stock that has already been sold or otherwise consumed.', 'RECEIPT_STOCK_CONSUMED', {
          receiptItemId: receiptLineId,
          reversibleQuantity: line.batchRemainingQuantity,
        })
      }
      const nextStock = stockByMedicine.get(line.medicineId) + delta
      if (nextStock < 0 || nextStock > 2147483647) {
        throw new ApiError(409, 'The receipt correction would exceed the medicine stock limit.', 'STOCK_LIMIT')
      }
      stockByMedicine.set(line.medicineId, nextStock)
      changes.push({ line, newQuantity, delta })
    }

    const auditLines = []
    for (const { line, newQuantity, delta } of changes) {
      if (delta !== 0) {
        await client.query(
          `UPDATE inventory_batches
           SET quantity_received = quantity_received + $2,
               quantity_remaining = quantity_remaining + $2
           WHERE id = $1`,
          [line.inventoryBatchId, delta],
        )
        await client.query(
          `UPDATE medicines SET stock = stock + $3, updated_at = now()
           WHERE id = $1 AND pharmacy_id = $2`,
          [line.medicineId, pharmacyId, delta],
        )
        await client.query(
          `INSERT INTO stock_movements
             (medicine_id, inventory_batch_id, actor_user_id, movement_type, quantity_change, note)
           VALUES ($1, $2, $3, 'adjustment', $4, $5)`,
          [line.medicineId, line.inventoryBatchId, request.user.id, delta,
            `PO ${order.rows[0].orderNumber} receipt correction: ${parsed.value.reconciliationNote}`],
        )
        await client.query(
          `UPDATE purchase_order_items SET received_quantity = received_quantity + $2
           WHERE id = $1 AND pharmacy_id = $3`,
          [line.purchaseOrderItemId, delta, pharmacyId],
        )
        await client.query(
          `UPDATE purchase_order_receipt_items SET quantity_received = $2 WHERE id = $1`,
          [line.id, newQuantity],
        )
      }
      auditLines.push({
        receiptItemId: line.id,
        purchaseOrderItemId: line.purchaseOrderItemId,
        medicineId: line.medicineId,
        oldQuantity: line.oldQuantity,
        newQuantity,
        quantityChange: delta,
      })
    }

    const subtotal = await client.query(
      `SELECT COALESCE(sum(quantity_received * unit_cost), 0)::numeric AS subtotal
       FROM purchase_order_receipt_items
       WHERE receipt_id = $1 AND pharmacy_id = $2`,
      [receiptId, pharmacyId],
    )
    if (Number(subtotal.rows[0].subtotal) > 9999999999.99) {
      throw new ApiError(400, 'Corrected receipt subtotal exceeds the supported invoice amount.')
    }
    const subtotalCents = priceToCents(subtotal.rows[0].subtotal)
    const invoiceTotalCents = parsed.value.supplierInvoiceTotalCents ??
      priceToCents(receipt.rows[0].supplierInvoiceTotal)
    const otherChargesCents = parsed.value.otherChargesCents ??
      priceToCents(receipt.rows[0].otherCharges)
    const varianceCents = invoiceTotalCents - subtotalCents - otherChargesCents
    if (Math.abs(varianceCents) > 999999999999) {
      throw new ApiError(400, 'Invoice reconciliation variance exceeds the supported amount.')
    }
    const reconciliationStatus = Math.abs(varianceCents) <= 1 ? 'balanced' : 'variance'
    await client.query(
      `UPDATE purchase_order_receipts
       SET item_subtotal = $3, supplier_invoice_total = $4, other_charges = $5,
           reconciliation_variance = $6, reconciliation_status = $7,
           reconciliation_note = $8
       WHERE id = $1 AND pharmacy_id = $2`,
      [receiptId, pharmacyId, subtotalCents / 100, invoiceTotalCents / 100,
        otherChargesCents / 100, varianceCents / 100, reconciliationStatus,
        parsed.value.reconciliationNote],
    )
    const orderLines = await client.query(
      `SELECT ordered_quantity, received_quantity
       FROM purchase_order_items WHERE purchase_order_id = $1 AND pharmacy_id = $2`,
      [orderId, pharmacyId],
    )
    const isComplete = orderLines.rows.every((line) => line.received_quantity === line.ordered_quantity)
    const hasReceived = orderLines.rows.some((line) => line.received_quantity > 0)
    const nextStatus = isComplete ? 'received' : hasReceived ? 'partially_received' : 'ordered'
    await client.query(
      `UPDATE purchase_orders SET status = $3, updated_at = now()
       WHERE id = $1 AND pharmacy_id = $2`,
      [orderId, pharmacyId, nextStatus],
    )
    await client.query(
      `INSERT INTO purchase_order_audit_events
         (purchase_order_id, pharmacy_id, actor_user_id, action, details)
       VALUES ($1, $2, $3, 'receipt_corrected', $4::jsonb)`,
      [orderId, pharmacyId, request.user.id, JSON.stringify({
        receiptId,
        lines: auditLines,
        reconciliationNote: parsed.value.reconciliationNote,
        invoiceVariance: varianceCents / 100,
      })],
    )
    await client.query('COMMIT')
    const [updated] = await loadPurchaseOrders(pool, pharmacyId, [orderId])
    response.json(updated)
  } catch (error) {
    if (client) await rollbackTransaction(client)
    if (error instanceof ApiError) {
      return response.status(error.status).json({ error: error.message, code: error.code, ...error.details })
    }
    next(error)
  } finally {
    client?.release()
  }
})

app.get('/api/owner/stock-movements', requireOwner, async (request, response, next) => {
  try {
    const result = await pool.query(
      `SELECT sm.id::int AS id, sm.movement_type AS type, sm.quantity_change AS "quantityChange",
        sm.note, sm.created_at AS "createdAt", sm.actor_user_id::int AS "actorUserId",
        actor.full_name AS "actorName", actor.email AS "actorEmail", m.id::int AS "medicineId",
        m.name AS "medicineName", m.sku
       FROM stock_movements sm
       JOIN medicines m ON m.id = sm.medicine_id
       LEFT JOIN user_accounts actor ON actor.id = sm.actor_user_id
       WHERE m.pharmacy_id = $1
       ORDER BY sm.created_at DESC, sm.id DESC
       LIMIT 100`,
      [request.user.pharmacyId],
    )
    response.json(result.rows)
  } catch (error) {
    next(error)
  }
})

async function transitionOwnerOrder(request, response, next) {
  const id = Number(request.params.id)
  const nextStatus = request.body?.status
  const expectedStatus = request.body?.expectedStatus
  const rawNote = request.body?.note
  const note = typeof rawNote === 'string' ? rawNote.trim() : ''
  if (!Number.isSafeInteger(id) || id < 1) return response.status(400).json({ error: 'Invalid order ID.' })
  if (!isOrderStatus(expectedStatus)) {
    return response.status(400).json({ error: 'A valid expectedStatus is required.' })
  }
  if (typeof rawNote !== 'undefined' && typeof rawNote !== 'string') {
    return response.status(400).json({ error: 'The transition note must be text.' })
  }
  if (note.length > 500) {
    return response.status(400).json({ error: 'The transition note must be 500 characters or fewer.' })
  }

  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const order = await client.query(
      'SELECT id, status, order_number AS "orderNumber" FROM sales_orders WHERE id = $1 AND pharmacy_id = $2 FOR UPDATE',
      [id, request.user.pharmacyId],
    )
    if (!order.rowCount) {
      await client.query('ROLLBACK')
      return response.status(404).json({ error: 'Order was not found.' })
    }
    const current = order.rows[0]
    if (current.status !== expectedStatus) {
      await client.query('ROLLBACK')
      return response.status(409).json({
        error: 'This order changed since you opened it. Refresh and try again.',
        code: 'ORDER_STATUS_CONFLICT',
        currentStatus: current.status,
      })
    }
    if (nextStatus !== 'declined') {
      const invalidPrescription = await client.query(
        `SELECT 1
         FROM sales_order_items i
         LEFT JOIN prescriptions p
           ON p.id = i.prescription_id AND p.status = 'approved'
             AND p.valid_until >= CURRENT_DATE AND p.storage_key IS NOT NULL
             AND p.document_deleted_at IS NULL
         LEFT JOIN prescription_medicines pm
           ON pm.prescription_id = i.prescription_id AND pm.medicine_id = i.medicine_id
         WHERE i.order_id = $1 AND i.prescription_required_at_order
           AND (p.id IS NULL OR pm.prescription_id IS NULL
             OR pm.approved_quantity < i.quantity OR pm.reserved_quantity < i.quantity)
         LIMIT 1`,
        [id],
      )
      if (invalidPrescription.rowCount) {
        await client.query('ROLLBACK')
        return response.status(409).json({
          error: 'This order cannot be fulfilled because its prescription is no longer approved, valid, or sufficiently authorized.',
        })
      }
    }
    if (!canTransitionOrderStatus(current.status, nextStatus)) {
      await client.query('ROLLBACK')
      return response.status(409).json({
        error: `Cannot change an order from ${current.status} to ${nextStatus}.`,
        code: 'ORDER_STATUS_CONFLICT',
        currentStatus: current.status,
      })
    }
    await client.query(
      `UPDATE sales_orders SET status = $2, updated_at = now()
       WHERE id = $1`,
      [id, nextStatus],
    )
    const statusEvent = await client.query(
      `INSERT INTO order_status_events
        (order_id, status, actor_user_id, actor_role, actor_name, note)
       VALUES ($1, $2, $3, 'pharmacy_owner', $4, $5)
       RETURNING id`,
      [id, nextStatus, request.user.id, request.user.fullName, note || null],
    )
    await createOrderNotification(client, {
      eventId: statusEvent.rows[0].id,
      orderId: id,
      orderNumber: current.orderNumber,
      pharmacyId: request.user.pharmacyId,
      recipientRole: 'customer',
      status: nextStatus,
      note: note || null,
    })
    await client.query(
      `INSERT INTO audit_events (actor, action, entity_type, entity_id, details)
       VALUES ($1, 'order_status_transition', 'sales_order', $2, $3::jsonb)`,
      [
        request.user.email,
        id,
        JSON.stringify({
          fromStatus: current.status,
          toStatus: nextStatus,
          actorUserId: request.user.id,
          actorRole: 'pharmacy_owner',
          actorName: request.user.fullName,
          note: note || null,
        }),
      ],
    )
    const updated = await client.query(`${orderSelect} WHERE o.id = $1`, [id])
    await client.query('COMMIT')
    response.json(updated.rows[0])
  } catch (error) {
    if (client) await client.query('ROLLBACK')
    next(error)
  } finally {
    client?.release()
  }
}

app.post('/api/owner/orders/:id/transition', requireOwner, transitionOwnerOrder)
app.put('/api/owner/orders/:id/status', requireOwner, transitionOwnerOrder)

async function verifyOwnerDelivery(request, response, next) {
  const id = Number(request.params.id)
  const code = typeof request.body?.code === 'string' ? request.body.code.trim() : ''
  if (!Number.isSafeInteger(id) || id < 1) return response.status(400).json({ error: 'Invalid order ID.' })

  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const result = await client.query(
      `SELECT id, status, order_number AS "orderNumber", delivery_code_verifier AS verifier,
         delivery_code_key_version AS "keyVersion",
         delivery_failed_attempts AS "failedAttempts",
         delivery_locked_until AS "lockedUntil"
       FROM sales_orders
       WHERE id = $1 AND pharmacy_id = $2
       FOR UPDATE`,
      [id, request.user.pharmacyId],
    )
    if (!result.rowCount) {
      await client.query('ROLLBACK')
      return response.status(404).json({ error: 'Order was not found.' })
    }
    const order = result.rows[0]
    if (order.status !== 'out_for_delivery') {
      await client.query('ROLLBACK')
      return response.status(409).json({
        error: 'Only orders out for delivery can be verified.',
        code: 'ORDER_STATUS_CONFLICT',
        currentStatus: order.status,
      })
    }

    if (order.lockedUntil && new Date(order.lockedUntil).getTime() > Date.now()) {
      await client.query(
        `INSERT INTO delivery_verification_attempts
           (order_id, actor_user_id, outcome, failed_attempts, locked_until)
         VALUES ($1, $2, 'locked', $3, $4)`,
        [id, request.user.id, order.failedAttempts, order.lockedUntil],
      )
      await client.query(
        `INSERT INTO audit_events (actor, action, entity_type, entity_id, details)
         VALUES ($1, 'delivery_verification_locked', 'sales_order', $2, $3::jsonb)`,
        [request.user.email, id, JSON.stringify({ actorUserId: request.user.id, failedAttempts: order.failedAttempts })],
      )
      await client.query('COMMIT')
      return response.status(429).json({
        error: 'Delivery verification is temporarily locked after too many incorrect codes.',
        code: 'DELIVERY_CODE_LOCKED',
        lockedUntil: order.lockedUntil,
      })
    }

    const expiredLock = Boolean(order.lockedUntil)
    const previousAttempts = expiredLock ? 0 : order.failedAttempts
    const valid = order.verifier && order.keyVersion &&
      verifyDeliveryCode(deliveryCodeKeyRing, id, code, order.verifier, order.keyVersion)
    if (!valid) {
      const failedAttempts = Math.min(previousAttempts + 1, 5)
      const lockedUntil = failedAttempts === 5 ? new Date(Date.now() + 10 * 60 * 1000) : null
      await client.query(
        `UPDATE sales_orders
         SET delivery_failed_attempts = $2, delivery_locked_until = $3
         WHERE id = $1`,
        [id, failedAttempts, lockedUntil],
      )
      await client.query(
        `INSERT INTO delivery_verification_attempts
           (order_id, actor_user_id, outcome, failed_attempts, locked_until)
         VALUES ($1, $2, 'failed', $3, $4)`,
        [id, request.user.id, failedAttempts, lockedUntil],
      )
      await client.query(
        `INSERT INTO audit_events (actor, action, entity_type, entity_id, details)
         VALUES ($1, 'delivery_verification_failed', 'sales_order', $2, $3::jsonb)`,
        [request.user.email, id, JSON.stringify({
          actorUserId: request.user.id,
          failedAttempts,
          locked: Boolean(lockedUntil),
        })],
      )
      await client.query('COMMIT')
      return response.status(401).json({
        error: 'The delivery code is incorrect. Ask the customer to confirm it.',
        code: 'DELIVERY_CODE_INVALID',
        attemptsRemaining: 5 - failedAttempts,
        ...(lockedUntil ? { lockedUntil } : {}),
      })
    }

    await client.query(
      `UPDATE sales_orders
       SET status = 'delivered', delivery_otp_hash = NULL,
           delivery_code_verifier = NULL, delivery_code_key_version = NULL,
           delivery_failed_attempts = 0, delivery_locked_until = NULL,
           updated_at = now()
       WHERE id = $1`,
      [id],
    )
    await client.query(
      `INSERT INTO delivery_verification_attempts
         (order_id, actor_user_id, outcome, failed_attempts)
       VALUES ($1, $2, 'verified', $3)`,
      [id, request.user.id, previousAttempts],
    )
    const deliveredEvent = await client.query(
      `INSERT INTO order_status_events
         (order_id, status, actor_user_id, actor_role, actor_name)
       VALUES ($1, 'delivered', $2, 'pharmacy_owner', $3)
       RETURNING id`,
      [id, request.user.id, request.user.fullName],
    )
    await createOrderNotification(client, {
      eventId: deliveredEvent.rows[0].id,
      orderId: id,
      orderNumber: result.rows[0].orderNumber,
      pharmacyId: request.user.pharmacyId,
      recipientRole: 'customer',
      status: 'delivered',
    })
    await client.query(
      `INSERT INTO audit_events (actor, action, entity_type, entity_id, details)
       VALUES ($1, 'delivery_verified', 'sales_order', $2, $3::jsonb)`,
      [request.user.email, id, JSON.stringify({
        fromStatus: 'out_for_delivery',
        toStatus: 'delivered',
        actorUserId: request.user.id,
        actorRole: 'pharmacy_owner',
        actorName: request.user.fullName,
        failedAttempts: previousAttempts,
      })],
    )
    const updated = await client.query(`${orderSelect} WHERE o.id = $1`, [id])
    await client.query('COMMIT')
    response.json(updated.rows[0])
  } catch (error) {
    if (client) await rollbackTransaction(client)
    next(error)
  } finally {
    client?.release()
  }
}

app.post('/api/owner/orders/:id/verify-delivery', requireOwner, verifyOwnerDelivery)

async function declineOwnerOrder(request, response, next) {
  const id = Number(request.params.id)
  const reason = typeof request.body?.reason === 'string' ? request.body.reason.trim() : ''
  if (!Number.isSafeInteger(id) || id < 1) return response.status(400).json({ error: 'Invalid order ID.' })
  if (reason.length < 3) return response.status(400).json({ error: 'Provide a decline reason with at least 3 characters.' })
  if (reason.length > 500) return response.status(400).json({ error: 'The decline reason must be 500 characters or fewer.' })

  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const order = await client.query(
      `SELECT o.id, o.status, o.order_number AS "orderNumber",
         o.payment_status AS "paymentStatus", o.total::float8 AS total,
         c.user_account_id::int AS "customerUserId"
       FROM sales_orders o
       JOIN customers c ON c.id = o.customer_id
       WHERE o.id = $1 AND o.pharmacy_id = $2
       FOR UPDATE OF o`,
      [id, request.user.pharmacyId],
    )
    if (!order.rowCount) {
      await client.query('ROLLBACK')
      return response.status(404).json({ error: 'Order was not found.' })
    }

    if (order.rows[0].status === 'declined') {
      const previousDecline = await client.query(
        `SELECT note FROM order_status_events
         WHERE order_id = $1 AND status = 'declined'
         ORDER BY id DESC
         LIMIT 1`,
        [id],
      )
      if (previousDecline.rows[0]?.note !== reason) {
        await client.query('ROLLBACK')
        return response.status(409).json({
          error: 'This order has already been declined.',
          code: 'ORDER_ALREADY_DECLINED',
        })
      }
      const replay = await client.query(
        `${orderSelect} WHERE o.id = $1 AND o.pharmacy_id = $2`,
        [id, request.user.pharmacyId],
      )
      await client.query('COMMIT')
      return response.json({ ...replay.rows[0], idempotentReplay: true })
    }

    if (order.rows[0].status !== 'pending') {
      await client.query('ROLLBACK')
      return response.status(409).json({
        error: `Only pending orders can be declined. This order is ${order.rows[0].status}.`,
        code: 'ORDER_NOT_PENDING',
        currentStatus: order.rows[0].status,
      })
    }

    const items = await client.query(
      `SELECT id::int AS id, medicine_id::int AS "medicineId", quantity
       FROM sales_order_items
       WHERE order_id = $1
       ORDER BY medicine_id NULLS FIRST, id
       FOR UPDATE`,
      [id],
    )
    if (!items.rowCount || items.rows.some((item) => item.medicineId === null)) {
      await client.query('ROLLBACK')
      return response.status(409).json({
        error: 'The original order items cannot be matched to inventory for an exact reversal.',
        code: 'ORDER_ALLOCATION_MISMATCH',
      })
    }

    const medicineIds = [...new Set(items.rows.map((item) => item.medicineId))].sort((a, b) => a - b)
    const lockedMedicines = await client.query(
      `SELECT id FROM medicines
       WHERE id = ANY($1::bigint[])
       ORDER BY id
       FOR UPDATE`,
      [medicineIds],
    )
    if (lockedMedicines.rowCount !== medicineIds.length) {
      await client.query('ROLLBACK')
      return response.status(409).json({
        error: 'The original order medicines cannot be locked for an exact stock reversal.',
        code: 'ORDER_ALLOCATION_MISMATCH',
      })
    }

    const allocations = await client.query(
      `SELECT a.order_item_id::int AS "orderItemId",
         a.inventory_batch_id::int AS "batchId",
         i.medicine_id::int AS "medicineId",
         b.medicine_id::int AS "batchMedicineId",
         a.quantity
       FROM order_item_batch_allocations a
       JOIN sales_order_items i ON i.id = a.order_item_id
       JOIN inventory_batches b ON b.id = a.inventory_batch_id
       WHERE i.order_id = $1
       ORDER BY i.medicine_id, b.expiry_date ASC NULLS LAST, b.received_at ASC, b.id ASC
       FOR UPDATE OF a, b`,
      [id],
    )
    const allocatedByItem = new Map()
    const allocatedByMedicine = new Map()
    for (const allocation of allocations.rows) {
      if (allocation.medicineId !== allocation.batchMedicineId) {
        await client.query('ROLLBACK')
        return response.status(409).json({
          error: 'An order allocation points to a different medicine batch.',
          code: 'ORDER_ALLOCATION_MISMATCH',
        })
      }
      allocatedByItem.set(
        allocation.orderItemId,
        (allocatedByItem.get(allocation.orderItemId) ?? 0) + allocation.quantity,
      )
      allocatedByMedicine.set(
        allocation.medicineId,
        (allocatedByMedicine.get(allocation.medicineId) ?? 0) + allocation.quantity,
      )
    }
    if (items.rows.some((item) => allocatedByItem.get(item.id) !== item.quantity)) {
      await client.query('ROLLBACK')
      return response.status(409).json({
        error: 'The original batch allocations do not match the order quantities; no stock was restored.',
        code: 'ORDER_ALLOCATION_MISMATCH',
      })
    }

    for (const allocation of allocations.rows) {
      const restoredBatch = await client.query(
        `UPDATE inventory_batches
         SET quantity_remaining = quantity_remaining + $2
         WHERE id = $1
         RETURNING id`,
        [allocation.batchId, allocation.quantity],
      )
      if (!restoredBatch.rowCount) throw new Error(`Original inventory batch ${allocation.batchId} was not found.`)
      await client.query(
        `INSERT INTO stock_movements
          (medicine_id, inventory_batch_id, actor_user_id, movement_type, quantity_change, note)
         VALUES ($1, $2, $3, 'return', $4, $5)`,
        [allocation.medicineId, allocation.batchId, request.user.id, allocation.quantity, `Order ${id} declined: ${reason}`],
      )
    }
    for (const [medicineId, quantity] of allocatedByMedicine) {
      const restoredMedicine = await client.query(
        `UPDATE medicines
         SET stock = stock + $2, updated_at = now()
         WHERE id = $1
         RETURNING id`,
        [medicineId, quantity],
      )
      if (!restoredMedicine.rowCount) throw new Error(`Original medicine ${medicineId} was not found.`)
    }

    const updatedOrder = await client.query(
      `UPDATE sales_orders
       SET status = 'declined', delivery_otp_hash = NULL,
           delivery_code_verifier = NULL, delivery_code_key_version = NULL,
           delivery_failed_attempts = 0, delivery_locked_until = NULL, updated_at = now()
       WHERE id = $1 AND status = 'pending'
       RETURNING id`,
      [id],
    )
    if (!updatedOrder.rowCount) {
      await client.query('ROLLBACK')
      return response.status(409).json({ error: 'The order is no longer pending.', code: 'ORDER_NOT_PENDING' })
    }
    let refundStatus = 'not_required'
    if (order.rows[0].paymentStatus === 'paid' && order.rows[0].total > 0) {
      if (!order.rows[0].customerUserId) {
        throw new ApiError(409, 'The paid order has no customer account for refund reconciliation.', 'REFUND_CUSTOMER_MISSING')
      }
      refundStatus = 'pending_reconciliation'
      await client.query(
        `INSERT INTO customer_returns
          (order_id, customer_user_account_id, pharmacy_id, request_type, status, reason,
           refund_amount, refund_status, decision_reason, decided_by_user_account_id, decided_at)
         VALUES ($1, $2, $3, 'cancellation', 'approved', $4, $5, $6, $7, $8, now())`,
        [id, order.rows[0].customerUserId, request.user.pharmacyId, reason, order.rows[0].total,
          refundStatus, 'Order declined by pharmacy.', request.user.id],
      )
    }
    const declinedEvent = await client.query(
      `INSERT INTO order_status_events
        (order_id, status, actor_user_id, actor_role, actor_name, note)
       VALUES ($1, 'declined', $2, 'pharmacy_owner', $3, $4)
       RETURNING id`,
      [id, request.user.id, request.user.fullName, reason],
    )
    await createOrderNotification(client, {
      eventId: declinedEvent.rows[0].id,
      orderId: id,
      orderNumber: order.rows[0].orderNumber,
      pharmacyId: request.user.pharmacyId,
      recipientRole: 'customer',
      status: 'declined',
      note: reason,
    })
    await client.query(
      `INSERT INTO audit_events (actor, action, entity_type, entity_id, details)
       VALUES ($1, 'order_declined', 'sales_order', $2, $3::jsonb)`,
      [
        request.user.email,
        id,
        JSON.stringify({
          fromStatus: 'pending',
          toStatus: 'declined',
          actorUserId: request.user.id,
          actorRole: 'pharmacy_owner',
          actorName: request.user.fullName,
          reason,
          refundStatus,
        }),
      ],
    )
    const result = await client.query(
      `${orderSelect} WHERE o.id = $1 AND o.pharmacy_id = $2`,
      [id, request.user.pharmacyId],
    )
    await client.query('COMMIT')
    response.json(result.rows[0])
  } catch (error) {
    if (client) await client.query('ROLLBACK')
    next(error)
  } finally {
    client?.release()
  }
}

app.post('/api/owner/orders/:id/decline', requireOwner, declineOwnerOrder)

app.get('/api/catalog/medicines/:id/reviews', async (request, response, next) => {
  const medicineId = Number(request.params.id)
  if (!Number.isSafeInteger(medicineId) || medicineId < 1) return response.status(400).json({ error: 'Invalid medicine ID.' })
  try {
    const result = await pool.query(
      `SELECT r.id::int AS id, r.rating, r.comment, r.created_at AS "createdAt",
         c.full_name AS "customerName", true AS "verifiedPurchase"
       FROM product_reviews r
       JOIN customers c ON c.id = r.customer_id
       JOIN medicines m ON m.id = r.medicine_id
       JOIN pharmacy_subscriptions ss
         ON ss.pharmacy_id = m.pharmacy_id AND ss.valid_until >= CURRENT_DATE
       WHERE r.medicine_id = $1 AND m.customer_listing_status = 'approved'
         AND EXISTS (
           SELECT 1 FROM sales_orders o
           WHERE o.id = r.order_id AND o.customer_id = r.customer_id AND o.status = 'delivered'
             AND EXISTS (
               SELECT 1 FROM sales_order_items i
               WHERE i.order_id = o.id AND i.medicine_id = r.medicine_id
             )
         )
       ORDER BY r.created_at DESC, r.id DESC
       LIMIT 50`,
      [medicineId],
    )
    const summary = await pool.query(
      `SELECT COALESCE(SUM(rating * review_count)::float8 / NULLIF(SUM(review_count), 0), 0)::float8 AS rating,
         COALESCE(SUM(review_count), 0)::int AS "reviewCount",
         COALESCE(jsonb_object_agg(rating::text, review_count), '{}'::jsonb) AS "ratingDistribution"
       FROM (
         SELECT r.rating, COUNT(*)::int AS review_count
         FROM product_reviews r
         JOIN medicines m ON m.id = r.medicine_id
         JOIN pharmacy_subscriptions ss
           ON ss.pharmacy_id = m.pharmacy_id AND ss.valid_until >= CURRENT_DATE
         WHERE r.medicine_id = $1 AND m.customer_listing_status = 'approved'
           AND EXISTS (
             SELECT 1 FROM sales_orders o
             WHERE o.id = r.order_id AND o.customer_id = r.customer_id AND o.status = 'delivered'
               AND EXISTS (
                 SELECT 1 FROM sales_order_items i
                 WHERE i.order_id = o.id AND i.medicine_id = r.medicine_id
               )
           )
         GROUP BY r.rating
       ) distribution`,
      [medicineId],
    )
    response.json({ reviews: result.rows, ...summary.rows[0] })
  } catch (error) {
    next(error)
  }
})

app.get('/api/customer/medicines/:id/review-eligibility', requireCustomer, async (request, response, next) => {
  const medicineId = Number(request.params.id)
  if (!Number.isSafeInteger(medicineId) || medicineId < 1) return response.status(400).json({ error: 'Invalid medicine ID.' })
  try {
    const result = await pool.query(
      `SELECT EXISTS (
           SELECT 1 FROM medicines
           WHERE id = $2 AND customer_listing_status = 'approved'
         ) AS "medicineExists",
         EXISTS (
           SELECT 1
           FROM customers c
           JOIN sales_orders o ON o.customer_id = c.id AND o.status = 'delivered'
           JOIN sales_order_items i ON i.order_id = o.id AND i.medicine_id = $2
           JOIN medicines m ON m.id = i.medicine_id AND m.customer_listing_status = 'approved'
           WHERE c.user_account_id = $1
         ) AS eligible,
         (
           SELECT json_build_object(
             'id', r.id::int,
             'orderId', r.order_id::int,
             'rating', r.rating,
             'comment', r.comment
           )
           FROM product_reviews r
           JOIN customers c ON c.id = r.customer_id
           WHERE c.user_account_id = $1 AND r.medicine_id = $2
         ) AS review`,
      [request.user.id, medicineId],
    )
    const eligibility = result.rows[0]
    if (!eligibility.medicineExists) return response.status(404).json({ error: 'Medicine was not found.' })
    response.json({ eligible: eligibility.eligible, review: eligibility.review })
  } catch (error) {
    next(error)
  }
})

app.post('/api/customer/medicines/:id/reviews', requireCustomer, async (request, response, next) => {
  const medicineId = Number(request.params.id)
  const rating = request.body?.rating
  const rawComment = request.body?.comment
  const comment = typeof rawComment === 'string' ? rawComment.trim() : ''
  if (!Number.isSafeInteger(medicineId) || medicineId < 1) return response.status(400).json({ error: 'Invalid medicine ID.' })
  if (typeof rawComment !== 'undefined' && typeof rawComment !== 'string') {
    return response.status(400).json({ error: 'The review comment must be text.' })
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5 || Array.from(comment).length > 500) {
    return response.status(400).json({ error: 'Choose a 1–5 star rating and keep comments under 500 characters.' })
  }
  try {
    const eligible = await pool.query(
      `SELECT c.id::int AS "customerId", o.id::int AS "orderId"
       FROM customers c
       JOIN sales_orders o ON o.customer_id = c.id AND o.status = 'delivered'
       JOIN sales_order_items i ON i.order_id = o.id AND i.medicine_id = $2
       WHERE c.user_account_id = $1
       ORDER BY o.created_at DESC, o.id DESC
       LIMIT 1`,
      [request.user.id, medicineId],
    )
    if (!eligible.rowCount) {
      const medicine = await pool.query(
        `SELECT 1 FROM medicines WHERE id = $1 AND customer_listing_status = 'approved'`,
        [medicineId],
      )
      if (!medicine.rowCount) return response.status(404).json({ error: 'Medicine was not found.' })
      return response.status(403).json({ error: 'Product reviews are available after your order containing this medicine is delivered.' })
    }
    const result = await pool.query(
      `INSERT INTO product_reviews (medicine_id, customer_id, order_id, rating, comment)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (medicine_id, customer_id) DO UPDATE SET
         order_id = EXCLUDED.order_id, rating = EXCLUDED.rating,
         comment = EXCLUDED.comment, updated_at = now()
       RETURNING id::int AS id, order_id::int AS "orderId", rating, comment,
         created_at AS "createdAt", updated_at AS "updatedAt"`,
      [medicineId, eligible.rows[0].customerId, eligible.rows[0].orderId, rating, comment],
    )
    response.status(201).json(result.rows[0])
  } catch (error) {
    next(error)
  }
})

async function purgeExpiredPrescriptionFiles() {
  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN')
    const expired = await client.query(
      `SELECT id, storage_key, storage_provider
       FROM prescriptions
       WHERE storage_key IS NOT NULL AND retention_until <= CURRENT_DATE
       ORDER BY retention_until, id
       LIMIT 50
       FOR UPDATE SKIP LOCKED`,
    )
    for (const prescription of expired.rows) {
      try {
        if (prescription.storage_provider === 's3') {
          if (!objectStorage) throw new ApiError(503, 'Prescription storage is not available.', 'OBJECT_STORAGE_UNAVAILABLE')
          await objectStorage.delete(prescription.storage_key)
        } else {
          await unlink(await ensurePrivatePrescriptionStorage(prescription.storage_key))
        }
      } catch (error) {
        if (error.code !== 'ENOENT') throw error
      }
      await client.query(
        `UPDATE prescriptions
         SET storage_key = NULL, file_sha256 = NULL, original_filename = 'deleted',
             document_deleted_at = now()
         WHERE id = $1`,
        [prescription.id],
      )
      await client.query(
        `INSERT INTO audit_events (actor, action, entity_type, entity_id, details)
         VALUES ('system', 'prescription_document_deleted', 'prescription', $1, $2)`,
        [prescription.id, JSON.stringify({ retentionPolicy: '30 days after prescription expiry or final decision' })],
      )
    }
    await client.query('COMMIT')
  } catch (error) {
    if (client) await client.query('ROLLBACK')
    throw error
  } finally {
    client?.release()
  }
}

app.use((error, request, response, _next) => {
  logApiFailure('route_handler', request, error)
  if (error instanceof multer.MulterError) {
    const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400
    return response.status(status).json({
      error: error.code === 'LIMIT_FILE_SIZE'
        ? 'Prescription files must be 5 MB or smaller.'
        : 'Upload one prescription file with a valid medicine list.',
    })
  }
  if (error.type === 'entity.too.large') {
    return response.status(413).json({ error: 'Product images must be 5 MB or smaller.' })
  }
  if (error.status === 404) {
    return response.status(404).json({ error: 'The requested product image was not found.' })
  }
  if (error.name === 'NoSuchKey' || error.name === 'NotFound' ||
      error.$metadata?.httpStatusCode === 404) {
    return response.status(404).json({ error: 'The requested stored file was not found.' })
  }
  if (error.code === '23505') {
    return response.status(409).json({ error: 'That SKU or category already exists.' })
  }
  const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 600 ? error.status : 500
  response.status(status).json({
    error: status === 500
      ? 'The request could not be completed. Check the API logs for details.'
      : error.message,
    requestId: request.requestId,
  })
})

const distPath = fileURLToPath(new URL('../dist/', import.meta.url))
app.use('/api', (_request, response) => {
  response.status(404).json({ error: 'API endpoint not found.' })
})
app.use(express.static(distPath, {
  setHeaders(response, assetPath) {
    const relativeAssetPath = relative(distPath, assetPath)
    if (relativeAssetPath === 'index.html') {
      response.setHeader('Cache-Control', 'no-store')
    } else if (
      relativeAssetPath.startsWith(`assets${sep}`) &&
      /-[A-Za-z0-9_-]{8,}\.(?:css|js)$/.test(relativeAssetPath)
    ) {
      response.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
    } else {
      response.setHeader('Cache-Control', 'no-cache')
    }
  },
}))
app.get(/.*/, (_request, response, next) => {
  response.sendFile(
    fileURLToPath(new URL('../dist/index.html', import.meta.url)),
    { headers: { 'Cache-Control': 'no-store' } },
    (error) => {
      if (error) next()
    },
  )
})

async function prepareDeliveryCodes() {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const activeOrders = await client.query(
      `SELECT id::int AS id
       FROM sales_orders
       WHERE status NOT IN ('delivered', 'declined', 'cancelled')
         AND (delivery_code_verifier IS NULL OR delivery_code_key_version IS NULL)
       ORDER BY id
       FOR UPDATE`,
    )
    for (const { id } of activeOrders.rows) {
      const code = deriveDeliveryCode(deliveryCodeKeyRing, id)
      await client.query(
        `UPDATE sales_orders
         SET delivery_code_verifier = $2, delivery_code_key_version = $3
         WHERE id = $1`,
        [id, createDeliveryCodeVerifier(deliveryCodeKeyRing, id, code), deliveryCodeKeyRing.currentVersion],
      )
    }
    await client.query(
      `UPDATE sales_orders
       SET delivery_otp_hash = NULL
       WHERE delivery_otp_hash IS NOT NULL`,
    )
    const storedVersions = await client.query(
      `SELECT DISTINCT delivery_code_key_version AS version
       FROM sales_orders
       WHERE status NOT IN ('delivered', 'declined', 'cancelled')
         AND delivery_code_key_version IS NOT NULL`,
    )
    for (const { version } of storedVersions.rows) {
      if (!deliveryCodeKeyRing.keys.has(version)) {
        throw new Error(`DELIVERY_CODE_PREVIOUS_KEYS must retain key version "${version}" for active orders.`)
      }
    }
    await client.query('COMMIT')
  } catch (error) {
    await rollbackTransaction(client)
    throw error
  } finally {
    client.release()
  }
}

logTestStartup('route registration complete')
let stopPushDeliveryWorker = () => {}
try {
  logTestStartup('checking disposable database identity')
  if (process.env.PHARMA_TEST_EXPECTED_DATABASE || process.env.PHARMA_TEST_RUN_ID) {
    await assertTestDatabaseIdentity(
      pool,
      process.env.PHARMA_TEST_EXPECTED_DATABASE,
      process.env.PHARMA_TEST_RUN_ID,
    )
  }
  logTestStartup('database identity confirmed')
  logTestStartup('checking runtime database identity')
  await assertRuntimeDatabaseIdentity(pool)
  logTestStartup('runtime database identity confirmed')
  logTestStartup('checking object storage readiness')
  if (objectStorage) await objectStorage.checkReady()
  logTestStartup('object storage readiness confirmed')
  logTestStartup('checking database connectivity')
  await pool.query('SELECT 1')
  logTestStartup('database connectivity confirmed')
  try {
    await assertDatabaseSchemaReady(pool)
    databaseSchemaReadyAtStartup = true
  } catch (error) {
    if (!(error instanceof DatabaseSchemaNotReadyError)) throw error
    logBackgroundFailure('database_schema_compatibility', error)
  }

  if (databaseSchemaReadyAtStartup) {
    logTestStartup('initializing admin account')
    await ensureAdminAccount()
    logTestStartup('admin initialization complete')
    await startNotificationListener()
    stopPushDeliveryWorker = startPushDeliveryWorker(pool)
    void purgeExpiredPrescriptionFiles().catch((error) => logBackgroundFailure('prescription_retention', error))
    const retentionTimer = setInterval(
      () => void purgeExpiredPrescriptionFiles().catch((error) => logBackgroundFailure('prescription_retention', error)),
      60 * 60 * 1000,
    )
    retentionTimer.unref()
    logTestStartup('preparing delivery codes')
    await prepareDeliveryCodes()
    logTestStartup('delivery-code preparation complete')
    const reminderTimer = setInterval(
      () => void processMedicineAlerts(pool, availableStockExpression)
        .catch((error) => logBackgroundFailure('medicine_alerts', error)),
      60 * 1000,
    )
    reminderTimer.unref()
  } else {
    console.error('Database-dependent API routes and background workers are disabled until migrations are applied and the API is restarted.')
  }

  const httpServer = app.listen(port, apiBindHost, () => {
    console.log(`Pharma Plus API listening on http://${apiBindHost}:${port}`)
    logTestStartup('HTTP listener ready')
  })
  let shuttingDown = false
  const shutdown = (signal) => {
    if (shuttingDown) return
    shuttingDown = true
    console.log(`Pharma Plus API received ${signal}; shutting down gracefully`)
    for (const stream of liveNotificationStreams) stream.response.end()
    liveNotificationStreams.clear()
    stopPushDeliveryWorker()
    if (notificationListenerReconnectTimer) clearTimeout(notificationListenerReconnectTimer)
    if (notificationListenerClient) {
      notificationListenerClient.release()
      notificationListenerClient = null
    }
    httpServer.close(async () => {
      await pool.end()
      process.exit(0)
    })
    setTimeout(() => {
      void pool.end().finally(() => process.exit(1))
    }, 10_000).unref()
  }
  process.once('SIGTERM', () => shutdown('SIGTERM'))
  process.once('SIGINT', () => shutdown('SIGINT'))
  if (mobileLanEnabled) {
    const keyPath = fileURLToPath(new URL('../.devcerts/server.key', import.meta.url))
    const certPath = fileURLToPath(new URL('../.devcerts/server.crt', import.meta.url))
    const [key, cert] = await Promise.all([readFile(keyPath), readFile(certPath)])
    createHttpsServer({ key, cert }, app).listen(mobilePort, mobileApiBindHost, () => {
      console.log(`Secure mobile API listening on https://${mobileApiBindHost}:${mobilePort}`)
    })
  }
} catch (error) {
  console.error('Could not start the Pharma Plus API:', safeErrorDetails(error))
  await pool.end()
  process.exitCode = 1
}
