import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createHash, randomBytes, randomUUID, scryptSync } from 'node:crypto'
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { createServer } from 'node:net'
import { after, before, test } from 'node:test'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import pg from 'pg'
import sharp from 'sharp'
import {
  applyVersionedMigrations,
  assertDatabaseSchemaReady,
  databaseMigrations,
} from './database-migrations.mjs'
import {
  assertTestDatabaseIdentity,
  createTestApiEnvironment,
  getLocalTestDatabaseConfig,
} from './order-test-isolation.mjs'
import { createMedicineCatalogueCsvTemplate } from './medicine-catalogue.mjs'
import { processMedicineAlerts } from './medicine-alerts.mjs'
import { dateInTimeZone } from './reminder-date.mjs'

const projectRoot = fileURLToPath(new URL('../', import.meta.url))
const testRunId = randomUUID()
const databaseName = `pharma_order_test_${process.pid}_${testRunId.replaceAll('-', '')}`
const testDeliverySecret = 'order-test-delivery-secret-at-least-32-bytes'
const testTermsVersion = '2026-12-14-v3'
const uploadIntegrationEnabled = process.env.PHARMA_TEST_UPLOADS === '1'
const uploadScannerPath = process.env.PHARMA_TEST_CLAMSCAN_PATH || 'clamscan'
const testPushEncryptionKey = randomBytes(32).toString('hex')
const testCatalogueSource = { name: 'Isolated Test Source', licenseReference: 'TEST-ONLY-NOT-LICENSED' }
const testDatabaseConfig = getLocalTestDatabaseConfig()
const adminPool = new pg.Pool({
  ...testDatabaseConfig,
  database: 'postgres',
  connectionTimeoutMillis: 3000,
})
let testPool
let testPoolRawQuery
let migrationPool
let apiProcess
let apiSpawnError
let apiBaseUrl
let apiOutput = ''
let databaseCreated = false
let ownerSession
let otherOwnerSession
let customerSession
let secondCustomerSession
let adminSession
let uploadStorageRoot

async function findAvailablePort() {
  const listener = createServer()
  return new Promise((resolve, reject) => {
    listener.once('error', reject)
    listener.listen(0, '127.0.0.1', () => {
      const { port } = listener.address()
      listener.close((error) => error ? reject(error) : resolve(port))
    })
  })
}

async function apiRequest(path, { token, method = 'GET', body, idempotencyKey } = {}) {
  await assertTestDatabaseIdentity({ query: testPoolRawQuery }, databaseName, testRunId)
  const headers = new Headers()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (body !== undefined) headers.set('Content-Type', 'application/json')
  if (idempotencyKey) headers.set('Idempotency-Key', idempotencyKey)
  const response = await fetch(`${apiBaseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  return { response, body: response.status === 204 ? null : await response.json() }
}

async function apiMultipartRequest(path, { token, fields = {}, file } = {}) {
  await assertTestDatabaseIdentity({ query: testPoolRawQuery }, databaseName, testRunId)
  const headers = new Headers()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  const form = new FormData()
  for (const [name, value] of Object.entries(fields)) form.set(name, value)
  if (file) form.set('file', new Blob([file.bytes], { type: file.type }), file.name)
  const response = await fetch(`${apiBaseUrl}${path}`, { method: 'POST', headers, body: form })
  return { response, body: response.status === 204 ? null : await response.json() }
}

async function apiImageRequest(path, { token, contentType, bytes }) {
  await assertTestDatabaseIdentity({ query: testPoolRawQuery }, databaseName, testRunId)
  const headers = new Headers({ 'Content-Type': contentType })
  if (token) headers.set('Authorization', `Bearer ${token}`)
  const response = await fetch(`${apiBaseUrl}${path}`, { method: 'POST', headers, body: bytes })
  return { response, body: response.status === 204 ? null : await response.json() }
}

async function apiFileRequest(path, { token } = {}) {
  await assertTestDatabaseIdentity({ query: testPoolRawQuery }, databaseName, testRunId)
  const headers = new Headers()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  const response = await fetch(`${apiBaseUrl}${path}`, { headers })
  return { response, bytes: Buffer.from(await response.arrayBuffer()) }
}

async function grantTestSubscription(pharmacyId) {
  await testPool.query(
    `INSERT INTO pharmacy_subscriptions
       (pharmacy_id, valid_until, grant_reason)
     VALUES ($1, CURRENT_DATE + 30, 'Isolated integration-test subscription')`,
    [pharmacyId],
  )
}

async function createSession(role, suffix, phoneOverride, { subscriptionActive = true } = {}) {
  const phoneSuffix = {
    owner: '1',
    customer: '2',
    second: '3',
    otherOwner: '4',
  }[suffix] || '5'
  const { response, body } = await apiRequest('/api/auth/signup', {
    method: 'POST',
    body: {
      role,
      termsAccepted: true,
      termsVersion: testTermsVersion,
      email: `${role}-${suffix}@example.test`,
      password: 'order-test-password-2026',
      fullName: `Order Test ${suffix}`,
      phone: phoneOverride ?? `9${String(process.pid).slice(-8).padStart(8, '0')}${phoneSuffix}`,
      ...(role === 'pharmacy_owner' ? { pharmacyName: `Order Test Pharmacy ${suffix}` } : {
        address: '10 Test Street',
        city: 'Test City',
        state: 'Test State',
        postalCode: '600001',
      }),
    },
  })
  assert.equal(response.status, 201, body?.error)
  if (role === 'pharmacy_owner' && subscriptionActive) {
    await grantTestSubscription(body.user.pharmacyId)
  }
  return body
}

async function createUniqueCustomerSession(label) {
  const suffix = randomUUID()
  const phone = `9${String(Number.parseInt(suffix.replaceAll('-', '').slice(0, 8), 16) % 1_000_000_000).padStart(9, '0')}`
  return createSession('customer', `${label}-${suffix}`, phone)
}

async function createApprovedDiscoveryPharmacy(label, latitude, longitude) {
  const owner = await createSession('pharmacy_owner', `${label}-${randomUUID()}`)
  await testPool.query(
    `UPDATE pharmacies
     SET approval_status = 'approved', latitude = $2, longitude = $3
     WHERE id = $1`,
    [owner.user.pharmacyId, latitude, longitude],
  )
  return owner
}

async function createAdminSession() {
  const email = `admin-${process.pid}-${testRunId}@example.test`
  const password = `admin-test-${randomUUID()}`
  const salt = randomBytes(16)
  await testPool.query(
    `INSERT INTO user_accounts (role, email, full_name, password_salt, password_hash)
     VALUES ('admin', $1, 'Isolated Test Administrator', $2, $3)`,
    [email, salt, scryptSync(password, salt, 64)],
  )
  const { response, body } = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { email, password, role: 'admin' },
  })
  assert.equal(response.status, 200, body?.error)
  return body
}

async function createMedicine({
  name,
  stock,
  price = 10,
  expiry = '2035-01-01',
  prescriptionRequired = false,
  batchNumber = `B-${name.replaceAll(' ', '-')}`,
  token = ownerSession.token,
  brandName = name,
  genericName = `Generic ${name}`,
  strength = '10 mg',
  dosageForm = 'Tablet',
  packQuantity = 10,
  packUnit = 'tablets',
  pack = `${packQuantity} ${packUnit}`,
  approveForCustomers = true,
}) {
  const { response, body } = await apiRequest('/api/owner/medicines', {
    token,
    method: 'POST',
    body: {
      name,
      category: 'Tablets',
      pack,
      sku: `SKU-${name.replaceAll(' ', '-')}-${process.pid}`,
      brandName,
      genericName,
      strength,
      dosageForm,
      packQuantity,
      packUnit,
      price,
      stock,
      pharmacyId: 999999,
      expiry,
      batchNumber,
      prescriptionRequired,
    },
  })
  assert.equal(response.status, 201, `${body?.error ?? ''}\n${apiOutput}`)
  if (approveForCustomers) {
    await testPool.query(
      `UPDATE medicines SET customer_listing_status = 'approved' WHERE id = $1`,
      [body.id],
    )
  }
  return {
    ...body,
    customerListingStatus: approveForCustomers ? 'approved' : body.customerListingStatus,
  }
}

function orderBody(medicine, quantity = 1, unitPrice = medicine.price) {
  return {
    pharmacyId: medicine.pharmacyId,
    items: [{ medicineId: medicine.id, quantity, unitPrice }],
    paymentMethod: 'Cash on Delivery',
  }
}

function discoveryLongitudeAtDistance(latitude, distanceKm) {
  const latitudeRadians = latitude * Math.PI / 180
  return distanceKm / (6371 * Math.cos(latitudeRadians)) * 180 / Math.PI
}

test('serves SPA routes without caching HTML and caches fingerprinted assets immutably', async () => {
  const response = await fetch(`${apiBaseUrl}/auth?mode=signin`)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store')

  const html = await response.text()
  const assetPaths = Array.from(
    html.matchAll(/(?:src|href)="(\/assets\/[^"]+-[A-Za-z0-9_-]{8,}\.(?:js|css))"/g),
    (match) => match[1],
  )
  assert.ok(assetPaths.length >= 2, 'Expected versioned JavaScript and CSS assets in the SPA entry point.')

  for (const assetPath of assetPaths) {
    const assetResponse = await fetch(`${apiBaseUrl}${assetPath}`)
    assert.equal(assetResponse.status, 200, `Could not load ${assetPath}.`)
    assert.equal(assetResponse.headers.get('cache-control'), 'public, max-age=31536000, immutable')
  }
})

test('new pharmacy accounts are paused until subscription access is granted', async () => {
  const unsubscribedOwner = await createSession(
    'pharmacy_owner',
    `unsubscribed-${randomUUID()}`,
    undefined,
    { subscriptionActive: false },
  )
  const subscription = await apiRequest('/api/owner/subscription', {
    token: unsubscribedOwner.token,
  })
  assert.equal(subscription.response.status, 200, subscription.body?.error)
  assert.equal(subscription.body.active, false)
  assert.equal(subscription.body.validUntil, null)
  assert.equal(subscription.body.hasPaymentProof, false)

  const blockedWorkspace = await apiRequest('/api/owner/pharmacy/verification', {
    token: unsubscribedOwner.token,
  })
  assert.equal(blockedWorkspace.response.status, 403)
  assert.equal(blockedWorkspace.body.code, 'SUBSCRIPTION_REQUIRED')
})

test('admin grants 30-day subscription access from the grant date', async () => {
  const unsubscribedOwner = await createSession(
    'pharmacy_owner',
    `subscription-grant-${randomUUID()}`,
    undefined,
    { subscriptionActive: false },
  )
  const expectedExpiry = await testPool.query('SELECT (CURRENT_DATE + 30)::text AS valid_until')
  const reason = 'Payment confirmed by admin'
  const grant = await apiRequest(`/api/admin/subscriptions/${unsubscribedOwner.user.pharmacyId}/grant`, {
    token: adminSession.token,
    method: 'POST',
    body: { reason },
  })

  assert.equal(grant.response.status, 200, grant.body?.error)
  assert.equal(grant.body.validUntil, expectedExpiry.rows[0].valid_until)
  assert.equal(grant.body.active, true)

  const subscription = await apiRequest('/api/owner/subscription', {
    token: unsubscribedOwner.token,
  })
  assert.equal(subscription.response.status, 200, subscription.body?.error)
  assert.equal(subscription.body.active, true)
  assert.equal(subscription.body.validUntil, expectedExpiry.rows[0].valid_until)

  const audit = await testPool.query(
    `SELECT action, new_valid_until::text AS valid_until, note
     FROM pharmacy_subscription_audit_events
     WHERE pharmacy_id = $1
     ORDER BY id DESC
     LIMIT 1`,
    [unsubscribedOwner.user.pharmacyId],
  )
  assert.deepEqual(audit.rows[0], {
    action: 'access_granted',
    valid_until: expectedExpiry.rows[0].valid_until,
    note: reason,
  })

  const arbitraryExpiry = await apiRequest(`/api/admin/subscriptions/${unsubscribedOwner.user.pharmacyId}/grant`, {
    token: adminSession.token,
    method: 'POST',
    body: { reason, validUntil: '2099-01-01' },
  })
  assert.equal(arbitraryExpiry.response.status, 400)
})

test('subscription rejection reason is delivered to the owner notification inbox', async () => {
  const owner = await createSession(
    'pharmacy_owner',
    `subscription-review-${randomUUID()}`,
    undefined,
    { subscriptionActive: false },
  )
  const paymentRequest = await testPool.query(
    `INSERT INTO subscription_payment_requests (pharmacy_id, requested_by_user_account_id)
     VALUES ($1, $2)
     RETURNING id::int AS id`,
    [owner.user.pharmacyId, owner.user.id],
  )
  const reason = 'The payment screenshot does not show a completed transfer.'
  const rejection = await apiRequest(`/api/admin/subscriptions/${owner.user.pharmacyId}/reject`, {
    token: adminSession.token,
    method: 'POST',
    body: { reason },
  })

  assert.equal(rejection.response.status, 200, rejection.body?.error)
  assert.equal(rejection.body.paymentRequestStatus, 'rejected')

  const inbox = await apiRequest('/api/owner/notifications', { token: owner.token })
  assert.equal(inbox.response.status, 200, inbox.body?.error)
  const notification = inbox.body.notifications.find(
    (item) => item.referenceId === paymentRequest.rows[0].id,
  )
  assert.deepEqual(
    {
      type: notification?.type,
      referenceType: notification?.referenceType,
      title: notification?.title,
      message: notification?.message,
      isRead: notification?.isRead,
    },
    {
      type: 'subscription_review',
      referenceType: 'subscription_payment_request',
      title: 'Subscription payment needs attention',
      message: reason,
      isRead: false,
    },
  )

  const subscription = await apiRequest('/api/owner/subscription', { token: owner.token })
  assert.equal(subscription.response.status, 200, subscription.body?.error)
  assert.equal(Object.hasOwn(subscription.body, 'paymentResolutionNote'), false)
})

test('subscription payment requests store screenshots for admin-only review', {
  skip: !uploadIntegrationEnabled,
}, async () => {
  const suffix = `subscription-proof-${randomUUID()}`
  const owner = await createSession('pharmacy_owner', suffix, undefined, { subscriptionActive: false })
  const png = await sharp({
    create: {
      width: 24,
      height: 24,
      channels: 4,
      background: { r: 30, g: 130, b: 80, alpha: 1 },
    },
  }).png().toBuffer()
  await testPool.query(
    `INSERT INTO platform_subscription_qr (id, mime_type, image_data)
     VALUES (1, 'image/png', $1)
     ON CONFLICT (id) DO NOTHING`,
    [png],
  )

  const submission = await apiMultipartRequest('/api/owner/subscription/payment-request', {
    token: owner.token,
    file: { name: 'upi-payment.png', type: 'image/png', bytes: png },
  })
  assert.equal(submission.response.status, 201, submission.body?.error)
  assert.equal(submission.body.hasPaymentProof, true)

  const request = await testPool.query(
    `SELECT id, payment_proof_mime_type, payment_proof_data
     FROM subscription_payment_requests
     WHERE pharmacy_id = $1 AND status = 'pending'`,
    [owner.user.pharmacyId],
  )
  assert.equal(request.rowCount, 1)
  assert.equal(request.rows[0].payment_proof_mime_type, 'image/png')
  assert.deepEqual(request.rows[0].payment_proof_data, png)

  const ownerSubscription = await apiRequest('/api/owner/subscription', { token: owner.token })
  assert.equal(ownerSubscription.response.status, 200)
  assert.equal(ownerSubscription.body.hasPaymentProof, true)

  const adminSubscriptions = await apiRequest('/api/admin/subscriptions', { token: adminSession.token })
  assert.equal(adminSubscriptions.response.status, 200, adminSubscriptions.body?.error)
  const adminCard = adminSubscriptions.body.items.find((item) => item.pharmacyId === owner.user.pharmacyId)
  assert.equal(adminCard.hasPaymentProof, true)
  assert.equal(adminCard.paymentRequestId, submission.body.id)

  const denied = await apiFileRequest(
    `/api/admin/subscriptions/${owner.user.pharmacyId}/payment-requests/${submission.body.id}/proof`,
    { token: owner.token },
  )
  assert.equal(denied.response.status, 403)

  const proof = await apiFileRequest(
    `/api/admin/subscriptions/${owner.user.pharmacyId}/payment-requests/${submission.body.id}/proof`,
    { token: adminSession.token },
  )
  assert.equal(proof.response.status, 200)
  assert.equal(proof.response.headers.get('cache-control'), 'no-store')
  assert.equal(proof.response.headers.get('content-type'), 'image/png')
  assert.deepEqual(proof.bytes, png)
})

test('subscription payment screenshots are blocked when malware scanning is disabled', {
  skip: uploadIntegrationEnabled,
}, async () => {
  const result = await apiMultipartRequest('/api/owner/subscription/payment-request', {
    token: ownerSession.token,
    file: { name: 'payment.png', type: 'image/png', bytes: Buffer.from('not-an-image') },
  })
  assert.equal(result.response.status, 503)
  assert.match(result.body.error, /malware scanning is enabled/i)

  const proofPath = `/api/admin/subscriptions/${ownerSession.user.pharmacyId}/payment-requests/2147483647/proof`
  const ownerProof = await apiFileRequest(proofPath, { token: ownerSession.token })
  assert.equal(ownerProof.response.status, 403)
  const missingAdminProof = await apiFileRequest(proofPath, { token: adminSession.token })
  assert.equal(missingAdminProof.response.status, 404)
})

test('subscription pharmacy details are admin-only and report catalog, revenue, and top products', async () => {
  const suffix = `subscription-details-${randomUUID()}`
  const owner = await createSession('pharmacy_owner', suffix)
  const medicineName = `Top Seller ${randomUUID()}`
  const medicine = await createMedicine({ name: medicineName, stock: 20, token: owner.token })
  const orderNumbers = [randomUUID(), randomUUID()].map((id) => `SUB-${id}`)
  const orders = await testPool.query(
    `INSERT INTO sales_orders
       (order_number, pharmacy_id, status, order_channel, payment_method, payment_status,
        subtotal, discount_amount, tax_amount, delivery_fee, total, created_at)
     VALUES
       ($1, $3, 'delivered', 'POS', 'Cash', 'paid', 30, 0, 0, 0, 30, now()),
       ($2, $3, 'delivered', 'POS', 'Cash', 'paid', 50, 0, 0, 0, 50, now())
     RETURNING id`,
    [orderNumbers[0], orderNumbers[1], owner.user.pharmacyId],
  )
  await testPool.query(
    `INSERT INTO sales_order_items
       (order_id, medicine_id, medicine_name, quantity, unit_price, line_total)
     VALUES ($1, $3, $4, 3, 10, 30), ($2, $3, $4, 5, 10, 50)`,
    [orders.rows[0].id, orders.rows[1].id, medicine.id, medicineName],
  )

  const denied = await apiRequest(`/api/admin/subscriptions/${owner.user.pharmacyId}/details`, {
    token: owner.token,
  })
  assert.equal(denied.response.status, 403)

  const details = await apiRequest(`/api/admin/subscriptions/${owner.user.pharmacyId}/details`, {
    token: adminSession.token,
  })
  assert.equal(details.response.status, 200, details.body?.error)
  assert.equal(details.body.pharmacy.name, `Order Test Pharmacy ${suffix}`)
  assert.equal(details.body.pharmacy.ownerName, `Order Test ${suffix}`)
  assert.equal(details.body.products.totalProducts, 1)
  assert.equal(details.body.products.listedProducts, 1)
  assert.equal(details.body.revenue.today, 80)
  assert.equal(details.body.revenue.week, 80)
  assert.equal(details.body.revenue.month, 80)
  assert.equal(details.body.revenue.paidOrdersLast30Days, 2)
  assert.deepEqual(details.body.topProducts, [{ name: medicineName, unitsSold: 8, orders: 2 }])
})

test('pharmacy verification is owner-scoped and blocks incomplete or unscanned submissions', async () => {
  const verification = await apiRequest('/api/owner/pharmacy/verification', {
    token: ownerSession.token,
  })
  assert.equal(verification.response.status, 200, verification.body?.error)
  assert.equal(verification.body.pharmacy.name, 'Order Test Pharmacy owner')
  assert.equal(verification.body.pharmacy.approvalStatus, 'pending')
  assert.equal(verification.body.evidenceUploadAvailable, uploadIntegrationEnabled)
  if (!uploadIntegrationEnabled) {
    assert.match(verification.body.evidenceUploadBlocker, /malware scanning is enabled/i)
  } else {
    assert.equal(verification.body.evidenceUploadBlocker, null)
  }
  assert.equal(verification.body.application.submittedAt, null)
  assert.equal(verification.body.review, null)
  const pendingPharmacyCatalog = await apiRequest('/api/catalog/pharmacies')
  assert.equal(pendingPharmacyCatalog.response.status, 200)
  assert.equal(Array.isArray(pendingPharmacyCatalog.body), true)
  assert.equal(
    pendingPharmacyCatalog.body.some((pharmacy) => pharmacy.id === ownerSession.user.pharmacyId),
    false,
  )

  const otherVerification = await apiRequest('/api/owner/pharmacy/verification', {
    token: otherOwnerSession.token,
  })

  assert.equal(otherVerification.response.status, 200, otherVerification.body?.error)
  assert.equal(otherVerification.body.pharmacy.name, 'Order Test Pharmacy otherOwner')
  assert.notEqual(otherVerification.body.pharmacy.name, verification.body.pharmacy.name)

  const seededReview = await testPool.query(
    `INSERT INTO pharmacy_verifications
       (pharmacy_id, license_number, submitted_at, reviewed_at, decision, rejection_reason)
     VALUES ($1, 'TEST-LICENSE', now() - interval '2 days', now() - interval '1 day',
       'rejected', 'Please update the licensing details.')
     RETURNING id`,
    [ownerSession.user.pharmacyId],
  )
  try {
    await testPool.query(
      `UPDATE pharmacies SET approval_status = 'rejected',
         rejection_reason = 'Please update the licensing details.' WHERE id = $1`,
      [ownerSession.user.pharmacyId],
    )
    const reviewedStatus = await apiRequest('/api/owner/pharmacy/verification', {
      token: ownerSession.token,
    })
    assert.equal(reviewedStatus.response.status, 200, reviewedStatus.body?.error)
    assert.equal(reviewedStatus.body.pharmacy.approvalStatus, 'rejected')
    assert.ok(reviewedStatus.body.application.submittedAt)
    assert.equal(reviewedStatus.body.review.status, 'rejected')
    assert.ok(reviewedStatus.body.review.reviewedAt)
    assert.equal(reviewedStatus.body.review.rejectionReason, 'Please update the licensing details.')
    const rejectedPharmacyCatalog = await apiRequest('/api/catalog/pharmacies')
    assert.equal(rejectedPharmacyCatalog.response.status, 200)
    assert.equal(
      rejectedPharmacyCatalog.body.some((pharmacy) => pharmacy.id === ownerSession.user.pharmacyId),
      false,
    )
  } finally {
    await testPool.query('DELETE FROM pharmacy_verifications WHERE id = $1', [seededReview.rows[0].id])
    await testPool.query(
      `UPDATE pharmacies SET approval_status = 'pending', rejection_reason = NULL WHERE id = $1`,
      [ownerSession.user.pharmacyId],
    )
  }

  const incomplete = await apiRequest('/api/owner/pharmacy/onboard', {
    token: ownerSession.token,
    method: 'POST',
    body: { licenseNumber: 'TEST-LICENSE' },
  })
  assert.equal(incomplete.response.status, 400)
  assert.match(incomplete.body.error, /expiry date.*pharmacist details/i)

  const invalidDate = await apiRequest('/api/owner/pharmacy/onboard', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      registrationNumber: 'TEST-REG',
      licenseNumber: 'TEST-LICENSE',
      licenseExpiryDate: '2035-02-31',
      authorizedPharmacistName: 'Test Pharmacist',
      authorizedPharmacistRegistration: 'TEST-REG-1',
    },
  })
  assert.equal(invalidDate.response.status, 400)
  assert.match(invalidDate.body.error, /valid license expiry date/i)

  const expiredLicense = await apiRequest('/api/owner/pharmacy/onboard', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      registrationNumber: 'TEST-REG',
      licenseNumber: 'TEST-LICENSE',
      licenseExpiryDate: '2000-01-01',
      authorizedPharmacistName: 'Test Pharmacist',
      authorizedPharmacistRegistration: 'TEST-REG-1',
    },
  })
  assert.equal(expiredLicense.response.status, 400)
  assert.match(expiredLicense.body.error, /must not be expired/i)

  const completeButUnscannable = await apiRequest('/api/owner/pharmacy/onboard', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      registrationNumber: 'TEST-REG',
      licenseNumber: 'TEST-LICENSE',
      licenseExpiryDate: '2035-01-01',
      authorizedPharmacistName: 'Test Pharmacist',
      authorizedPharmacistRegistration: 'TEST-REG-1',
    },
  })
  if (uploadIntegrationEnabled) {
    assert.equal(completeButUnscannable.response.status, 400)
  } else {
    assert.equal(completeButUnscannable.response.status, 503)
    assert.equal(completeButUnscannable.body.code, 'VERIFICATION_EVIDENCE_UNAVAILABLE')
    assert.match(completeButUnscannable.body.error, /secure evidence upload.*unavailable/i)
  }

  const externalEvidenceLink = await apiRequest('/api/owner/pharmacy/onboard', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      registrationNumber: 'TEST-REG',
      licenseNumber: 'TEST-LICENSE',
      licenseExpiryDate: '2035-01-01',
      authorizedPharmacistName: 'Test Pharmacist',
      authorizedPharmacistRegistration: 'TEST-REG-1',
      evidenceUrl: 'https://example.test/unverified-document',
    },
  })
  assert.equal(externalEvidenceLink.response.status, 400)
  assert.match(externalEvidenceLink.body.error, /external evidence links.*not accepted/i)

  const stored = await testPool.query(
    `SELECT COUNT(*)::int AS count
     FROM pharmacy_verifications v
     JOIN user_accounts u ON u.pharmacy_id = v.pharmacy_id
     WHERE u.id = $1`,
    [ownerSession.user.id],
  )
  assert.equal(stored.rows[0].count, 0)
  const approval = await testPool.query(
    'SELECT p.approval_status FROM pharmacies p WHERE p.id = $1',
    [ownerSession.user.pharmacyId],
  )
  assert.equal(approval.rows[0].approval_status, 'pending')
})

test('admin directory, decisions, and audit APIs are role-protected and approval fails closed', async () => {
  const customerDirectory = await apiRequest('/api/admin/pharmacies', { token: customerSession.token })
  assert.equal(customerDirectory.response.status, 403)
  const ownerDecision = await apiRequest(`/api/admin/pharmacies/${ownerSession.user.pharmacyId}/decision`, {
    token: ownerSession.token,
    method: 'POST',
    body: { decision: 'approved' },
  })
  assert.equal(ownerDecision.response.status, 403)

  const pendingQueue = await apiRequest('/api/admin/pharmacies?status=pending&search=Order%20Test', {
    token: adminSession.token,
  })
  assert.equal(pendingQueue.response.status, 200, pendingQueue.body?.error)
  assert.equal(pendingQueue.body.items.some((item) => item.id === ownerSession.user.pharmacyId), false)
  const incompleteQueue = await apiRequest('/api/admin/pharmacies?status=incomplete&search=Order%20Test', {
    token: adminSession.token,
  })
  assert.equal(incompleteQueue.response.status, 200, incompleteQueue.body?.error)
  const incompleteApplication = incompleteQueue.body.items.find((item) => item.id === ownerSession.user.pharmacyId)
  assert.ok(incompleteApplication)
  assert.equal(incompleteApplication.verificationSubmitted, false)
  assert.equal(incompleteApplication.submittedAt, null)

  const decisionBeforeSubmission = await apiRequest(`/api/admin/pharmacies/${incompleteApplication.id}/decision`, {
    token: adminSession.token,
    method: 'POST',
    body: { decision: 'rejected', reason: 'Submit verification first.' },
  })
  assert.equal(decisionBeforeSubmission.response.status, 409)
  assert.equal(decisionBeforeSubmission.body.code, 'VERIFICATION_NOT_SUBMITTED')

  const submittedVerification = await testPool.query(
    `INSERT INTO pharmacy_verifications
       (pharmacy_id, registration_number, license_number, submitted_at, decision)
     VALUES ($1, 'TEST-REGISTRATION', 'TEST-LICENSE', now(), 'pending')
     RETURNING id`,
    [ownerSession.user.pharmacyId],
  )
  try {
    const queue = await apiRequest('/api/admin/pharmacies?status=pending&search=Order%20Test', {
      token: adminSession.token,
    })
    assert.equal(queue.response.status, 200, queue.body?.error)
    const application = queue.body.items.find((item) => item.id === ownerSession.user.pharmacyId)
    assert.ok(application)
    assert.equal(application.verificationSubmitted, true)
    assert.equal(application.approvalEligible, false)
    assert.equal(application.evidenceAvailable, false)
    assert.equal('evidenceUrl' in application, false)
    assert.equal('evidenceStorageKey' in application, false)

    const blockedApproval = await apiRequest(`/api/admin/pharmacies/${application.id}/decision`, {
      token: adminSession.token,
      method: 'POST',
      body: { decision: 'approved' },
    })
    if (uploadIntegrationEnabled) {
      assert.equal(blockedApproval.response.status, 409)
      assert.match(blockedApproval.body.error, /clean, privately stored evidence/i)
    } else {
      assert.equal(blockedApproval.response.status, 503)
      assert.equal(blockedApproval.body.code, 'VERIFICATION_EVIDENCE_UNAVAILABLE')
    }
    const notApproved = await testPool.query(
      'SELECT approval_status FROM pharmacies WHERE id = $1',
      [application.id],
    )
    assert.equal(notApproved.rows[0].approval_status, 'pending')

    const missingEvidence = await apiRequest(`/api/admin/pharmacies/${application.id}/evidence`, {
      token: adminSession.token,
    })
    assert.equal(missingEvidence.response.status, 404)

    const rejection = await apiRequest(`/api/admin/pharmacies/${application.id}/decision`, {
      token: adminSession.token,
      method: 'POST',
      body: { decision: 'rejected', reason: 'Provide current license evidence.' },
    })
    assert.equal(rejection.response.status, 200, rejection.body?.error)
    assert.equal(rejection.body.approvalStatus, 'rejected')
    const reviewAudit = await apiRequest('/api/admin/audit?type=reviews', { token: adminSession.token })
    assert.equal(reviewAudit.response.status, 200, reviewAudit.body?.error)
    const recordedDecision = reviewAudit.body.events.find((event) =>
      event.action === 'pharmacy_rejected' && event.pharmacyId === application.id,
    )
    assert.ok(recordedDecision)
    assert.equal('details' in recordedDecision, false)
    const accessAudit = await apiRequest('/api/admin/audit?type=access', { token: adminSession.token })
    assert.equal(accessAudit.response.status, 200, accessAudit.body?.error)
    assert.ok(accessAudit.body.events.some((event) => event.action === 'admin_login'))
  } finally {
    await testPool.query('DELETE FROM pharmacy_verifications WHERE id = $1', [submittedVerification.rows[0].id])
    await testPool.query(
      `UPDATE pharmacies SET approval_status = 'pending', rejection_reason = NULL WHERE id = $1`,
      [ownerSession.user.pharmacyId],
    )
  }
})

async function deliverOrder(orderId, {
  buyerToken = customerSession.token,
  ownerToken = ownerSession.token,
} = {}) {
  for (const [status, expectedStatus] of [
    ['accepted', 'pending'],
    ['preparing', 'accepted'],
    ['ready', 'preparing'],
    ['out_for_delivery', 'ready'],
  ]) {
    const transition = await apiRequest(`/api/owner/orders/${orderId}/transition`, {
      token: ownerToken,
      method: 'POST',
      body: { status, expectedStatus },
    })
    assert.equal(transition.response.status, 200, transition.body?.error)
  }
  const code = await apiRequest(`/api/me/orders/${orderId}/delivery-code`, { token: buyerToken })
  assert.equal(code.response.status, 200, code.body?.error)
  const delivered = await apiRequest(`/api/owner/orders/${orderId}/verify-delivery`, {
    token: ownerToken,
    method: 'POST',
    body: { code: code.body.code },
  })
  assert.equal(delivered.response.status, 200, delivered.body?.error)
  return delivered.body
}

async function seedDeliveredPurchase(customer, pharmacyId, { name, price = 25 } = {}) {
  const pharmacyOwner = pharmacyId === ownerSession.user.pharmacyId
    ? ownerSession
    : pharmacyId === otherOwnerSession.user.pharmacyId
      ? otherOwnerSession
      : null
  assert.ok(pharmacyOwner, 'The purchase fixture requires a known test pharmacy.')
  const medicine = await createMedicine({
    name: name ?? `Delivered Purchase ${randomUUID()}`,
    stock: 2,
    price,
    token: pharmacyOwner.token,
  })
  const checkout = {
    items: [{ medicineId: medicine.id, quantity: 1 }],
    paymentMethod: 'Cash on Delivery',
    fulfillmentMethod: 'pickup',
  }
  const quote = await apiRequest('/api/checkout/quote', {
    token: customer.token,
    method: 'POST',
    body: checkout,
  })
  assert.equal(quote.response.status, 200, quote.body?.error)
  const placed = await apiRequest('/api/orders', {
    token: customer.token,
    method: 'POST',
    body: { ...checkout, quoteId: quote.body.quoteId },
    idempotencyKey: randomUUID(),
  })
  assert.equal(placed.response.status, 201, placed.body?.error)
  await testPool.query(
    `UPDATE sales_orders SET payment_status = 'paid' WHERE id = $1 AND pharmacy_id = $2`,
    [placed.body.id, pharmacyId],
  )
  await testPool.query(
    'UPDATE payments SET status = $2 WHERE order_id = $1',
    [placed.body.id, 'paid'],
  )
  await deliverOrder(placed.body.id, { buyerToken: customer.token, ownerToken: pharmacyOwner.token })
  const customerResult = await testPool.query(
    'SELECT id::int AS id FROM customers WHERE user_account_id = $1',
    [customer.user.id],
  )
  const invoiceResult = await testPool.query(
    `SELECT invoice_number AS "invoiceNumber", total::float8 AS total
     FROM invoices WHERE order_id = $1 AND pharmacy_id = $2`,
    [placed.body.id, pharmacyId],
  )
  assert.equal(customerResult.rowCount, 1)
  assert.equal(invoiceResult.rowCount, 1)
  assert.equal(invoiceResult.rows[0].total, price)
  return {
    customerId: customerResult.rows[0].id,
    invoiceNumber: invoiceResult.rows[0].invoiceNumber,
    orderId: placed.body.id,
    medicineId: medicine.id,
  }
}
test('shared login resolves the account role without a caller-selected role', async () => {
  for (const [session, expectedRole] of [
    [customerSession, 'customer'],
    [ownerSession, 'pharmacy_owner'],
  ]) {
    const login = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email: session.user.email, password: 'order-test-password-2026' },
    })
    assert.equal(login.response.status, 200, login.body?.error)
    assert.equal(login.body.user.role, expectedRole)

    const restored = await apiRequest('/api/auth/session', { token: login.body.token })
    assert.equal(restored.response.status, 200)
    assert.equal(restored.body.user.role, expectedRole)

    const logout = await apiRequest('/api/auth/logout', { token: login.body.token, method: 'POST' })
    assert.equal(logout.response.status, 204)
    const revoked = await apiRequest('/api/auth/session', { token: login.body.token })
    assert.equal(revoked.response.status, 401)
  }

  const invalid = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { email: customerSession.user.email, password: 'not-the-correct-password' },
  })
  assert.equal(invalid.response.status, 401)
})

test('public registration rejects staff and admin roles and keeps new pharmacies pending review', async () => {
  for (const role of ['pharmacy_staff', 'admin']) {
    const signup = await apiRequest('/api/auth/signup', {
      method: 'POST',
      body: {
        role,
        email: `public-${role}-${process.pid}@example.test`,
        password: 'order-test-password-2026',
        fullName: 'Public Signup Attempt',
      },
    })
    assert.equal(signup.response.status, 400)
  }

  for (const postalCode of ['60001', '6000010']) {
    const invalidPostalCode = await apiRequest('/api/auth/signup', {
      method: 'POST',
      body: {
        role: 'pharmacy_owner',
        termsAccepted: true,
        termsVersion: testTermsVersion,
        email: `invalid-postal-${postalCode}-${process.pid}@example.test`,
        password: 'order-test-password-2026',
        fullName: 'Public Pharmacy Owner',
        phone: `9${String(process.pid).slice(-8).padStart(8, '0')}9`,
        pharmacyName: 'Invalid Postal Pharmacy',
        postalCode,
      },
    })
    assert.equal(invalidPostalCode.response.status, 400)
  }

  const ownerSignup = await apiRequest('/api/auth/signup', {
    method: 'POST',
    body: {
      role: 'pharmacy_owner',
      termsAccepted: true,
      termsVersion: testTermsVersion,
      email: `public-owner-${process.pid}@example.test`,
      password: 'order-test-password-2026',
      fullName: 'Public Pharmacy Owner',
      phone: `9${String(process.pid).slice(-8).padStart(8, '0')}9`,
      pharmacyName: 'Public Signup Pharmacy',
      postalCode: '600001',
    },
  })
  assert.equal(ownerSignup.response.status, 201, ownerSignup.body?.error)
  assert.equal(ownerSignup.body.user.role, 'pharmacy_owner')
  await grantTestSubscription(ownerSignup.body.user.pharmacyId)

  const pharmacy = await testPoolRawQuery(
    'SELECT approval_status, onboarding_submitted_at, postal_code FROM pharmacies WHERE id = $1',
    [ownerSignup.body.user.pharmacyId],
  )
  assert.equal(pharmacy.rows[0]?.approval_status, 'pending')
  assert.equal(pharmacy.rows[0]?.onboarding_submitted_at, null)
  assert.equal(pharmacy.rows[0]?.postal_code, '600001')
  const ownerConsent = await testPoolRawQuery(
    `SELECT terms_accepted_at IS NOT NULL AS accepted,
       terms_accepted_version AS version
     FROM user_accounts WHERE id = $1`,
    [ownerSignup.body.user.id],
  )
  assert.deepEqual(ownerConsent.rows, [{ accepted: true, version: testTermsVersion }])
  const verificationStatus = await apiRequest('/api/owner/pharmacy/verification', {
    token: ownerSignup.body.token,
  })
  assert.equal(verificationStatus.response.status, 200, verificationStatus.body?.error)
  assert.equal(verificationStatus.body.application.submittedAt, null)

  const pendingMedicine = await createMedicine({
    name: `Pending Review ${process.pid}`,
    stock: 5,
    token: ownerSignup.body.token,
  })
  const publicPharmacies = await apiRequest('/api/catalog/pharmacies')
  assert.equal(publicPharmacies.response.status, 200)
  assert.equal(publicPharmacies.body.some((item) => item.id === ownerSignup.body.user.pharmacyId), false)

  const publicMedicines = await apiRequest(`/api/catalog/medicines?q=${encodeURIComponent(pendingMedicine.name)}`)
  assert.equal(publicMedicines.response.status, 200)
  assert.equal(publicMedicines.body.some((item) => item.id === pendingMedicine.id), false)
  const pendingProfile = await apiRequest(`/api/pharmacies/${ownerSignup.body.user.pharmacyId}`)
  assert.equal(pendingProfile.response.status, 404)

  const otherPharmacyId = ownerSession.user.pharmacyId
  assert.ok(Number.isSafeInteger(otherPharmacyId) && otherPharmacyId > 0)
  await testPoolRawQuery(
    `UPDATE pharmacies SET approval_status = 'approved' WHERE id = $1`,
    [otherPharmacyId],
  )
  const otherPharmacyMedicine = await createMedicine({
    name: `Other Pharmacy Product ${process.pid}`,
    stock: 5,
    token: ownerSession.token,
  })

  await testPoolRawQuery(
    `UPDATE pharmacies SET approval_status = 'approved' WHERE id = $1`,
    [ownerSignup.body.user.pharmacyId],
  )
  const publicProfile = await apiRequest(`/api/pharmacies/${ownerSignup.body.user.pharmacyId}`)
  assert.equal(publicProfile.response.status, 200, publicProfile.body?.error)
  assert.equal(publicProfile.body.pickupAvailable, true)
  assert.equal(publicProfile.body.deliveryFee, null)
  assert.equal(publicProfile.body.distanceKm, null)
  const missingUpiQr = await apiRequest(`/api/pharmacies/${ownerSignup.body.user.pharmacyId}/upi-qr`)
  assert.equal(missingUpiQr.response.status, 404)
  const scopedMedicines = await apiRequest(
    `/api/catalog/medicines?pharmacyId=${ownerSignup.body.user.pharmacyId}&pageSize=60`,
  )
  assert.equal(scopedMedicines.response.status, 200, scopedMedicines.body?.error)
  assert.ok(scopedMedicines.body.some((item) => item.id === pendingMedicine.id))
  assert.equal(scopedMedicines.body.some((item) => item.id === otherPharmacyMedicine.id), false)
  assert.ok(scopedMedicines.body.every((item) => item.pharmacyId === ownerSignup.body.user.pharmacyId))

  const defaultSettings = await apiRequest('/api/catalog/pharmacies')
  const defaultPharmacy = defaultSettings.body.find((item) => item.id === ownerSignup.body.user.pharmacyId)
  assert.equal(defaultPharmacy?.pickupAvailable, true)
  assert.equal(defaultPharmacy?.deliveryAvailable, false)
  assert.equal(defaultPharmacy?.latitude, null)
  assert.equal(defaultPharmacy?.longitude, null)

  await testPoolRawQuery(
    `UPDATE pharmacies SET latitude = $2, longitude = $3 WHERE id = $1`,
    [ownerSignup.body.user.pharmacyId, 13.0827, 80.2707],
  )
  await testPoolRawQuery(
    `INSERT INTO pharmacy_settings (setting_key, setting_value)
     VALUES ($1, $2::jsonb)
     ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value`,
    [`marketplace:${ownerSignup.body.user.pharmacyId}`, JSON.stringify({ pickupAvailable: false, deliveryFee: 42 })],
  )
  const configuredPharmacies = await apiRequest('/api/catalog/pharmacies')
  const configuredPharmacy = configuredPharmacies.body.find((item) => item.id === ownerSignup.body.user.pharmacyId)
  assert.equal(configuredPharmacy?.pickupAvailable, false)
  assert.equal(configuredPharmacy?.deliveryAvailable, true)
  assert.equal(configuredPharmacy?.deliveryFee, 42)
  assert.equal(configuredPharmacy?.latitude, 13.0827)
  assert.equal(configuredPharmacy?.longitude, 80.2707)
  const configuredProfile = await apiRequest(
    `/api/pharmacies/${ownerSignup.body.user.pharmacyId}?latitude=13.08&longitude=80.27`,
  )
  assert.equal(configuredProfile.response.status, 200, configuredProfile.body?.error)
  assert.equal(configuredProfile.body.deliveryFee, 42)
  assert.equal(configuredProfile.body.pickupAvailable, false)
  assert.equal(typeof configuredProfile.body.distanceKm, 'number')

  await testPoolRawQuery(
    `UPDATE pharmacies SET approval_status = 'rejected' WHERE id = $1`,
    [ownerSignup.body.user.pharmacyId],
  )
  const rejectedProfile = await apiRequest(`/api/pharmacies/${ownerSignup.body.user.pharmacyId}`)
  assert.equal(rejectedProfile.response.status, 404)
  const rejectedPharmacies = await apiRequest('/api/catalog/pharmacies')
  assert.equal(rejectedPharmacies.body.some((item) => item.id === ownerSignup.body.user.pharmacyId), false)
  const rejectedCatalog = await apiRequest(
    `/api/catalog/medicines?pharmacyId=${ownerSignup.body.user.pharmacyId}`,
  )
  assert.equal(rejectedCatalog.response.status, 200, rejectedCatalog.body?.error)
  assert.equal(rejectedCatalog.body.some((item) => item.id === pendingMedicine.id), false)
})

test('customer signup requires valid contact details, rejects duplicates, and grants customer-only access', async () => {
  const email = `public-customer-${process.pid}@example.test`
  const baseSignup = {
    role: 'customer',
    termsAccepted: true,
    termsVersion: testTermsVersion,
    email,
    password: 'abc123',
    fullName: 'Public Test Customer',
  }

  const missingTermsAcceptance = await apiRequest('/api/auth/signup', {
    method: 'POST',
    body: { ...baseSignup, termsAccepted: false, phone: '9876543210' },
  })
  assert.equal(missingTermsAcceptance.response.status, 400)
  assert.equal(missingTermsAcceptance.body.code, 'TERMS_ACCEPTANCE_REQUIRED')

  const staleTermsVersion = await apiRequest('/api/auth/signup', {
    method: 'POST',
    body: { ...baseSignup, termsVersion: '2026-01-01-v1', phone: '9876543210' },
  })
  assert.equal(staleTermsVersion.response.status, 400)
  assert.equal(staleTermsVersion.body.code, 'TERMS_ACCEPTANCE_REQUIRED')

  const shortPassword = await apiRequest('/api/auth/signup', {
    method: 'POST',
    body: { ...baseSignup, email: `short-password-${process.pid}@example.test`, password: 'abc12', phone: '9876543210' },
  })
  assert.equal(shortPassword.response.status, 400)

  const missingPhone = await apiRequest('/api/auth/signup', {
    method: 'POST',
    body: baseSignup,
  })
  assert.equal(missingPhone.response.status, 400)

  const invalidPhone = await apiRequest('/api/auth/signup', {
    method: 'POST',
    body: { ...baseSignup, phone: '12345' },
  })
  assert.equal(invalidPhone.response.status, 400)

  const phone = `9${String(process.pid).slice(-8).padStart(8, '0')}8`
  const signup = await apiRequest('/api/auth/signup', {
    method: 'POST',
    body: { ...baseSignup, phone },
  })
  assert.equal(signup.response.status, 201, signup.body?.error)
  assert.equal(signup.body.user.role, 'customer')
  assert.equal(signup.body.user.pharmacyId, null)
  const customerConsent = await testPoolRawQuery(
    `SELECT terms_accepted_at IS NOT NULL AS accepted,
       terms_accepted_version AS version
     FROM user_accounts WHERE id = $1`,
    [signup.body.user.id],
  )
  assert.deepEqual(customerConsent.rows, [{ accepted: true, version: testTermsVersion }])

  const duplicate = await apiRequest('/api/auth/signup', {
    method: 'POST',
    body: { ...baseSignup, email: email.toUpperCase(), phone: `9${String(process.pid).slice(-8).padStart(8, '0')}7` },
  })
  assert.equal(duplicate.response.status, 409)

  const ownerAccess = await apiRequest('/api/owner/dashboard?range=week', { token: signup.body.token })
  assert.equal(ownerAccess.response.status, 403)
  const adminAccess = await apiRequest('/api/admin/overview', { token: signup.body.token })
  assert.equal(adminAccess.response.status, 403)
  const adminDirectoryAccess = await apiRequest('/api/admin/pharmacies', { token: signup.body.token })
  assert.equal(adminDirectoryAccess.response.status, 403)
  const adminAuditAccess = await apiRequest('/api/admin/audit', { token: signup.body.token })
  assert.equal(adminAuditAccess.response.status, 403)
})

test('pharmacy staff accounts are scoped, permissioned, credential-gated, and revocable', async () => {
  const customerStaffCreation = await apiRequest('/api/owner/staff', {
    token: customerSession.token,
    method: 'POST',
    body: {
      fullName: 'Unauthorized Staff',
      email: `unauthorized-staff-${process.pid}@example.test`,
      role: 'cashier',
      password: 'unauthorized-temporary-password',
    },
  })
  assert.equal(customerStaffCreation.response.status, 403)
  const injectedStaffRole = await apiRequest('/api/owner/staff', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      fullName: 'Injected Administrator',
      email: `injected-admin-${process.pid}@example.test`,
      role: 'admin',
      password: 'injected-admin-temporary-password',
    },
  })
  assert.equal(injectedStaffRole.response.status, 400)

  const shortTemporaryPassword = await apiRequest('/api/owner/staff', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      fullName: 'Short Password Staff',
      email: `short-password-staff-${process.pid}@example.test`,
      role: 'cashier',
      password: 'abc12',
    },
  })
  assert.equal(shortTemporaryPassword.response.status, 400)

  const cashierCreated = await apiRequest('/api/owner/staff', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      fullName: 'Test Cashier',
      email: `cashier-${process.pid}@example.test`,
      phone: '5550101',
      role: 'cashier',
      password: 'temp12',
    },
  })
  assert.equal(cashierCreated.response.status, 201, cashierCreated.body?.error)
  assert.equal(Object.hasOwn(cashierCreated.body, 'password'), false)
  assert.equal(cashierCreated.body.credentialStatus, 'not_required')
  const otherPharmacyStaff = await apiRequest('/api/owner/staff', { token: otherOwnerSession.token })
  assert.equal(otherPharmacyStaff.response.status, 200)
  assert.deepEqual(otherPharmacyStaff.body, [])

  const cashierLogin = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: {
      email: cashierCreated.body.email,
      password: 'temp12',
    },
  })
  assert.equal(cashierLogin.response.status, 200, cashierLogin.body?.error)
  assert.equal(cashierLogin.body.user.mustChangePassword, true)
  const blockedBeforePasswordChange = await apiRequest('/api/owner/pos/sales', {
    token: cashierLogin.body.token,
  })
  assert.equal(blockedBeforePasswordChange.response.status, 403)
  const shortNewPassword = await apiRequest('/api/auth/password', {
    token: cashierLogin.body.token,
    method: 'POST',
    body: {
      currentPassword: 'temp12',
      newPassword: 'abc12',
    },
  })
  assert.equal(shortNewPassword.response.status, 400)
  const cashierPasswordChange = await apiRequest('/api/auth/password', {
    token: cashierLogin.body.token,
    method: 'POST',
    body: {
      currentPassword: 'temp12',
      newPassword: 'new123',
    },
  })
  assert.equal(cashierPasswordChange.response.status, 200, cashierPasswordChange.body?.error)
  const cashierSales = await apiRequest('/api/owner/pos/sales', { token: cashierLogin.body.token })
  assert.equal(cashierSales.response.status, 200)
  const cashierSettings = await apiRequest('/api/owner/marketplace-settings', {
    token: cashierLogin.body.token,
  })
  assert.equal(cashierSettings.response.status, 403)
  const cashierPrescriptions = await apiRequest('/api/owner/prescriptions', {
    token: cashierLogin.body.token,
  })
  assert.equal(cashierPrescriptions.response.status, 403)
  const cashierStaffList = await apiRequest('/api/owner/staff', { token: cashierLogin.body.token })
  assert.equal(cashierStaffList.response.status, 403)
  const cashierSelfElevation = await apiRequest(`/api/owner/staff/${cashierCreated.body.id}`, {
    token: cashierLogin.body.token,
    method: 'PATCH',
    body: { role: 'pharmacy_owner' },
  })
  assert.equal(cashierSelfElevation.response.status, 403)
  const cashierEnquiries = await apiRequest('/api/owner/medicine-enquiries', { token: cashierLogin.body.token })
  assert.equal(cashierEnquiries.response.status, 403)
  const cashierEnquiryReply = await apiRequest('/api/owner/medicine-enquiries/1/messages', {
    token: cashierLogin.body.token,
    method: 'POST',
    body: { message: 'A cashier cannot reply to customer enquiries.' },
  })
  assert.equal(cashierEnquiryReply.response.status, 403)
  const foreignStaffUpdate = await apiRequest(`/api/owner/staff/${cashierCreated.body.id}`, {
    token: otherOwnerSession.token,
    method: 'PATCH',
    body: { isActive: false },
  })
  assert.equal(foreignStaffUpdate.response.status, 404)

  const inventoryCreated = await apiRequest('/api/owner/staff', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      fullName: 'Test Inventory',
      email: `inventory-${process.pid}@example.test`,
      role: 'inventory',
      password: 'inventory-temporary-password-2026',
    },
  })
  assert.equal(inventoryCreated.response.status, 201, inventoryCreated.body?.error)
  const inventoryLogin = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: {
      email: inventoryCreated.body.email,
      password: 'inventory-temporary-password-2026',
      role: 'pharmacy_staff',
    },
  })
  assert.equal(inventoryLogin.response.status, 200)
  const inventoryPasswordChange = await apiRequest('/api/auth/password', {
    token: inventoryLogin.body.token,
    method: 'POST',
    body: {
      currentPassword: 'inventory-temporary-password-2026',
      newPassword: 'inventory-long-term-password-2026',
    },
  })
  assert.equal(inventoryPasswordChange.response.status, 200)
  const inventoryMedicines = await apiRequest('/api/medicines', { token: inventoryLogin.body.token })
  assert.equal(inventoryMedicines.response.status, 200)
  const inventoryOwnerMedicines = await apiRequest('/api/owner/medicines', { token: inventoryLogin.body.token })
  assert.equal(inventoryOwnerMedicines.response.status, 200)
  const inventoryOwnerAnalytics = await apiRequest('/api/owner/analytics?period=day&channel=all&from=2026-01-01&to=2026-12-31', {
    token: inventoryLogin.body.token,
  })
  assert.equal(inventoryOwnerAnalytics.response.status, 403)
  const inventoryPos = await apiRequest('/api/owner/pos/sales', { token: inventoryLogin.body.token })
  assert.equal(inventoryPos.response.status, 403)
  const auditedMedicine = await createMedicine({ name: 'Staff Price Audit', stock: 2 })
  const openingMovement = await testPool.query(
    `SELECT actor_user_id::int AS "actorUserId"
     FROM stock_movements
     WHERE medicine_id = $1 AND movement_type = 'opening'`,
    [auditedMedicine.id],
  )
  assert.equal(openingMovement.rows[0]?.actorUserId, ownerSession.user.id)
  const movementFeed = await apiRequest('/api/owner/stock-movements', { token: ownerSession.token })
  assert.equal(movementFeed.response.status, 200)
  const attributedOpening = movementFeed.body.find((movement) => movement.medicineId === auditedMedicine.id)
  assert.equal(attributedOpening?.actorUserId, ownerSession.user.id)
  assert.equal(attributedOpening?.actorName, ownerSession.user.fullName)
  const priceUpdate = await apiRequest(`/api/medicines/${auditedMedicine.id}`, {
    token: inventoryLogin.body.token,
    method: 'PUT',
    body: {
      name: auditedMedicine.name,
      category: auditedMedicine.category,
      pack: auditedMedicine.pack,
      brandName: auditedMedicine.brandName,
      genericName: auditedMedicine.genericName,
      strength: auditedMedicine.strength,
      dosageForm: auditedMedicine.dosageForm,
      packQuantity: auditedMedicine.packQuantity,
      packUnit: auditedMedicine.packUnit,
      price: auditedMedicine.price + 1,
      reorderLevel: auditedMedicine.reorderLevel,
      sku: auditedMedicine.sku,
      manufacturer: auditedMedicine.manufacturer,
      gstRate: auditedMedicine.gstRate,
      hsnCode: auditedMedicine.hsnCode,
      prescriptionRequired: auditedMedicine.prescriptionRequired,
      description: auditedMedicine.description,
      imageUrl: auditedMedicine.imageUrl,
    },
  })
  assert.equal(priceUpdate.response.status, 200, priceUpdate.body?.error)
  const priceAudit = await testPool.query(
    `SELECT actor, actor_user_id::int AS "actorUserId", details FROM audit_events
     WHERE action = 'medicine_price_changed' AND entity_id = $1`,
    [auditedMedicine.id],
  )
  assert.equal(priceAudit.rows[0]?.actor, inventoryCreated.body.email)
  assert.equal(priceAudit.rows[0]?.actorUserId, inventoryLogin.body.user.id)
  assert.equal(priceAudit.rows[0]?.details.oldPrice, auditedMedicine.price)
  assert.equal(priceAudit.rows[0]?.details.newPrice, auditedMedicine.price + 1)

  await testPool.query(
    "UPDATE pharmacies SET approval_status = 'approved' WHERE id = $1",
    [ownerSession.user.pharmacyId],
  )
  const pharmacistCreated = await apiRequest('/api/owner/staff', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      fullName: 'Test Pharmacist',
      email: `pharmacist-${process.pid}@example.test`,
      role: 'pharmacist',
      pharmacistRegistrationNumber: `REG-${process.pid}`,
      password: 'pharmacist-temporary-password-2026',
    },
  })
  assert.equal(pharmacistCreated.response.status, 201, pharmacistCreated.body?.error)
  assert.equal(pharmacistCreated.body.credentialStatus, 'pending')
  const pharmacistLogin = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: {
      email: pharmacistCreated.body.email,
      password: 'pharmacist-temporary-password-2026',
      role: 'pharmacy_staff',
    },
  })
  assert.equal(pharmacistLogin.response.status, 200)
  const pharmacistPasswordChange = await apiRequest('/api/auth/password', {
    token: pharmacistLogin.body.token,
    method: 'POST',
    body: {
      currentPassword: 'pharmacist-temporary-password-2026',
      newPassword: 'pharmacist-long-term-password-2026',
    },
  })
  assert.equal(pharmacistPasswordChange.response.status, 200)
  const pendingPharmacistAccess = await apiRequest('/api/owner/prescriptions', {
    token: pharmacistLogin.body.token,
  })
  assert.equal(pendingPharmacistAccess.response.status, 403)
  const pendingPharmacistDecision = await apiRequest('/api/owner/prescriptions/99999999/review', {
    token: pharmacistLogin.body.token,
    method: 'POST',
    body: { decision: 'approved', reason: 'Unverified access attempt' },
  })
  assert.equal(pendingPharmacistDecision.response.status, 403)
  const pendingPharmacistAccessStatus = await apiRequest('/api/owner/prescriptions/access', {
    token: pharmacistLogin.body.token,
  })
  assert.equal(pendingPharmacistAccessStatus.response.status, 200)
  assert.equal(pendingPharmacistAccessStatus.body.reviewAuthorized, false)
  assert.match(pendingPharmacistAccessStatus.body.restrictionReason, /verified/i)
  assert.equal(typeof pendingPharmacistAccessStatus.body.secureDocumentUploadsAvailable, 'boolean')
  assert.equal(pendingPharmacistAccessStatus.response.headers.get('cache-control'), 'no-store')
  const pendingPharmacistEnquiries = await apiRequest('/api/owner/medicine-enquiries', {
    token: pharmacistLogin.body.token,
  })
  assert.equal(pendingPharmacistEnquiries.response.status, 200, pendingPharmacistEnquiries.body?.error)

  const verified = await apiRequest(`/api/owner/staff/${pharmacistCreated.body.id}`, {
    token: ownerSession.token,
    method: 'PATCH',
    body: {
      credentialDecision: 'verified',
      credentialVerificationNote: 'Registration checked against the state register.',
    },
  })
  assert.equal(verified.response.status, 200, verified.body?.error)
  assert.equal(verified.body.credentialStatus, 'verified')
  const stalePharmacistSession = await apiRequest('/api/auth/session', {
    token: pharmacistLogin.body.token,
  })
  assert.equal(stalePharmacistSession.response.status, 401)

  const verifiedLogin = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: {
      email: pharmacistCreated.body.email,
      password: 'pharmacist-long-term-password-2026',
      role: 'pharmacy_staff',
    },
  })
  assert.equal(verifiedLogin.response.status, 200)
  const verifiedPharmacistAccess = await apiRequest('/api/owner/prescriptions', {
    token: verifiedLogin.body.token,
  })
  assert.equal(verifiedPharmacistAccess.response.status, 200, verifiedPharmacistAccess.body?.error)
  const verifiedPharmacistAccessStatus = await apiRequest('/api/owner/prescriptions/access', {
    token: verifiedLogin.body.token,
  })
  assert.equal(verifiedPharmacistAccessStatus.response.status, 200)
  assert.equal(verifiedPharmacistAccessStatus.body.reviewAuthorized, true)
  assert.equal(verifiedPharmacistAccessStatus.body.restrictionReason, null)

  const deactivated = await apiRequest(`/api/owner/staff/${pharmacistCreated.body.id}`, {
    token: ownerSession.token,
    method: 'PATCH',
    body: { isActive: false },
  })
  assert.equal(deactivated.response.status, 200)
  const revokedSession = await apiRequest('/api/owner/prescriptions', {
    token: verifiedLogin.body.token,
  })
  assert.equal(revokedSession.response.status, 401)
  const reactivated = await apiRequest(`/api/owner/staff/${pharmacistCreated.body.id}`, {
    token: ownerSession.token,
    method: 'PATCH',
    body: { isActive: true },
  })
  assert.equal(reactivated.response.status, 200)
  const revokedSessionStaysRevoked = await apiRequest('/api/auth/session', {
    token: verifiedLogin.body.token,
  })
  assert.equal(revokedSessionStaysRevoked.response.status, 401)

  const audit = await testPool.query(
    `SELECT action, actor_user_id::int AS "actorUserId" FROM audit_events
     WHERE entity_type = 'staff' AND entity_id = $1
       AND action IN ('pharmacist_credential_verified', 'pharmacy_staff_deactivated')`,
    [pharmacistCreated.body.id],
  )
  assert.deepEqual(new Set(audit.rows.map((row) => row.action)), new Set([
    'pharmacist_credential_verified',
    'pharmacy_staff_deactivated',
  ]))
  assert.ok(audit.rows.every((row) => row.actorUserId === ownerSession.user.id))
})

test('POS sales share stock, create an invoice and replay idempotently', async () => {
  const medicine = await createMedicine({ name: 'POS Shared Inventory', stock: 3, price: 12 })
  await testPool.query('UPDATE medicines SET gst_rate = 18 WHERE id = $1', [medicine.id])
  const idempotencyKey = randomUUID()
  const saleRequest = {
    token: ownerSession.token,
    method: 'POST',
    body: { items: [{ medicineId: medicine.id, quantity: 2 }], paymentMethod: 'cash' },
    idempotencyKey,
  }
  const sale = await apiRequest('/api/owner/pos/sales', saleRequest)
  assert.equal(sale.response.status, 201, `${sale.body?.error ?? ''}\n${apiOutput}`)
  assert.equal(sale.body.channel, 'POS')
  assert.equal(sale.body.status, 'delivered')
  assert.equal(sale.body.paymentStatus, 'paid')
  assert.equal(sale.body.invoice.currency, 'INR')
  assert.equal(sale.body.invoice.subtotal, 24)
  assert.equal(sale.body.invoice.discountAmount, 0)
  assert.equal(sale.body.invoice.deliveryFee, 0)
  assert.equal(sale.body.invoice.taxAmount, 4.32)
  assert.equal(sale.body.invoice.total, 28.32)
  assert.equal(sale.body.items[0].baseUnitQuantity, 20)

  const replay = await apiRequest('/api/owner/pos/sales', saleRequest)
  assert.equal(replay.response.status, 200, replay.body?.error)
  assert.equal(replay.body.id, sale.body.id)
  const reusedKey = await apiRequest('/api/owner/pos/sales', {
    ...saleRequest,
    body: { ...saleRequest.body, items: [{ medicineId: medicine.id, quantity: 1 }] },
  })
  assert.equal(reusedKey.response.status, 409)
  const saved = await testPool.query(
    `SELECT m.stock, b.quantity_remaining, COUNT(DISTINCT o.id)::int AS orders,
       COUNT(DISTINCT p.id)::int AS payments, COUNT(DISTINCT i.id)::int AS invoices
     FROM medicines m
     JOIN inventory_batches b ON b.medicine_id = m.id
     JOIN sales_order_items oi ON oi.medicine_id = m.id
     JOIN sales_orders o ON o.id = oi.order_id
     LEFT JOIN payments p ON p.order_id = o.id
     LEFT JOIN invoices i ON i.order_id = o.id
     WHERE m.id = $1
     GROUP BY m.id, b.id`,
    [medicine.id],
  )
  assert.deepEqual(saved.rows.map(({ stock, quantity_remaining, orders, payments, invoices }) => ({
    stock, quantity_remaining, orders, payments, invoices,
  })), [{ stock: 1, quantity_remaining: 1, orders: 1, payments: 1, invoices: 1 }])

  const invoice = await apiRequest(`/api/owner/pos/sales/${sale.body.id}/invoice`, { token: ownerSession.token })
  assert.equal(invoice.response.status, 200)
  assert.equal(invoice.body.invoiceNumber, sale.body.invoice.invoiceNumber)
  assert.equal(invoice.body.discountAmount, 0)
  assert.equal(invoice.body.items[0].discountAmount, 0)

  const upiMedicine = await createMedicine({ name: 'POS UPI Evidence', stock: 1 })
  const upiSale = await apiRequest('/api/owner/pos/sales', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      items: [{ medicineId: upiMedicine.id, quantity: 1 }],
      paymentMethod: 'upi',
      paymentReference: 'counter-ref-123',
    },
    idempotencyKey: randomUUID(),
  })
  assert.equal(upiSale.response.status, 201, upiSale.body?.error)
  assert.equal(upiSale.body.paymentStatus, 'pending')
  const payment = await testPool.query(
    'SELECT status, reference FROM payments WHERE order_id = $1',
    [upiSale.body.id],
  )
  assert.deepEqual(payment.rows[0], { status: 'pending', reference: 'counter-ref-123' })
  const invoiceRows = await apiRequest('/api/owner/invoices', { token: ownerSession.token })
  assert.equal(invoiceRows.response.status, 200)
  const posInvoice = invoiceRows.body.find((invoice) => invoice.orderId === upiSale.body.id)
  assert.equal(posInvoice?.channel, 'POS')
  assert.equal(posInvoice?.paymentStatus, 'pending')
})

test('online order invoices reconcile and are pharmacy-scoped', async () => {
  const medicine = await createMedicine({ name: 'Online Invoice Snapshot', stock: 1, price: 20.25 })
  const order = await apiRequest('/api/orders', {
    token: customerSession.token,
    method: 'POST',
    body: orderBody(medicine),
    idempotencyKey: randomUUID(),
  })
  assert.equal(order.response.status, 201, order.body?.error)
  const invoiceList = await apiRequest('/api/owner/invoices', { token: ownerSession.token })
  assert.equal(invoiceList.response.status, 200)
  const invoiceRow = invoiceList.body.find((invoice) => invoice.orderId === order.body.id)
  assert.ok(invoiceRow)
  assert.equal(invoiceRow.channel, 'ONLINE')
  assert.ok(Number.isFinite(Date.parse(invoiceRow.issuedAt)))
  assert.equal(invoiceRow.subtotal, order.body.subtotal)
  assert.equal(invoiceRow.discountAmount, order.body.discountAmount)
  assert.equal(invoiceRow.taxAmount, order.body.taxAmount)
  assert.equal(invoiceRow.deliveryFee, order.body.deliveryFee)
  assert.equal(invoiceRow.total, order.body.total)

  const invoice = await apiRequest(`/api/owner/invoices/${invoiceRow.id}`, { token: ownerSession.token })
  assert.equal(invoice.response.status, 200)
  assert.equal(invoice.body.items[0].name, medicine.name)
  assert.equal(invoice.body.items[0].taxAmount, order.body.taxAmount)
  assert.equal(invoice.body.items[0].lineTotal, order.body.subtotal + order.body.taxAmount)
  assert.equal(
    invoice.body.subtotal - invoice.body.discountAmount + invoice.body.taxAmount + invoice.body.deliveryFee,
    invoice.body.total,
  )
  const otherOwnerInvoice = await apiRequest(`/api/owner/invoices/${invoiceRow.id}`, {
    token: otherOwnerSession.token,
  })
  assert.equal(otherOwnerInvoice.response.status, 404)
  const otherOwnerInvoiceList = await apiRequest('/api/owner/invoices', { token: otherOwnerSession.token })
  assert.equal(otherOwnerInvoiceList.response.status, 200)
  assert.equal(otherOwnerInvoiceList.body.some((invoice) => invoice.id === invoiceRow.id), false)
})

test('pharmacy discounts are scoped and finance reports withhold incomplete COGS', async () => {
  const discount = await apiRequest('/api/owner/discounts', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      code: 'LOCAL10',
      campaignName: 'Local pharmacy offer',
      description: 'Ten percent off',
      discountType: 'percentage',
      discountValue: 10,
      minimumOrder: 0,
      isActive: true,
    },
  })
  assert.equal(discount.response.status, 201, discount.body?.error)
  assert.deepEqual(discount.body.medicineIds, [])
  const invalidCampaignDate = await apiRequest('/api/owner/discounts', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      code: 'BADDATE',
      discountType: 'percentage',
      discountValue: 10,
      startsAt: 'not-a-date',
    },
  })
  assert.equal(invalidCampaignDate.response.status, 400)
  const otherOwnerDiscounts = await apiRequest('/api/owner/discounts', { token: otherOwnerSession.token })
  assert.equal(otherOwnerDiscounts.response.status, 200)
  assert.deepEqual(otherOwnerDiscounts.body, [])
  const foreignUpdate = await apiRequest(`/api/owner/discounts/${discount.body.id}`, {
    token: otherOwnerSession.token,
    method: 'PATCH',
    body: { isActive: false },
  })
  assert.equal(foreignUpdate.response.status, 404)

  const pharmacyMedicine = await createMedicine({ name: 'Discount Scope A', stock: 2, price: 50 })
  const secondPharmacyMedicine = await createMedicine({ name: 'Discount Scope A2', stock: 2, price: 30 })
  const selectedProductCampaign = await apiRequest('/api/owner/discounts', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      code: 'TARGET20',
      campaignName: 'Selected product offer',
      discountType: 'percentage',
      discountValue: 20,
      minimumOrder: 0,
      medicineIds: [pharmacyMedicine.id],
    },
  })
  assert.equal(selectedProductCampaign.response.status, 201, selectedProductCampaign.body?.error)
  const updatedProductCampaign = await apiRequest(`/api/owner/discounts/${selectedProductCampaign.body.id}`, {
    token: ownerSession.token,
    method: 'PATCH',
    body: {
      code: 'TARGET20',
      campaignName: 'Updated selected product offer',
      discountType: 'percentage',
      discountValue: 20,
      minimumOrder: 0,
      startsAt: null,
      expiresAt: null,
      isActive: true,
      medicineIds: [secondPharmacyMedicine.id],
    },
  })
  assert.equal(updatedProductCampaign.response.status, 200, updatedProductCampaign.body?.error)
  assert.deepEqual(updatedProductCampaign.body.medicineIds, [secondPharmacyMedicine.id])
  const ownerDiscounts = await apiRequest('/api/owner/discounts', { token: ownerSession.token })
  assert.deepEqual(
    ownerDiscounts.body.find((item) => item.id === selectedProductCampaign.body.id).medicineIds,
    [secondPharmacyMedicine.id],
  )

  const pharmacyQuote = await apiRequest('/api/checkout/quote', {
    token: customerSession.token,
    method: 'POST',
    body: {
      items: [{ medicineId: pharmacyMedicine.id, quantity: 1 }],
      paymentMethod: 'Cash on Delivery',
      fulfillmentMethod: 'pickup',
      discountCode: 'LOCAL10',
    },
  })
  assert.equal(pharmacyQuote.response.status, 200, pharmacyQuote.body?.error)
  assert.equal(pharmacyQuote.body.discountAmount, 5)
  const selectedProductQuote = await apiRequest('/api/checkout/quote', {
    token: customerSession.token,
    method: 'POST',
    body: {
      items: [
        { medicineId: pharmacyMedicine.id, quantity: 1 },
        { medicineId: secondPharmacyMedicine.id, quantity: 1 },
      ],
      paymentMethod: 'Cash on Delivery',
      fulfillmentMethod: 'pickup',
      discountCode: 'TARGET20',
    },
  })
  assert.equal(selectedProductQuote.response.status, 200, selectedProductQuote.body?.error)
  assert.equal(selectedProductQuote.body.discountAmount, 6)
  assert.equal(selectedProductQuote.body.items.find((item) => item.medicineId === pharmacyMedicine.id).discountAmount, 0)
  assert.equal(selectedProductQuote.body.items.find((item) => item.medicineId === secondPharmacyMedicine.id).discountAmount, 6)
  const ineligibleProductQuote = await apiRequest('/api/checkout/quote', {
    token: customerSession.token,
    method: 'POST',
    body: {
      items: [{ medicineId: pharmacyMedicine.id, quantity: 1 }],
      paymentMethod: 'Cash on Delivery',
      fulfillmentMethod: 'pickup',
      discountCode: 'TARGET20',
    },
  })
  assert.equal(ineligibleProductQuote.response.status, 400)
  const freshPharmacyQuote = await apiRequest('/api/checkout/quote', {
    token: customerSession.token,
    method: 'POST',
    body: {
      items: [{ medicineId: pharmacyMedicine.id, quantity: 1 }],
      paymentMethod: 'Cash on Delivery',
      fulfillmentMethod: 'pickup',
      discountCode: 'LOCAL10',
    },
  })
  assert.equal(freshPharmacyQuote.response.status, 200, freshPharmacyQuote.body?.error)
  const quotedOrder = await apiRequest('/api/orders', {
    token: customerSession.token,
    method: 'POST',
    body: {
      items: [{ medicineId: pharmacyMedicine.id, quantity: 1 }],
      paymentMethod: 'Cash on Delivery',
      fulfillmentMethod: 'pickup',
      discountCode: 'LOCAL10',
      quoteId: freshPharmacyQuote.body.quoteId,
    },
    idempotencyKey: randomUUID(),
  })
  assert.equal(quotedOrder.response.status, 201, quotedOrder.body?.error)
  const quotedInvoice = await testPool.query(
    `SELECT subtotal::float8 AS subtotal, discount_amount::float8 AS discount,
       tax_amount::float8 AS tax, delivery_fee::float8 AS delivery, total::float8 AS total
     FROM invoices WHERE order_id = $1 AND pharmacy_id = $2`,
    [quotedOrder.body.id, pharmacyMedicine.pharmacyId],
  )
  assert.equal(quotedInvoice.rowCount, 1)
  assert.equal(quotedInvoice.rows[0].discount, 5)
  assert.equal(
    quotedInvoice.rows[0].subtotal - quotedInvoice.rows[0].discount +
      quotedInvoice.rows[0].tax + quotedInvoice.rows[0].delivery,
    quotedInvoice.rows[0].total,
  )

  await testPool.query(
    "UPDATE pharmacies SET approval_status = 'approved' WHERE id = $1",
    [otherOwnerSession.user.pharmacyId],
  )
  const otherPharmacyMedicine = await createMedicine({
    name: 'Discount Scope B',
    stock: 2,
    price: 50,
    token: otherOwnerSession.token,
  })
  const crossPharmacyProductCampaign = await apiRequest('/api/owner/discounts', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      code: 'FOREIGN10',
      discountType: 'percentage',
      discountValue: 10,
      medicineIds: [otherPharmacyMedicine.id],
    },
  })
  assert.equal(crossPharmacyProductCampaign.response.status, 400)
  const foreignQuote = await apiRequest('/api/checkout/quote', {
    token: customerSession.token,
    method: 'POST',
    body: {
      items: [{ medicineId: otherPharmacyMedicine.id, quantity: 1 }],
      paymentMethod: 'Cash on Delivery',
      fulfillmentMethod: 'pickup',
      discountCode: 'LOCAL10',
    },
  })
  assert.equal(foreignQuote.response.status, 400)

  await testPool.query(
    `UPDATE sales_orders SET created_at = date_trunc('day', now()) - INTERVAL '2 days'
     WHERE pharmacy_id = $1 AND order_channel = 'POS'`,
    [ownerSession.user.pharmacyId],
  )
  const knownCostMedicine = await createMedicine({ name: 'Known Batch Cost', stock: 1, price: 40 })
  await testPool.query(
    `UPDATE inventory_batches
     SET purchase_price = 12.3, purchase_cost_known = true
     WHERE medicine_id = $1`,
    [knownCostMedicine.id],
  )
  const paidKnownSale = await apiRequest('/api/owner/pos/sales', {
    token: ownerSession.token,
    method: 'POST',
    body: { items: [{ medicineId: knownCostMedicine.id, quantity: 1 }], paymentMethod: 'cash' },
    idempotencyKey: randomUUID(),
  })
  assert.equal(paidKnownSale.response.status, 201, paidKnownSale.body?.error)
  const knownAllocation = await testPool.query(
    'SELECT unit_cost_at_sale::float8 AS cost FROM order_item_batch_allocations WHERE order_item_id IN (SELECT id FROM sales_order_items WHERE order_id = $1)',
    [paidKnownSale.body.id],
  )
  assert.deepEqual(knownAllocation.rows, [{ cost: 12.3 }])
  const todayResult = await testPool.query('SELECT CURRENT_DATE::text AS today')
  const today = todayResult.rows[0].today
  const knownAnalytics = await apiRequest(
    `/api/owner/analytics?period=day&channel=POS&from=${today}&to=${today}`,
    { token: ownerSession.token },
  )
  assert.equal(knownAnalytics.response.status, 200, knownAnalytics.body?.error)
  assert.equal(knownAnalytics.body.totals.paidMerchandiseRevenue, 40)
  assert.equal(knownAnalytics.body.totals.cogs, 12.3)
  assert.equal(knownAnalytics.body.totals.grossProfit, 27.7)
  for (const row of knownAnalytics.body.series) {
    assert.match(row.periodStart, /^\d{4}-\d{2}-\d{2}$/)
  }

  const unknownCostMedicine = await createMedicine({ name: 'Unknown Batch Cost', stock: 1, price: 15 })
  const paidUnknownSale = await apiRequest('/api/owner/pos/sales', {
    token: ownerSession.token,
    method: 'POST',
    body: { items: [{ medicineId: unknownCostMedicine.id, quantity: 1 }], paymentMethod: 'cash' },
    idempotencyKey: randomUUID(),
  })
  assert.equal(paidUnknownSale.response.status, 201, paidUnknownSale.body?.error)
  const unknownAllocation = await testPool.query(
    'SELECT unit_cost_at_sale AS cost FROM order_item_batch_allocations WHERE order_item_id IN (SELECT id FROM sales_order_items WHERE order_id = $1)',
    [paidUnknownSale.body.id],
  )
  assert.deepEqual(unknownAllocation.rows, [{ cost: null }])
  const incompleteAnalytics = await apiRequest(
    `/api/owner/analytics?period=day&channel=POS&from=${today}&to=${today}`,
    { token: ownerSession.token },
  )
  assert.equal(incompleteAnalytics.response.status, 200, incompleteAnalytics.body?.error)
  assert.equal(incompleteAnalytics.body.totals.cogs, null)
  assert.equal(incompleteAnalytics.body.totals.grossProfit, null)
  assert.equal(incompleteAnalytics.body.totals.grossMarginPercent, null)
})

test('POS rejects prescription-only medicines without an approved prescription', async () => {
  const medicine = await createMedicine({
    name: 'POS Prescription Gate',
    stock: 1,
    prescriptionRequired: true,
  })
  const response = await apiRequest('/api/owner/pos/sales', {
    token: ownerSession.token,
    method: 'POST',
    body: { items: [{ medicineId: medicine.id, quantity: 1 }], paymentMethod: 'cash' },
    idempotencyKey: randomUUID(),
  })
  assert.equal(response.response.status, 409)
  const inventory = await testPool.query(
    `SELECT m.stock, b.quantity_remaining
     FROM medicines m JOIN inventory_batches b ON b.medicine_id = m.id
     WHERE m.id = $1`,
    [medicine.id],
  )
  assert.deepEqual(inventory.rows[0], { stock: 1, quantity_remaining: 1 })
})

test('online checkout and POS cannot both sell the same last unit', async () => {
  const medicine = await createMedicine({ name: 'Cross Channel Last Unit', stock: 1 })
  const [posSale, onlineOrder] = await Promise.all([
    apiRequest('/api/owner/pos/sales', {
      token: ownerSession.token,
      method: 'POST',
      body: { items: [{ medicineId: medicine.id, quantity: 1 }], paymentMethod: 'cash' },
      idempotencyKey: randomUUID(),
    }),
    apiRequest('/api/orders', {
      token: customerSession.token,
      method: 'POST',
      body: orderBody(medicine),
      idempotencyKey: randomUUID(),
    }),
  ])
  const statuses = [posSale.response.status, onlineOrder.response.status]
  assert.equal(statuses.filter((status) => status === 201).length, 1, JSON.stringify(statuses))
  assert.equal(statuses.filter((status) => status === 409).length, 1, JSON.stringify(statuses))
  const state = await testPool.query(
    `SELECT m.stock, b.quantity_remaining,
       COUNT(DISTINCT o.id)::int AS order_count
     FROM medicines m
     JOIN inventory_batches b ON b.medicine_id = m.id
     JOIN sales_order_items i ON i.medicine_id = m.id
     JOIN sales_orders o ON o.id = i.order_id
     WHERE m.id = $1
     GROUP BY m.id, b.id`,
    [medicine.id],
  )
  assert.deepEqual(state.rows[0], { stock: 0, quantity_remaining: 0, order_count: 1 })
})

function sanitizedApiOutput() {
  return apiOutput
    .slice(-6000)
    .replace(/postgres(?:ql)?:\/\/[^\s"'<>]+/gi, 'postgresql://[REDACTED]')
    .replace(/\b(password|secret|token|authorization)\s*([=:])\s*[^\s,;]+/gi, '$1$2[REDACTED]')
    .replace(/\b(DATABASE_URL(?:_UNPOOLED)?|PGPASSWORD)\s*=\s*[^\r\n]*/gi, '$1=[REDACTED]')
}

function captureApiOutput(chunk) {
  apiOutput = `${apiOutput}${chunk.toString()}`.slice(-8000)
}

function waitForProcessExit(child, timeoutMs) {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve(true)
  return new Promise((resolve) => {
    let settled = false
    const finish = (exited) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      child.removeListener('exit', onExit)
      child.removeListener('error', onError)
      resolve(exited)
    }
    const onExit = () => finish(true)
    const onError = () => finish(true)
    const timer = setTimeout(() => finish(false), timeoutMs)
    child.once('exit', onExit)
    child.once('error', onError)
  })
}

async function stopApiServer() {
  const child = apiProcess
  if (!child) return
  if (child.exitCode === null && child.signalCode === null) {
    child.kill('SIGTERM')
    if (!await waitForProcessExit(child, 5000)) {
      child.kill('SIGKILL')
      if (!await waitForProcessExit(child, 2000)) {
        throw new Error(`Order API process ${child.pid} did not stop after SIGKILL.`)
      }
    }
  }
  apiProcess = undefined
}

async function waitForApi({ expectUnready = false } = {}) {
  const timeoutMs = 30_000
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (apiSpawnError) {
      throw new Error(`Could not spawn order API: ${apiSpawnError.message}\n${sanitizedApiOutput()}`)
    }
    if (apiProcess.exitCode !== null || apiProcess.signalCode !== null) {
      throw new Error(
        `Order API exited before health check (code ${apiProcess.exitCode}, signal ${apiProcess.signalCode}).\n${sanitizedApiOutput()}`,
      )
    }
    try {
      const healthPath = expectUnready ? '/api/health/live' : '/api/health'
      const response = await fetch(`${apiBaseUrl}${healthPath}`, { signal: AbortSignal.timeout(1000) })
      if (response.ok) {
        const body = await response.json()
        if (body.status === 'ok') return
      }
    } catch (error) {
      if (error.name !== 'AbortError' && error.name !== 'TimeoutError' && apiProcess.exitCode !== null) {
        throw new Error(`Order API health probe failed: ${error.message}\n${sanitizedApiOutput()}`)
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error(
    `Order API did not become healthy within ${timeoutMs}ms (pid ${apiProcess.pid}).\n${sanitizedApiOutput()}`,
  )
}

async function startApiServer(deliveryCodeEnv = {}, options = {}) {
  const port = await findAvailablePort()
  apiBaseUrl = `http://127.0.0.1:${port}`
  apiOutput = ''
  apiSpawnError = undefined
  const apiEntrypoint = fileURLToPath(new URL('./index.mjs', import.meta.url))
  const bootstrap = `console.log('[order-test-api] child process entered'); await import(${JSON.stringify(pathToFileURL(apiEntrypoint).href)})`
  const apiEnvironment = createTestApiEnvironment(process.env, {
    databaseName,
    runId: testRunId,
    apiPort: port,
    databaseConfig: testDatabaseConfig,
    deliveryCodeSecret: deliveryCodeEnv.DELIVERY_CODE_SECRET || testDeliverySecret,
    deliveryCodeKeyVersion: deliveryCodeEnv.DELIVERY_CODE_KEY_VERSION || 'test-v1',
    deliveryCodePreviousKeys: deliveryCodeEnv.DELIVERY_CODE_PREVIOUS_KEYS
      ? JSON.parse(deliveryCodeEnv.DELIVERY_CODE_PREVIOUS_KEYS)
      : {},
  })
  for (const key of Object.keys(apiEnvironment)) {
    if (key.startsWith('AWS_') || key === 'OBJECT_STORAGE_BUCKET' || key === 'PRESCRIPTION_STORAGE_KEY') {
      delete apiEnvironment[key]
    }
  }
  apiEnvironment.PUSH_TOKEN_ENCRYPTION_KEY = testPushEncryptionKey
  apiEnvironment.MEDICINE_CATALOGUE_APPROVED_SOURCES = JSON.stringify([testCatalogueSource])
  apiEnvironment.CLAMAV_ENABLED = uploadIntegrationEnabled ? 'true' : 'false'
  apiEnvironment.CLAMSCAN_PATH = uploadIntegrationEnabled
    ? uploadScannerPath
    : 'scanner-must-not-run-in-disabled-mode'
  if (uploadIntegrationEnabled) {
    apiEnvironment.PRESCRIPTION_STORAGE_KEY = randomBytes(32).toString('hex')
    apiEnvironment.PHARMACY_VERIFICATION_STORAGE_KEY = randomBytes(32).toString('hex')
    apiEnvironment.PRESCRIPTION_STORAGE_DIR = join(uploadStorageRoot, 'private-prescriptions')
    apiEnvironment.PRODUCT_IMAGE_STORAGE_DIR = join(uploadStorageRoot, 'product-images')
    apiEnvironment.PHARMA_LOCAL_OBJECT_STORAGE_DIR = join(uploadStorageRoot, 'private-object-storage')
  }
  apiProcess = spawn(process.execPath, ['--input-type=module', '-e', bootstrap], {
    cwd: projectRoot,
    env: apiEnvironment,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  apiProcess.stdout.on('data', captureApiOutput)
  apiProcess.stderr.on('data', captureApiOutput)
  apiProcess.once('error', (error) => { apiSpawnError = error })
  try {
    await waitForApi(options)
    if (process.env.PHARMA_TEST_CAPTURE_STARTUP_LOGS === '1') {
      console.log(`[order-test-api] captured startup output:\n${sanitizedApiOutput()}`)
    }
    await assertTestDatabaseIdentity({ query: testPoolRawQuery }, databaseName, testRunId)
  } catch (error) {
    await stopApiServer()
    throw error
  }
}

before(async () => {
  if (uploadIntegrationEnabled) {
    uploadStorageRoot = await mkdtemp(join(tmpdir(), 'pharma-order-upload-test-'))
  }
  const adminIdentity = await adminPool.query('SELECT current_database() AS database_name')
  assert.equal(adminIdentity.rows[0]?.database_name, 'postgres')
  const collision = await adminPool.query(
    'SELECT EXISTS (SELECT 1 FROM pg_database WHERE datname = $1) AS exists',
    [databaseName],
  )
  assert.equal(collision.rows[0]?.exists, false, 'Disposable database name already exists.')
  await adminPool.query(`CREATE DATABASE "${databaseName}"`)
  databaseCreated = true
  testPool = new pg.Pool({
    ...testDatabaseConfig,
    database: databaseName,
    connectionTimeoutMillis: 3000,
  })
  testPoolRawQuery = testPool.query.bind(testPool)
  const identity = await testPoolRawQuery('SELECT current_database() AS database_name')
  assert.equal(identity.rows[0]?.database_name, databaseName)
  await testPoolRawQuery(
    `CREATE TABLE pharma_test_run_guard (
       singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
       run_id text NOT NULL
     )`,
  )
  await testPoolRawQuery(
    'INSERT INTO pharma_test_run_guard (singleton, run_id) VALUES (true, $1)',
    [testRunId],
  )
  testPool.query = async (...args) => {
    await assertTestDatabaseIdentity({ query: testPoolRawQuery }, databaseName, testRunId)
    return testPoolRawQuery(...args)
  }
  migrationPool = {
    async connect() {
      await assertTestDatabaseIdentity({ query: testPoolRawQuery }, databaseName, testRunId)
      return testPool.connect()
    },
  }
  const migrationRuns = await Promise.all([
    applyVersionedMigrations(migrationPool),
    applyVersionedMigrations(migrationPool),
  ])
  assert.equal(migrationRuns.filter((run) => run.applied.length > 0).length, 1)
  assert.deepEqual(await assertDatabaseSchemaReady(testPool), {
    ready: true,
    currentVersion: databaseMigrations.at(-1).version,
    pendingMigrations: [],
    historyError: null,
    missingRelations: [],
    missingColumns: [],
    missingTriggers: [],
  })

  for (const migration of databaseMigrations.slice(0, 5)) {
    assert.equal(migration.legacyChecksums.length, 1)
    await testPool.query(
      'UPDATE pharma_schema_migrations SET checksum = $2 WHERE version = $1',
      [migration.version, migration.legacyChecksums[0]],
    )
  }
  assert.equal((await assertDatabaseSchemaReady(testPool)).ready, true)
  assert.deepEqual((await applyVersionedMigrations(migrationPool)).applied, [])

  await testPool.query(
    `CREATE TABLE pharma_test_migration_preserved (value TEXT NOT NULL);
     INSERT INTO pharma_test_migration_preserved (value) VALUES ('preserve-existing-data')`,
  )
  await testPool.query('DROP TABLE pharma_schema_migrations')
  const adoptedMigrationRun = await applyVersionedMigrations(migrationPool)
  assert.deepEqual(adoptedMigrationRun.applied, databaseMigrations.slice(1).map(({ version }) => version))
  const baselineHistory = await testPool.query(
    `SELECT execution_kind FROM pharma_schema_migrations WHERE version = $1`,
    [databaseMigrations[0].version],
  )
  assert.deepEqual(baselineHistory.rows, [{ execution_kind: 'adopted' }])
  const preservedData = await testPool.query('SELECT value FROM pharma_test_migration_preserved')
  assert.deepEqual(preservedData.rows, [{ value: 'preserve-existing-data' }])
  await assertDatabaseSchemaReady(testPool)

  const checksumMismatch = databaseMigrations.map((migration, index) => (
    index === 1 ? { ...migration, checksum: 'a'.repeat(64) } : migration
  ))
  await assert.rejects(
    applyVersionedMigrations(migrationPool, checksumMismatch),
    (error) => error.code === 'DATABASE_MIGRATION_CHECKSUM_MISMATCH',
  )
  await assert.rejects(
    applyVersionedMigrations(migrationPool, [...databaseMigrations].reverse()),
    /strictly ordered versions and checksums/,
  )

  const rollbackVersion = '2026-12-17-test-rollback'
  const rollbackSql = `CREATE TABLE pharma_test_migration_rollback_probe (value INTEGER);
    INSERT INTO pharma_test_migration_rollback_probe VALUES (1);
    SELECT 1 / 0;`
  const rollbackMigration = {
    version: rollbackVersion,
    sql: rollbackSql,
    checksum: createHash('sha256').update(rollbackSql).digest('hex'),
  }
  await assert.rejects(
    applyVersionedMigrations(migrationPool, [...databaseMigrations, rollbackMigration]),
    (error) => {
      assert.equal(error.code, '22012')
      assert.equal(error.migrationVersion, rollbackVersion)
      return true
    },
  )
  const rollbackProbe = await testPool.query(
    `SELECT to_regclass('public.pharma_test_migration_rollback_probe') AS relation`,
  )
  const failedMigrationHistory = await testPool.query(
    'SELECT version FROM pharma_schema_migrations WHERE version = $1',
    [rollbackVersion],
  )
  assert.equal(rollbackProbe.rows[0].relation, null)
  assert.deepEqual(failedMigrationHistory.rows, [])

  await startApiServer()

  adminSession = await createAdminSession()
  ownerSession = await createSession('pharmacy_owner', 'owner')
  otherOwnerSession = await createSession('pharmacy_owner', 'otherOwner')
  customerSession = await createSession('customer', 'customer')
  secondCustomerSession = await createSession('customer', 'second')
})

after(async () => {
  let cleanupError
  try {
    await stopApiServer()
  } catch (error) {
    cleanupError = error
  }
  try {
    await testPool?.end()
    if (databaseCreated && !cleanupError) {
      const ownerPool = new pg.Pool({
        ...testDatabaseConfig,
        database: databaseName,
        connectionTimeoutMillis: 3000,
      })
      try {
        await assertTestDatabaseIdentity(ownerPool, databaseName, testRunId)
      } finally {
        await ownerPool.end()
      }
      const adminIdentity = await adminPool.query('SELECT current_database() AS database_name')
      assert.equal(adminIdentity.rows[0]?.database_name, 'postgres')
      await adminPool.query(
        'SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()',
        [databaseName],
      )
      await adminPool.query(`DROP DATABASE "${databaseName}"`)
      databaseCreated = false
    }
  } catch (error) {
    cleanupError ||= error
  } finally {
    if (uploadStorageRoot) {
      try {
        await rm(uploadStorageRoot, { recursive: true, force: true })
      } catch (error) {
        cleanupError ||= error
      }
    }
    await adminPool.end()
  }
  if (cleanupError) throw cleanupError
})

test('versioned migrations preserve legacy data and record an ordered checksum ledger', async () => {
  const history = await testPool.query(
    `SELECT version, ordinal, checksum, execution_kind
     FROM pharma_schema_migrations ORDER BY ordinal`,
  )
  assert.deepEqual(history.rows.map(({ version, ordinal, checksum, execution_kind }) => ({
    version,
    ordinal,
    checksum,
    execution_kind,
  })), databaseMigrations.map((migration, index) => ({
    version: migration.version,
    ordinal: index,
    checksum: migration.checksum,
    execution_kind: index === 0 ? 'adopted' : 'applied',
  })))
  const preservedData = await testPool.query('SELECT value FROM pharma_test_migration_preserved')
  assert.deepEqual(preservedData.rows, [{ value: 'preserve-existing-data' }])
})

test('pharmacy product listings stay hidden until approved and material edits require review again', async () => {
  const pharmacyOwner = await createApprovedDiscoveryPharmacy(
    `product-review-${randomUUID()}`,
    13.0827,
    80.2707,
  )
  const medicine = await createMedicine({
    name: `Pending Listing ${randomUUID()}`,
    stock: 5,
    token: pharmacyOwner.token,
    approveForCustomers: false,
  })
  assert.equal(medicine.customerListingStatus, 'pending')

  const catalog = await apiRequest(`/api/catalog/medicines?pharmacyId=${pharmacyOwner.user.pharmacyId}`)
  assert.equal(catalog.response.status, 200, catalog.body?.error)
  assert.equal(catalog.body.some((item) => item.id === medicine.id), false)
  const detail = await apiRequest(`/api/medicines/${medicine.id}`)
  assert.equal(detail.response.status, 404)

  const checkout = {
    items: [{ medicineId: medicine.id, quantity: 1 }],
    paymentMethod: 'Cash on Delivery',
    fulfillmentMethod: 'pickup',
  }
  const quote = await apiRequest('/api/checkout/quote', {
    token: customerSession.token,
    method: 'POST',
    body: checkout,
  })
  assert.equal(quote.response.status, 409)
  const order = await apiRequest('/api/orders', {
    token: customerSession.token,
    method: 'POST',
    body: orderBody(medicine),
    idempotencyKey: randomUUID(),
  })
  assert.equal(order.response.status, 409)
  assert.equal(order.body.code, 'MEDICINE_UNAVAILABLE')

  const pendingReviews = await apiRequest(
    `/api/admin/pharmacy-product-reviews?status=pending&search=${encodeURIComponent(medicine.name)}`,
    { token: adminSession.token },
  )
  assert.equal(pendingReviews.response.status, 200, pendingReviews.body?.error)
  assert.equal(pendingReviews.body.items.some((item) => item.id === medicine.id), true)

  const approved = await apiRequest(`/api/admin/pharmacy-product-reviews/${medicine.id}/decision`, {
    token: adminSession.token,
    method: 'POST',
    body: { decision: 'approved' },
  })
  assert.equal(approved.response.status, 200, approved.body?.error)
  assert.equal(approved.body.status, 'approved')
  const visibleCatalog = await apiRequest(`/api/catalog/medicines?pharmacyId=${pharmacyOwner.user.pharmacyId}`)
  assert.equal(visibleCatalog.body.some((item) => item.id === medicine.id), true)

  const catalogFields = {
    name: medicine.name,
    category: medicine.category,
    pack: medicine.pack,
    sku: medicine.sku,
    brandName: medicine.brandName,
    genericName: medicine.genericName,
    composition: medicine.composition ?? '',
    barcode: medicine.barcode ?? '',
    strength: medicine.strength,
    dosageForm: medicine.dosageForm,
    packQuantity: medicine.packQuantity,
    packUnit: medicine.packUnit,
    price: medicine.price + 1,
    mrp: medicine.mrp,
    reorderLevel: medicine.reorderLevel,
    manufacturer: medicine.manufacturer ?? '',
    gstRate: medicine.gstRate,
    hsnCode: medicine.hsnCode ?? '',
    prescriptionRequired: medicine.prescriptionRequired,
    description: medicine.description ?? '',
    imageUrl: medicine.imageUrl ?? '',
  }
  const priceEdit = await apiRequest(`/api/owner/medicines/${medicine.id}`, {
    token: pharmacyOwner.token,
    method: 'PATCH',
    body: catalogFields,
  })
  assert.equal(priceEdit.response.status, 200, priceEdit.body?.error)
  assert.equal(priceEdit.body.customerListingStatus, 'approved')

  const identityEdit = await apiRequest(`/api/owner/medicines/${medicine.id}`, {
    token: pharmacyOwner.token,
    method: 'PATCH',
    body: { ...catalogFields, name: `${medicine.name} Revised` },
  })
  assert.equal(identityEdit.response.status, 200, identityEdit.body?.error)
  assert.equal(identityEdit.body.customerListingStatus, 'pending')
  const hiddenAfterEdit = await apiRequest(`/api/medicines/${medicine.id}`)
  assert.equal(hiddenAfterEdit.response.status, 404)

  const missingReason = await apiRequest(`/api/admin/pharmacy-product-reviews/${medicine.id}/decision`, {
    token: adminSession.token,
    method: 'POST',
    body: { decision: 'rejected' },
  })
  assert.equal(missingReason.response.status, 400)
  const rejected = await apiRequest(`/api/admin/pharmacy-product-reviews/${medicine.id}/decision`, {
    token: adminSession.token,
    method: 'POST',
    body: { decision: 'rejected', reason: 'Product details do not match the submitted package.' },
  })
  assert.equal(rejected.response.status, 200, rejected.body?.error)
  assert.equal(rejected.body.status, 'rejected')
  assert.equal(rejected.body.reviewReason, 'Product details do not match the submitted package.')

  const resubmitted = await apiRequest(`/api/owner/medicines/${medicine.id}`, {
    token: pharmacyOwner.token,
    method: 'PATCH',
    body: { ...catalogFields, name: `${medicine.name} Corrected` },
  })
  assert.equal(resubmitted.response.status, 200, resubmitted.body?.error)
  assert.equal(resubmitted.body.customerListingStatus, 'pending')
  assert.equal(resubmitted.body.customerListingReviewReason, null)
})

test('health endpoints report schema readiness and correlate requests', async () => {
  const liveResponse = await fetch(`${apiBaseUrl}/api/health/live`)
  assert.equal(liveResponse.status, 200)
  assert.match(liveResponse.headers.get('x-request-id'), /^[0-9a-f-]{36}$/i)
  assert.equal(liveResponse.headers.get('cache-control'), 'no-store')
  assert.equal(liveResponse.headers.get('x-pharma-api-version'), '1')
  assert.deepEqual(await liveResponse.json(), { status: 'ok', apiContractVersion: '1' })

  const readyResponse = await fetch(`${apiBaseUrl}/api/health/ready`)
  assert.equal(readyResponse.status, 200)
  assert.match(readyResponse.headers.get('x-request-id'), /^[0-9a-f-]{36}$/i)
  assert.equal(readyResponse.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await readyResponse.json(), {
    status: 'ok',
    apiContractVersion: '1',
    schemaVersion: databaseMigrations.at(-1).version,
    database: 'ok',
    objectStorage: uploadIntegrationEnabled ? 'ok' : 'not-configured',
  })
})

test('scanner-disabled mode permits text enquiries but blocks every image submission', {
  skip: uploadIntegrationEnabled,
}, async () => {
  const pharmacyId = ownerSession.user.pharmacyId
  assert.ok(Number.isSafeInteger(pharmacyId) && pharmacyId > 0)
  const unauthenticatedCapability = await apiRequest('/api/me/prescriptions/capability')
  assert.equal(unauthenticatedCapability.response.status, 401)
  const uploadCapability = await apiRequest('/api/me/prescriptions/capability', { token: customerSession.token })
  assert.equal(uploadCapability.response.status, 200, uploadCapability.body?.error)
  assert.deepEqual(uploadCapability.body, {
    scannerEnabled: false,
    encryptionConfigured: false,
    uploadAvailable: false,
    medicineEnquiryImageUploadAvailable: false,
  })
  await testPool.query(
    "UPDATE pharmacies SET approval_status = 'approved' WHERE id = $1",
    [pharmacyId],
  )

  const unauthenticatedEnquiry = await apiMultipartRequest('/api/me/medicine-enquiries', {
    fields: { pharmacyId: String(pharmacyId), message: 'Is this available?' },
  })
  assert.equal(unauthenticatedEnquiry.response.status, 401)
  const emptyQuestion = await apiMultipartRequest('/api/me/medicine-enquiries', {
    token: customerSession.token,
    fields: { pharmacyId: String(pharmacyId), message: '' },
  })
  assert.equal(emptyQuestion.response.status, 400)
  await testPool.query(
    "UPDATE pharmacies SET approval_status = 'pending' WHERE id = $1",
    [pharmacyId],
  )
  try {
    const pendingPharmacyEnquiry = await apiMultipartRequest('/api/me/medicine-enquiries', {
      token: customerSession.token,
      fields: { pharmacyId: String(pharmacyId), message: 'Is this available?' },
    })
    assert.equal(pendingPharmacyEnquiry.response.status, 404)
  } finally {
    await testPool.query(
      "UPDATE pharmacies SET approval_status = 'approved' WHERE id = $1",
      [pharmacyId],
    )
  }

  const enquiryMessage = 'Subject: Availability\r\n\r\nIs this medicine available?'
  const textEnquiry = await apiMultipartRequest('/api/me/medicine-enquiries', {
    token: customerSession.token,
    fields: { pharmacyId: String(pharmacyId), message: enquiryMessage },
  })
  assert.equal(textEnquiry.response.status, 201, textEnquiry.body?.error)
  assert.equal(textEnquiry.body.message, 'Your question was sent to the selected pharmacy.')
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0])
  const replyImageAttempt = await apiMultipartRequest(`/api/me/medicine-enquiries/${textEnquiry.body.id}/messages`, {
    token: customerSession.token,
    fields: { message: 'Image attachment test' },
    file: { name: 'medicine.png', type: 'image/png', bytes: png },
  })
  assert.equal(replyImageAttempt.response.status, 503)
  assert.match(replyImageAttempt.body.error, /malware scanning is enabled/i)
  const enquiryList = await apiRequest('/api/me/medicine-enquiries', { token: customerSession.token })
  const enquirySummary = enquiryList.body.find(({ id }) => id === textEnquiry.body.id)
  assert.equal(enquirySummary.question, enquiryMessage)
  assert.equal(enquirySummary.status, 'open')
  const otherCustomerReply = await apiRequest(`/api/me/medicine-enquiries/${textEnquiry.body.id}/messages`, {
    token: secondCustomerSession.token,
    method: 'POST',
    body: { message: 'Unauthorized follow-up attempt.' },
  })
  assert.equal(otherCustomerReply.response.status, 404)
  const otherOwnerThread = await apiRequest(`/api/owner/medicine-enquiries/${textEnquiry.body.id}`, {
    token: otherOwnerSession.token,
  })
  assert.equal(otherOwnerThread.response.status, 404)
  const otherOwnerReply = await apiRequest(`/api/owner/medicine-enquiries/${textEnquiry.body.id}/messages`, {
    token: otherOwnerSession.token,
    method: 'POST',
    body: { message: 'This pharmacy must not access the enquiry.' },
  })
  assert.equal(otherOwnerReply.response.status, 404)
  const customerFollowup = await apiRequest(`/api/me/medicine-enquiries/${textEnquiry.body.id}/messages`, {
    token: customerSession.token,
    method: 'POST',
    body: { message: 'Please confirm the listed pack.' },
  })
  assert.equal(customerFollowup.response.status, 201, customerFollowup.body?.error)
  const openAfterFollowup = await apiRequest('/api/me/medicine-enquiries', { token: customerSession.token })
  assert.equal(openAfterFollowup.body.find(({ id }) => id === textEnquiry.body.id).status, 'open')
  const enquiryAudit = await testPool.query(
    `SELECT details FROM audit_events
     WHERE action = 'medicine_enquiry_created' AND entity_id = $1`,
    [textEnquiry.body.id],
  )
  assert.equal(enquiryAudit.rowCount, 1)
  assert.deepEqual(enquiryAudit.rows[0].details, { pharmacyId })

  const inboxBeforePharmacyReply = await apiRequest('/api/me/notifications', { token: customerSession.token })
  const unreadBeforePharmacyReply = inboxBeforePharmacyReply.body.unreadCount
  const unrelatedPrescription = await testPool.query(
    `INSERT INTO prescriptions
       (customer_account_id, pharmacy_id, original_filename, mime_type, file_size, status, document_deleted_at)
     VALUES ($1, $2, 'isolated-enquiry-test.pdf', 'application/pdf', 1, 'pending', now())
     RETURNING id`,
    [customerSession.user.id, pharmacyId],
  )
  const emptyPharmacyReply = await apiRequest(`/api/owner/medicine-enquiries/${textEnquiry.body.id}/messages`, {
    token: ownerSession.token,
    method: 'POST',
    body: { message: '   ' },
  })
  assert.equal(emptyPharmacyReply.response.status, 400)
  const pharmacyReplyText = 'Yes, please contact us for availability.'
  const pharmacyReply = await apiRequest(`/api/owner/medicine-enquiries/${textEnquiry.body.id}/messages`, {
    token: ownerSession.token,
    method: 'POST',
    body: { message: pharmacyReplyText },
  })
  assert.equal(pharmacyReply.response.status, 201, pharmacyReply.body?.error)
  const prescriptionAfterReply = await testPool.query(
    'SELECT status, reviewed_by_user_account_id FROM prescriptions WHERE id = $1',
    [unrelatedPrescription.rows[0].id],
  )
  assert.deepEqual(prescriptionAfterReply.rows[0], { status: 'pending', reviewed_by_user_account_id: null })
  await testPool.query('DELETE FROM prescriptions WHERE id = $1', [unrelatedPrescription.rows[0].id])
  const customerInboxAfterPharmacyReply = await apiRequest('/api/me/notifications', { token: customerSession.token })
  const enquiryNotifications = customerInboxAfterPharmacyReply.body.notifications.filter(
    ({ referenceType, referenceId }) => referenceType === 'medicine_enquiry' && referenceId === textEnquiry.body.id,
  )
  assert.equal(enquiryNotifications.length, 1)
  assert.equal(enquiryNotifications[0].type, 'enquiry_reply')
  assert.equal(enquiryNotifications[0].title, 'Pharmacy replied')
  const replyingPharmacy = await testPool.query('SELECT name FROM pharmacies WHERE id = $1', [pharmacyId])
  assert.equal(enquiryNotifications[0].pharmacyName, replyingPharmacy.rows[0].name)
  assert.equal(enquiryNotifications[0].message.includes(pharmacyReplyText), false)
  assert.equal(customerInboxAfterPharmacyReply.body.unreadCount, unreadBeforePharmacyReply + 1)
  const otherCustomerInbox = await apiRequest('/api/me/notifications', { token: secondCustomerSession.token })
  assert.equal(otherCustomerInbox.body.notifications.some(
    ({ referenceType, referenceId }) => referenceType === 'medicine_enquiry' && referenceId === textEnquiry.body.id,
  ), false)
  const unauthorizedNotificationRead = await apiRequest(`/api/me/notifications/${enquiryNotifications[0].id}`, {
    token: secondCustomerSession.token,
    method: 'PATCH',
  })
  assert.equal(unauthorizedNotificationRead.response.status, 404)
  const markedEnquiryRead = await apiRequest(`/api/me/notifications/${enquiryNotifications[0].id}`, {
    token: customerSession.token,
    method: 'PATCH',
  })
  assert.equal(markedEnquiryRead.response.status, 200)
  assert.equal(markedEnquiryRead.body.isRead, true)
  const customerInboxAfterEnquiryRead = await apiRequest('/api/me/notifications', { token: customerSession.token })
  assert.equal(customerInboxAfterEnquiryRead.body.unreadCount, unreadBeforePharmacyReply)
  assert.equal(
    customerInboxAfterEnquiryRead.body.notifications.find(({ id }) => id === enquiryNotifications[0].id).isRead,
    true,
  )
  const repliedEnquiryList = await apiRequest('/api/me/medicine-enquiries', { token: customerSession.token })
  const repliedSummary = repliedEnquiryList.body.find(({ id }) => id === textEnquiry.body.id)
  assert.equal(repliedSummary.status, 'answered')
  assert.equal(repliedSummary.lastSenderRole, 'pharmacy_owner')
  const otherCustomerList = await apiRequest('/api/me/medicine-enquiries', { token: secondCustomerSession.token })
  assert.equal(otherCustomerList.body.some(({ id }) => id === textEnquiry.body.id), false)
  const otherCustomerThread = await apiRequest(`/api/me/medicine-enquiries/${textEnquiry.body.id}`, {
    token: secondCustomerSession.token,
  })
  assert.equal(otherCustomerThread.response.status, 404)
  const persistedThread = await apiRequest(`/api/me/medicine-enquiries/${textEnquiry.body.id}`, {
    token: customerSession.token,
  })
  assert.equal(persistedThread.response.status, 200, persistedThread.body?.error)
  assert.equal(persistedThread.body.pharmacyApprovalStatus, 'approved')
  assert.deepEqual(persistedThread.body.messages.map(({ body }) => body), [
    enquiryMessage,
    'Please confirm the listed pack.',
    'Yes, please contact us for availability.',
  ])
  assert.ok(persistedThread.body.messages.every(({ createdAt }) => Number.isFinite(Date.parse(createdAt))))
  assert.equal(persistedThread.body.status, 'answered')
  assert.equal(persistedThread.body.messages.some(({ attachment }) => attachment), false)

  const disabledMessage = 'File uploads are disabled until malware scanning is enabled.'
  const enquiryImage = await apiMultipartRequest('/api/me/medicine-enquiries', {
    token: customerSession.token,
    fields: { pharmacyId: String(pharmacyId), message: 'Image attachment test' },
    file: { name: 'medicine.png', type: 'image/png', bytes: png },
  })
  assert.equal(enquiryImage.response.status, 503)
  assert.match(enquiryImage.body.error, /remove the image to send your text enquiry/i)

  const prescription = await apiMultipartRequest('/api/me/prescriptions', {
    token: customerSession.token,
    fields: { items: '[]' },
    file: { name: 'prescription.pdf', type: 'application/pdf', bytes: Buffer.from('%PDF-1.7') },
  })
  assert.equal(prescription.response.status, 503)
  assert.equal(prescription.body.error, disabledMessage)

  const productImage = await apiImageRequest('/api/owner/product-images', {
    token: ownerSession.token,
    contentType: 'image/png',
    bytes: png,
  })
  assert.equal(productImage.response.status, 503)
  assert.equal(productImage.body.error, disabledMessage)

  const upiImage = await apiMultipartRequest('/api/owner/marketplace-settings/upi-qr', {
    token: ownerSession.token,
    file: { name: 'upi.png', type: 'image/png', bytes: png },
  })
  assert.equal(upiImage.response.status, 503)
  assert.equal(upiImage.body.error, disabledMessage)

  const stored = await testPool.query(
    `SELECT
       (SELECT count(*)::int FROM medicine_enquiry_attachments) AS attachments,
       (SELECT count(*)::int FROM prescriptions) AS prescriptions,
       (SELECT count(*)::int FROM pharmacy_upi_qr_codes) AS upi_qr_codes`,
  )
  assert.deepEqual(stored.rows[0], { attachments: 0, prescriptions: 0, upi_qr_codes: 0 })
})

test('real ClamAV scans and retrieves medicine enquiry images', {
  skip: !uploadIntegrationEnabled,
}, async () => {
  const pharmacyId = ownerSession.user.pharmacyId
  await testPool.query(
    "UPDATE pharmacies SET approval_status = 'approved' WHERE id = $1",
    [pharmacyId],
  )
  const png = await sharp({
    create: {
      width: 24,
      height: 24,
      channels: 4,
      background: { r: 30, g: 130, b: 80, alpha: 1 },
    },
  }).png().toBuffer()
  const enquiry = await apiMultipartRequest('/api/me/medicine-enquiries', {
    token: customerSession.token,
    fields: { pharmacyId: String(pharmacyId), message: 'Can you identify this package?' },
    file: { name: 'medicine.png', type: 'image/png', bytes: png },
  })
  assert.equal(enquiry.response.status, 201, enquiry.body?.error)
  const firstThread = await apiRequest(`/api/me/medicine-enquiries/${enquiry.body.id}`, {
    token: customerSession.token,
  })
  assert.equal(firstThread.response.status, 200, firstThread.body?.error)
  assert.equal(firstThread.body.messages[0].attachments.length, 1)
  const initialAttachmentId = firstThread.body.messages[0].attachments[0].id
  const initialImage = await apiFileRequest(`/api/me/medicine-enquiries/attachments/${initialAttachmentId}/file`, {
    token: customerSession.token,
  })
  assert.equal(initialImage.response.status, 200)
  assert.deepEqual(initialImage.bytes, png)
  const pharmacyImage = await apiFileRequest(`/api/owner/medicine-enquiries/attachments/${initialAttachmentId}/file`, {
    token: ownerSession.token,
  })
  assert.equal(pharmacyImage.response.status, 200)
  assert.deepEqual(pharmacyImage.bytes, png)
  const otherCustomerImage = await apiFileRequest(`/api/me/medicine-enquiries/attachments/${initialAttachmentId}/file`, {
    token: secondCustomerSession.token,
  })
  assert.equal(otherCustomerImage.response.status, 404)

  const reply = await apiMultipartRequest(`/api/me/medicine-enquiries/${enquiry.body.id}/messages`, {
    token: customerSession.token,
    fields: { message: 'Here is a follow-up photo.' },
    file: { name: 'medicine-follow-up.png', type: 'image/png', bytes: png },
  })
  assert.equal(reply.response.status, 201, reply.body?.error)
  const repliedThread = await apiRequest(`/api/me/medicine-enquiries/${enquiry.body.id}`, {
    token: customerSession.token,
  })
  assert.equal(repliedThread.response.status, 200, repliedThread.body?.error)
  assert.equal(repliedThread.body.messages[1].body, 'Here is a follow-up photo.')
  assert.equal(repliedThread.body.messages[1].attachments.length, 1)
  const followUpId = repliedThread.body.messages[1].attachments[0].id
  const followUpImage = await apiFileRequest(`/api/me/medicine-enquiries/attachments/${followUpId}/file`, {
    token: customerSession.token,
  })
  assert.equal(followUpImage.response.status, 200)
  assert.deepEqual(followUpImage.bytes, png)
})

test('real ClamAV scans isolated product images and encrypted prescriptions with scoped retrieval', {
  skip: !uploadIntegrationEnabled,
}, async () => {
  assert.ok(uploadStorageRoot, 'The upload integration test requires isolated temporary storage.')
  const pharmacyId = ownerSession.user.pharmacyId
  await testPool.query(
    "UPDATE pharmacies SET approval_status = 'approved' WHERE id = $1",
    [pharmacyId],
  )
  const otherPharmacyId = otherOwnerSession.user.pharmacyId
  await testPool.query(
    "UPDATE pharmacies SET approval_status = 'approved' WHERE id = $1",
    [otherPharmacyId],
  )
  await testPool.query(
    `INSERT INTO pharmacy_verifications
       (pharmacy_id, license_number, authorized_pharmacist_name,
        authorized_pharmacist_registration, reviewed_at, reviewed_by, decision)
     VALUES ($1, 'TEST-LICENSE', $2, 'TEST-REGISTRATION', now(), $3, 'approved')`,
    [pharmacyId, ownerSession.user.fullName, adminSession.user.id],
  )
  await testPool.query(
    `INSERT INTO pharmacy_verifications
       (pharmacy_id, license_number, authorized_pharmacist_name,
        authorized_pharmacist_registration, reviewed_at, reviewed_by, decision)
     VALUES ($1, $2, $3, $4, now(), $5, 'approved')`,
    [
      otherPharmacyId,
      `TEST-LICENSE-${otherPharmacyId}`,
      otherOwnerSession.user.fullName,
      `TEST-REGISTRATION-${otherPharmacyId}`,
      adminSession.user.id,
    ],
  )

  const capability = await apiRequest('/api/me/prescriptions/capability', {
    token: customerSession.token,
  })
  assert.equal(capability.response.status, 200, capability.body?.error)
  assert.deepEqual(capability.body, {
    scannerEnabled: true,
    encryptionConfigured: true,
    uploadAvailable: true,
    medicineEnquiryImageUploadAvailable: true,
  })

  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0])
  const imageUpload = await apiImageRequest('/api/owner/product-images', {
    token: ownerSession.token,
    contentType: 'image/png',
    bytes: png,
  })
  assert.equal(imageUpload.response.status, 201, imageUpload.body?.error)
  assert.match(imageUpload.body.imageUrl, new RegExp(`^/api/uploads/products/${pharmacyId}/[\\da-f-]{36}\\.png$`, 'i'))
  const downloadedImage = await apiFileRequest(imageUpload.body.imageUrl)
  assert.equal(downloadedImage.response.status, 200)
  assert.deepEqual(downloadedImage.bytes, png)

  const medicine = await createMedicine({
    name: `Isolated Upload Prescription ${testRunId}`,
    stock: 3,
    prescriptionRequired: true,
  })
  const pdf = Buffer.from('%PDF-1.7\nIsolated upload test document\n%%EOF\n')
  const prescriptionUpload = await apiMultipartRequest('/api/me/prescriptions', {
    token: customerSession.token,
    fields: { items: JSON.stringify([{ medicineId: medicine.id, quantity: 1 }]) },
    file: { name: 'test-prescription.pdf', type: 'application/pdf', bytes: pdf },
  })
  assert.equal(prescriptionUpload.response.status, 201, prescriptionUpload.body?.error)
  const prescriptionId = prescriptionUpload.body.id
  const storedPrescription = await testPool.query(
    `SELECT storage_key, storage_provider, mime_type, file_sha256
     FROM prescriptions WHERE id = $1 AND customer_account_id = $2`,
    [prescriptionId, customerSession.user.id],
  )
  assert.equal(storedPrescription.rowCount, 1)
  assert.equal(storedPrescription.rows[0].storage_provider, 's3')
  assert.equal(storedPrescription.rows[0].mime_type, 'application/pdf')
  const objectStorageDirectory = join(uploadStorageRoot, 'private-object-storage')
  const encryptedFilePath = join(
    objectStorageDirectory,
    `${createHash('sha256').update(storedPrescription.rows[0].storage_key).digest('hex')}.blob`,
  )
  const encryptedFile = await readFile(encryptedFilePath)
  assert.equal(encryptedFile.subarray(0, 5).toString('ascii'), 'PPPR1')
  assert.equal(encryptedFile.includes(pdf), false)
  assert.equal((await stat(objectStorageDirectory)).mode & 0o777, 0o700)
  assert.equal((await stat(encryptedFilePath)).mode & 0o777, 0o600)

  const customerDocument = await apiFileRequest(`/api/me/prescriptions/${prescriptionId}/file`, {
    token: customerSession.token,
  })
  assert.equal(customerDocument.response.status, 200)
  assert.deepEqual(customerDocument.bytes, pdf)
  const ownerDocument = await apiFileRequest(`/api/owner/prescriptions/${prescriptionId}/file`, {
    token: ownerSession.token,
  })
  assert.equal(ownerDocument.response.status, 200)
  assert.deepEqual(ownerDocument.bytes, pdf)
  const otherCustomerDocument = await apiFileRequest(`/api/me/prescriptions/${prescriptionId}/file`, {
    token: secondCustomerSession.token,
  })
  assert.equal(otherCustomerDocument.response.status, 404)
  const otherOwnerDocument = await apiFileRequest(`/api/owner/prescriptions/${prescriptionId}/file`, {
    token: otherOwnerSession.token,
  })
  assert.equal(otherOwnerDocument.response.status, 404)

  const invalidDocument = await apiMultipartRequest('/api/me/prescriptions', {
    token: customerSession.token,
    fields: { items: JSON.stringify([{ medicineId: medicine.id, quantity: 1 }]) },
    file: { name: 'invalid.pdf', type: 'application/pdf', bytes: Buffer.from('not a PDF') },
  })
  assert.equal(invalidDocument.response.status, 400)
  const prescriptionCount = await testPool.query(
    'SELECT count(*)::int AS count FROM prescriptions WHERE customer_account_id = $1',
    [customerSession.user.id],
  )
  assert.equal(prescriptionCount.rows[0].count, 1)

  const productImageKey = `product-images/${pharmacyId}/${imageUpload.body.imageUrl.split('/').at(-1)}`
  const productImagePath = join(
    objectStorageDirectory,
    `${createHash('sha256').update(productImageKey).digest('hex')}.blob`,
  )
  const storedImages = await readFile(productImagePath)
  assert.deepEqual(storedImages, png)
})

test('concurrent customers cannot oversell and identical retries create one order', async () => {
  const scarceMedicine = await createMedicine({ name: 'Concurrent Strip', stock: 1 })
  const requests = [
    apiRequest('/api/orders', {
      token: customerSession.token,
      method: 'POST',
      body: orderBody(scarceMedicine),
      idempotencyKey: randomUUID(),
    }),
    apiRequest('/api/orders', {
      token: secondCustomerSession.token,
      method: 'POST',
      body: orderBody(scarceMedicine),
      idempotencyKey: randomUUID(),
    }),
  ]
  const competingResults = await Promise.all(requests)
  assert.deepEqual(competingResults.map(({ response }) => response.status).sort(), [201, 409])
  const winningIndex = competingResults.findIndex(({ response }) => response.status === 201)
  assert.notEqual(winningIndex, -1)
  const winningOrder = competingResults[winningIndex].body
  const winningCustomerToken = winningIndex === 0 ? customerSession.token : secondCustomerSession.token
  const losingCustomerToken = winningIndex === 0 ? secondCustomerSession.token : customerSession.token

  const replayMedicine = await createMedicine({ name: 'Idempotent Strip', stock: 2, price: 12.35 })
  const retryKey = randomUUID()
  const retryRequests = [1, 2].map(() => apiRequest('/api/orders', {
    token: customerSession.token,
    method: 'POST',
    body: orderBody(replayMedicine),
    idempotencyKey: retryKey,
  }))
  const retryResults = await Promise.all(retryRequests)
  assert.deepEqual(retryResults.map(({ response }) => response.status).sort(), [200, 201])
  assert.equal(retryResults[0].body.id, retryResults[1].body.id)

  const stock = await testPool.query(
    `SELECT m.id::int AS id, m.stock, SUM(b.quantity_remaining)::int AS "batchStock",
       COUNT(DISTINCT o.id)::int AS "orderCount",
       COUNT(DISTINCT i.id)::int AS "itemCount",
       SUM(a.quantity)::int AS "allocatedQuantity"
     FROM medicines m
     JOIN inventory_batches b ON b.medicine_id = m.id
     LEFT JOIN sales_order_items i ON i.medicine_id = m.id
     LEFT JOIN sales_orders o ON o.id = i.order_id
     LEFT JOIN order_item_batch_allocations a ON a.order_item_id = i.id
     WHERE m.id = ANY($1::bigint[])
     GROUP BY m.id`,
    [[scarceMedicine.id, replayMedicine.id]],
  )
  assert.equal(stock.rowCount, 2)
  const byMedicine = new Map(stock.rows.map((row) => [row.id, row]))
  assert.equal(byMedicine.get(scarceMedicine.id).stock, 0)
  assert.equal(byMedicine.get(scarceMedicine.id).batchStock, 0)
  assert.equal(byMedicine.get(scarceMedicine.id).orderCount, 1)
  assert.equal(byMedicine.get(replayMedicine.id).stock, 1)
  assert.equal(byMedicine.get(replayMedicine.id).batchStock, 1)
  assert.equal(byMedicine.get(replayMedicine.id).orderCount, 1)
  assert.equal(byMedicine.get(replayMedicine.id).itemCount, 1)
  assert.equal(byMedicine.get(replayMedicine.id).allocatedQuantity, 1)

  const customerOrder = await apiRequest(`/api/orders/${winningOrder.id}`, { token: winningCustomerToken })
  assert.equal(customerOrder.response.status, 200)
  const hiddenOrder = await apiRequest(`/api/orders/${winningOrder.id}`, { token: losingCustomerToken })
  assert.equal(hiddenOrder.response.status, 404)
  const ownerOrder = await apiRequest(`/api/orders/${winningOrder.id}`, { token: ownerSession.token })
  assert.equal(ownerOrder.response.status, 200)

  await assert.rejects(
    testPool.query(
      'UPDATE sales_order_items SET unit_price = unit_price + 1 WHERE order_id = $1',
      [retryResults[0].body.id],
    ),
    /immutable/,
  )
})

test('order notifications are role-scoped, deduplicated, timestamped, and mark as read', async () => {
  const medicine = await createMedicine({ name: 'Notification Strip', stock: 4 })
  const idempotencyKey = randomUUID()
  const orderRequest = () => apiRequest('/api/orders', {
    token: customerSession.token,
    method: 'POST',
    body: orderBody(medicine),
    idempotencyKey,
  })
  const placed = await orderRequest()
  assert.equal(placed.response.status, 201, placed.body?.error)
  const replay = await orderRequest()
  assert.equal(replay.response.status, 200, replay.body?.error)
  assert.equal(replay.body.id, placed.body.id)

  const orderNotifications = (result) =>
    result.body.notifications.filter((notification) => notification.referenceId === placed.body.id)
  const ownerInbox = await apiRequest('/api/owner/notifications', { token: ownerSession.token })
  assert.equal(ownerInbox.response.status, 200)
  const placedNotifications = orderNotifications(ownerInbox)
  assert.equal(placedNotifications.length, 1)
  assert.equal(placedNotifications[0].type, 'order_placed')
  assert.equal(placedNotifications[0].eventStatus, 'pending')
  assert.equal(placedNotifications[0].currentStatus, 'pending')
  assert.ok(placedNotifications[0].eventTime)
  const ownerNotificationId = placedNotifications[0].id

  const customerInboxBeforeUpdate = await apiRequest('/api/me/notifications', { token: customerSession.token })
  assert.equal(customerInboxBeforeUpdate.response.status, 200)
  assert.equal(orderNotifications(customerInboxBeforeUpdate).length, 0)
  const hiddenOwnerInbox = await apiRequest('/api/owner/notifications', { token: customerSession.token })
  assert.equal(hiddenOwnerInbox.response.status, 403)
  const hiddenRead = await apiRequest(`/api/me/notifications/${ownerNotificationId}`, {
    token: customerSession.token,
    method: 'PATCH',
  })
  assert.equal(hiddenRead.response.status, 404)

  const markOwnerRead = () => apiRequest(`/api/owner/notifications/${ownerNotificationId}`, {
    token: ownerSession.token,
    method: 'PATCH',
  })
  const markedOwnerRead = await markOwnerRead()
  assert.equal(markedOwnerRead.response.status, 200)
  assert.equal(markedOwnerRead.body.isRead, true)
  assert.equal((await markOwnerRead()).body.isRead, true)

  const accepted = await apiRequest(`/api/owner/orders/${placed.body.id}/transition`, {
    token: ownerSession.token,
    method: 'POST',
    body: { status: 'accepted', expectedStatus: 'pending' },
  })
  assert.equal(accepted.response.status, 200, accepted.body?.error)
  const customerInbox = await apiRequest('/api/me/notifications', { token: customerSession.token })
  const statusNotifications = orderNotifications(customerInbox)
  assert.equal(statusNotifications.length, 1)
  assert.equal(statusNotifications[0].eventStatus, 'accepted')
  assert.equal(statusNotifications[0].currentStatus, 'accepted')
  assert.match(statusNotifications[0].message, /now accepted/)

  const unauthorizedRead = await apiRequest(`/api/me/notifications/${statusNotifications[0].id}`, {
    token: secondCustomerSession.token,
    method: 'PATCH',
  })
  assert.equal(unauthorizedRead.response.status, 404)
  const markedCustomerRead = await apiRequest(`/api/me/notifications/${statusNotifications[0].id}`, {
    token: customerSession.token,
    method: 'PATCH',
  })
  assert.equal(markedCustomerRead.response.status, 200)
  assert.equal(markedCustomerRead.body.isRead, true)
  const inboxAfterCustomerRead = await apiRequest('/api/me/notifications', { token: customerSession.token })
  assert.equal(inboxAfterCustomerRead.body.unreadCount, customerInbox.body.unreadCount - 1)
  assert.equal(
    inboxAfterCustomerRead.body.notifications.find(({ id }) => id === statusNotifications[0].id).isRead,
    true,
  )

  const staleTransition = await apiRequest(`/api/owner/orders/${placed.body.id}/transition`, {
    token: ownerSession.token,
    method: 'POST',
    body: { status: 'accepted', expectedStatus: 'pending' },
  })
  assert.equal(staleTransition.response.status, 409)
  const afterStaleTransition = await apiRequest('/api/me/notifications', { token: customerSession.token })
  assert.equal(orderNotifications(afterStaleTransition).length, 1)

  const declinedOrder = await apiRequest('/api/orders', {
    token: customerSession.token,
    method: 'POST',
    body: orderBody(medicine),
    idempotencyKey: randomUUID(),
  })
  assert.equal(declinedOrder.response.status, 201, declinedOrder.body?.error)
  const decline = () => apiRequest(`/api/owner/orders/${declinedOrder.body.id}/decline`, {
    token: ownerSession.token,
    method: 'POST',
    body: { reason: 'Item is temporarily unavailable.' },
  })
  assert.equal((await decline()).response.status, 200)
  assert.equal((await decline()).body.idempotentReplay, true)
  const customerInboxAfterDecline = await apiRequest('/api/me/notifications', { token: customerSession.token })
  const declineNotifications = customerInboxAfterDecline.body.notifications.filter(
    (notification) => notification.referenceId === declinedOrder.body.id,
  )
  assert.equal(declineNotifications.length, 1)
  assert.equal(declineNotifications[0].eventStatus, 'declined')
  assert.match(declineNotifications[0].message, /temporarily unavailable/)
})

test('notification event streams are authenticated, private, and contain no message details', async () => {
  const ownerStreamDenied = await apiRequest('/api/owner/notifications/stream', { token: customerSession.token })
  assert.equal(ownerStreamDenied.response.status, 403)

  const targetController = new AbortController()
  const otherController = new AbortController()
  let targetReader
  let otherReader
  try {
    const [targetResponse, otherResponse] = await Promise.all([
      fetch(`${apiBaseUrl}/api/me/notifications/stream`, {
        headers: { Authorization: `Bearer ${customerSession.token}`, Accept: 'text/event-stream' },
        signal: targetController.signal,
      }),
      fetch(`${apiBaseUrl}/api/me/notifications/stream`, {
        headers: { Authorization: `Bearer ${secondCustomerSession.token}`, Accept: 'text/event-stream' },
        signal: otherController.signal,
      }),
    ])
    assert.equal(targetResponse.status, 200)
    assert.match(targetResponse.headers.get('content-type'), /text\/event-stream/)
    assert.equal(otherResponse.status, 200)
    targetReader = targetResponse.body.getReader()
    otherReader = otherResponse.body.getReader()
    const targetDecoder = new TextDecoder()
    const otherDecoder = new TextDecoder()

    const readUntil = async (reader, decoder, expected, timeoutMs = 3000) => {
      let received = ''
      const deadline = Date.now() + timeoutMs
      while (!received.includes(expected)) {
        const remaining = deadline - Date.now()
        if (remaining <= 0) throw new Error(`Timed out waiting for ${expected}.`)
        const result = await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${expected}.`)), remaining)
          reader.read().then(
            (value) => { clearTimeout(timer); resolve(value) },
            (error) => { clearTimeout(timer); reject(error) },
          )
        })
        assert.equal(result.done, false)
        received += decoder.decode(result.value)
      }
      return received
    }

    await Promise.all([
      readUntil(targetReader, targetDecoder, 'event: ready'),
      readUntil(otherReader, otherDecoder, 'event: ready'),
    ])
    const inserted = await testPool.query(
      `INSERT INTO notifications
         (recipient_user_id, recipient_role, pharmacy_id, type, reference_type, reference_id, title, message)
       VALUES ($1, 'customer', $2, 'enquiry_reply', 'medicine_enquiry', 1, 'Pharmacy replied', 'A new reply is ready.')
       RETURNING id::int AS id`,
      [customerSession.user.id, ownerSession.user.pharmacyId],
    )
    const targetEvent = await readUntil(targetReader, targetDecoder, 'event: notifications_changed')
    assert.match(targetEvent, new RegExp(`data: \\{"id":${inserted.rows[0].id}\\}`))
    assert.equal(targetEvent.includes('A new reply is ready.'), false)
    const otherEvent = await Promise.race([
      otherReader.read().then(() => 'received'),
      new Promise((resolve) => setTimeout(() => resolve('quiet'), 150)),
    ])
    assert.equal(otherEvent, 'quiet')
  } finally {
    targetController.abort()
    otherController.abort()
    await Promise.allSettled([targetReader?.cancel(), otherReader?.cancel()])
  }
})

test('order creation rejects changed prices, expired batches and Rx-only products', async () => {
  const cases = [
    {
      medicine: await createMedicine({ name: 'Changed Price', stock: 3, price: 15 }),
      expectedPrice: 14,
      status: 409,
      code: 'PRICE_CHANGED',
    },
    {
      medicine: await createMedicine({ name: 'Expired Batch', stock: 3, expiry: '2020-01-01' }),
      expectedPrice: 10,
      status: 409,
      code: 'INSUFFICIENT_UNEXPIRED_STOCK',
    },
    {
      medicine: await createMedicine({ name: 'Prescription Gate', stock: 3, prescriptionRequired: true }),
      expectedPrice: 10,
      status: 403,
      code: 'PRESCRIPTION_REQUIRED',
    },
  ]

  for (const { medicine, expectedPrice, status, code } of cases) {
    if (code === 'PRESCRIPTION_REQUIRED') {
      const quote = await apiRequest('/api/checkout/quote', {
        token: customerSession.token,
        method: 'POST',
        body: {
          items: [{ medicineId: medicine.id, quantity: 1 }],
          paymentMethod: 'Cash on Delivery',
          fulfillmentMethod: 'pickup',
        },
      })
      assert.equal(quote.response.status, 409, quote.body?.error)
      assert.match(quote.body.error, /requires an approved prescription/i)
    }
    const { response, body } = await apiRequest('/api/orders', {
      token: customerSession.token,
      method: 'POST',
      body: orderBody(medicine, 1, expectedPrice),
      idempotencyKey: randomUUID(),
    })
    assert.equal(response.status, status, body?.error)
    assert.equal(body.code, code)
    const unchanged = await testPool.query(
      `SELECT m.stock, SUM(b.quantity_remaining)::int AS "batchStock"
       FROM medicines m JOIN inventory_batches b ON b.medicine_id = m.id
       WHERE m.id = $1 GROUP BY m.id`,
      [medicine.id],
    )
    assert.equal(unchanged.rows[0].stock, 3)
    assert.equal(unchanged.rows[0].batchStock, 3)
  }
})

test('customers can cancel pending orders once and cannot cancel after pharmacy acceptance', async () => {
  const medicine = await createMedicine({ name: 'Customer Cancellation', stock: 4 })
  const placed = await apiRequest('/api/orders', {
    token: customerSession.token,
    method: 'POST',
    body: orderBody(medicine, 2),
    idempotencyKey: randomUUID(),
  })
  assert.equal(placed.response.status, 201, placed.body?.error)

  const pendingOrderDetails = await apiRequest(`/api/customer/orders/${placed.body.id}`, {
    token: customerSession.token,
  })
  assert.equal(pendingOrderDetails.response.status, 200, pendingOrderDetails.body?.error)
  assert.equal(pendingOrderDetails.body.status, 'pending')
  assert.equal(pendingOrderDetails.body.paymentStatus, 'pending')
  const pendingEvents = await apiRequest(`/api/me/orders/${placed.body.id}/events`, {
    token: customerSession.token,
  })
  assert.equal(pendingEvents.response.status, 200, pendingEvents.body?.error)
  assert.deepEqual(pendingEvents.body.map((event) => event.status), ['pending'])
  assert.ok(pendingEvents.body[0].createdAt)
  const hiddenOrderDetails = await apiRequest(`/api/customer/orders/${placed.body.id}`, {
    token: secondCustomerSession.token,
  })
  assert.equal(hiddenOrderDetails.response.status, 404)

  const hidden = await apiRequest(`/api/me/orders/${placed.body.id}/cancel`, {
    token: secondCustomerSession.token,
    method: 'POST',
    body: { reason: 'Changed my mind' },
  })
  assert.equal(hidden.response.status, 404)

  const missingReason = await apiRequest(`/api/me/orders/${placed.body.id}/cancel`, {
    token: customerSession.token,
    method: 'POST',
    body: { reason: ' ' },
  })
  assert.equal(missingReason.response.status, 400)

  const reason = 'I no longer need this order.'
  const cancelled = await apiRequest(`/api/me/orders/${placed.body.id}/cancel`, {
    token: customerSession.token,
    method: 'POST',
    body: { reason },
  })
  assert.equal(cancelled.response.status, 200, cancelled.body?.error)
  assert.equal(cancelled.body.status, 'cancelled')
  assert.equal(cancelled.body.returnRequests[0].type, 'cancellation')
  assert.equal(cancelled.body.returnRequests[0].refundStatus, 'not_required')

  const replay = await apiRequest(`/api/me/orders/${placed.body.id}/cancel`, {
    token: customerSession.token,
    method: 'POST',
    body: { reason },
  })
  assert.equal(replay.response.status, 200, replay.body?.error)
  assert.equal(replay.body.idempotentReplay, true)
  const restored = await testPool.query(
    `SELECT m.stock, b.quantity_remaining AS "batchQuantity",
       (SELECT COUNT(*)::int FROM stock_movements sm
        WHERE sm.medicine_id = m.id AND sm.movement_type = 'return') AS "returnMovements"
     FROM medicines m JOIN inventory_batches b ON b.medicine_id = m.id
     WHERE m.id = $1`,
    [medicine.id],
  )
  assert.deepEqual(restored.rows[0], { stock: 4, batchQuantity: 4, returnMovements: 1 })

  const acceptedMedicine = await createMedicine({ name: 'Accepted Cancellation', stock: 2 })
  const acceptedOrder = await apiRequest('/api/orders', {
    token: customerSession.token,
    method: 'POST',
    body: orderBody(acceptedMedicine),
    idempotencyKey: randomUUID(),
  })
  assert.equal(acceptedOrder.response.status, 201, acceptedOrder.body?.error)
  const accepted = await apiRequest(`/api/owner/orders/${acceptedOrder.body.id}/transition`, {
    token: ownerSession.token,
    method: 'POST',
    body: { status: 'accepted', expectedStatus: 'pending' },
  })
  assert.equal(accepted.response.status, 200, accepted.body?.error)
  const acceptedOrderDetails = await apiRequest(`/api/customer/orders/${acceptedOrder.body.id}`, {
    token: customerSession.token,
  })
  assert.equal(acceptedOrderDetails.response.status, 200, acceptedOrderDetails.body?.error)
  assert.equal(acceptedOrderDetails.body.status, 'accepted')
  assert.equal(acceptedOrderDetails.body.paymentStatus, 'pending')
  const tooLate = await apiRequest(`/api/me/orders/${acceptedOrder.body.id}/cancel`, {
    token: customerSession.token,
    method: 'POST',
    body: { reason: 'Please cancel this order.' },
  })
  assert.equal(tooLate.response.status, 409)
  assert.equal(tooLate.body.code, 'ORDER_NOT_CANCELLABLE')
  assert.equal(tooLate.body.currentStatus, 'accepted')
})

test('pending owner decisions are serialized, pharmacy-scoped, and revalidate prescriptions', async () => {
  const medicine = await createMedicine({ name: 'Pending Review Decision', stock: 3 })
  const placed = await apiRequest('/api/orders', {
    token: customerSession.token,
    method: 'POST',
    body: orderBody(medicine),
    idempotencyKey: randomUUID(),
  })
  assert.equal(placed.response.status, 201, placed.body?.error)

  const transitionPath = `/api/owner/orders/${placed.body.id}/transition`
  const customerDecision = await apiRequest(transitionPath, {
    token: customerSession.token,
    method: 'POST',
    body: { status: 'accepted', expectedStatus: 'pending' },
  })
  assert.equal(customerDecision.response.status, 403)
  const otherPharmacyDecision = await apiRequest(transitionPath, {
    token: otherOwnerSession.token,
    method: 'POST',
    body: { status: 'accepted', expectedStatus: 'pending' },
  })
  assert.equal(otherPharmacyDecision.response.status, 404)

  const accept = () => apiRequest(transitionPath, {
    token: ownerSession.token,
    method: 'POST',
    body: { status: 'accepted', expectedStatus: 'pending' },
  })
  const concurrentDecisions = await Promise.all([accept(), accept()])
  assert.deepEqual(concurrentDecisions.map(({ response }) => response.status).sort(), [200, 409])
  const acceptedEvents = await testPool.query(
    `SELECT COUNT(*)::int AS count FROM order_status_events
     WHERE order_id = $1 AND status = 'accepted'`,
    [placed.body.id],
  )
  assert.equal(acceptedEvents.rows[0].count, 1)

  const prescriptionMedicine = await createMedicine({
    name: 'Pending Prescription Review',
    stock: 2,
    prescriptionRequired: true,
  })
  const prescription = await testPool.query(
    `INSERT INTO prescriptions
       (customer_account_id, pharmacy_id, storage_key, original_filename, mime_type,
        file_size, status, prescription_date, valid_until, reviewed_by_user_account_id, reviewed_at)
     VALUES ($1, $2, $3, 'review-test.pdf', 'application/pdf', 128, 'approved',
       CURRENT_DATE, CURRENT_DATE + INTERVAL '30 days', $4, now())
     RETURNING id::int AS id`,
    [
      customerSession.user.id,
      prescriptionMedicine.pharmacyId,
      `test-prescriptions/${randomUUID()}.pdf`,
      ownerSession.user.id,
    ],
  )
  await testPool.query(
    `INSERT INTO prescription_medicines
       (prescription_id, medicine_id, requested_quantity, approved_quantity, medicine_matches)
     VALUES ($1, $2, 1, 1, true)`,
    [prescription.rows[0].id, prescriptionMedicine.id],
  )
  const prescriptionCheckout = {
    items: [{
      medicineId: prescriptionMedicine.id,
      quantity: 1,
      prescriptionId: prescription.rows[0].id,
    }],
    paymentMethod: 'Cash on Delivery',
    fulfillmentMethod: 'pickup',
  }
  const quote = await apiRequest('/api/checkout/quote', {
    token: customerSession.token,
    method: 'POST',
    body: prescriptionCheckout,
  })
  assert.equal(quote.response.status, 200, quote.body?.error)
  const prescriptionOrder = await apiRequest('/api/orders', {
    token: customerSession.token,
    method: 'POST',
    body: {
      ...prescriptionCheckout,
      quoteId: quote.body.quoteId,
    },
    idempotencyKey: randomUUID(),
  })
  assert.equal(prescriptionOrder.response.status, 201, prescriptionOrder.body?.error)

  await testPool.query(`UPDATE prescriptions SET status = 'rejected' WHERE id = $1`, [prescription.rows[0].id])
  const rejectedPrescriptionAcceptance = await apiRequest(
    `/api/owner/orders/${prescriptionOrder.body.id}/transition`,
    {
      token: ownerSession.token,
      method: 'POST',
      body: { status: 'accepted', expectedStatus: 'pending' },
    },
  )
  assert.equal(rejectedPrescriptionAcceptance.response.status, 409)
  assert.match(rejectedPrescriptionAcceptance.body.error, /prescription is no longer approved/i)
  const prescriptionOrderState = await testPool.query(
    'SELECT status FROM sales_orders WHERE id = $1',
    [prescriptionOrder.body.id],
  )
  assert.equal(prescriptionOrderState.rows[0].status, 'pending')
})

test('owner transitions enforce gates and record authorized timeline and audit events', async () => {
  const medicine = await createMedicine({ name: 'Transition Strip', stock: 3 })
  const placed = await apiRequest('/api/orders', {
    token: customerSession.token,
    method: 'POST',
    body: orderBody(medicine),
    idempotencyKey: randomUUID(),
  })
  assert.equal(placed.response.status, 201, placed.body?.error)
  const { id } = placed.body
  assert.equal(Object.hasOwn(placed.body, 'deliveryOtp'), false)

  const getEvents = (token) => apiRequest(`/api/me/orders/${id}/events`, { token })
  const transition = (status, expectedStatus, note = '') => apiRequest(`/api/owner/orders/${id}/transition`, {
    token: ownerSession.token,
    method: 'POST',
    body: { status, expectedStatus, note },
  })

  const hiddenEvents = await getEvents(secondCustomerSession.token)
  assert.equal(hiddenEvents.response.status, 404)
  const hiddenCode = await apiRequest(`/api/me/orders/${id}/delivery-code`, { token: secondCustomerSession.token })
  assert.equal(hiddenCode.response.status, 404)

  const skipped = await transition('preparing', 'pending')
  assert.equal(skipped.response.status, 409)
  assert.equal(skipped.body.code, 'ORDER_STATUS_CONFLICT')

  const accepted = await transition('accepted', 'pending', 'Stock confirmed')
  assert.equal(accepted.response.status, 200, accepted.body?.error)
  const acceptedOrderDetails = await apiRequest(`/api/customer/orders/${id}`, {
    token: customerSession.token,
  })
  assert.equal(acceptedOrderDetails.response.status, 200, acceptedOrderDetails.body?.error)
  assert.equal(acceptedOrderDetails.body.status, 'accepted')
  assert.equal(acceptedOrderDetails.body.paymentStatus, 'pending')
  const earlyCode = await apiRequest(`/api/me/orders/${id}/delivery-code`, { token: customerSession.token })
  assert.equal(earlyCode.response.status, 409)
  const stale = await transition('accepted', 'pending')
  assert.equal(stale.response.status, 409)
  assert.equal(stale.body.currentStatus, 'accepted')

  for (const [status, expectedStatus] of [
    ['preparing', 'accepted'],
    ['ready', 'preparing'],
    ['out_for_delivery', 'ready'],
  ]) {
    const result = await transition(status, expectedStatus)
    assert.equal(result.response.status, 200, result.body?.error)
    console.log('medicine recommendation response', JSON.stringify(result.body))
  }

  const activeOrderDetails = await apiRequest(`/api/customer/orders/${id}`, {
    token: customerSession.token,
  })
  assert.equal(activeOrderDetails.response.status, 200, activeOrderDetails.body?.error)
  assert.equal(activeOrderDetails.body.status, 'out_for_delivery')
  assert.equal(activeOrderDetails.body.paymentStatus, 'pending')
  assert.equal(activeOrderDetails.body.paymentMethod, placed.body.paymentMethod)
  assert.equal(activeOrderDetails.body.subtotal, placed.body.subtotal)
  assert.equal(activeOrderDetails.body.deliveryFee, placed.body.deliveryFee)
  assert.equal(activeOrderDetails.body.total, placed.body.total)
  assert.equal(activeOrderDetails.body.items[0].name, medicine.name)

  const unavailableCode = await apiRequest(`/api/me/orders/${id}/delivery-code`, { token: customerSession.token })
  assert.equal(unavailableCode.response.status, 200)
  const reloadedCode = await apiRequest(`/api/me/orders/${id}/delivery-code`, { token: customerSession.token })
  assert.equal(reloadedCode.body.code, unavailableCode.body.code)
  const ownerOrders = await apiRequest('/api/owner/orders', { token: ownerSession.token })
  assert.equal(ownerOrders.response.status, 200)
  assert.equal(JSON.stringify(ownerOrders.body).includes(unavailableCode.body.code), false)
  assert.equal(JSON.stringify(ownerOrders.body).includes('delivery_code_verifier'), false)

  const withoutCode = await apiRequest(`/api/owner/orders/${id}/transition`, {
    token: ownerSession.token,
    method: 'POST',
    body: { status: 'delivered', expectedStatus: 'out_for_delivery' },
  })
  assert.equal(withoutCode.response.status, 409)
  const persistedOwnerSessionBeforeRestart = await apiRequest('/api/auth/session', {
    token: ownerSession.token,
  })
  assert.equal(persistedOwnerSessionBeforeRestart.response.status, 200)
  const persistedCustomerSessionBeforeRestart = await apiRequest('/api/auth/session', {
    token: customerSession.token,
  })
  assert.equal(persistedCustomerSessionBeforeRestart.response.status, 200)

  await stopApiServer()
  await startApiServer({
    DELIVERY_CODE_SECRET: 'rotated-test-delivery-secret-at-least-32-bytes',
    DELIVERY_CODE_KEY_VERSION: 'test-v2',
    DELIVERY_CODE_PREVIOUS_KEYS: JSON.stringify({ 'test-v1': testDeliverySecret }),
  })
  const persistedOwnerSessionAfterRestart = await apiRequest('/api/auth/session', {
    token: ownerSession.token,
  })
  assert.equal(persistedOwnerSessionAfterRestart.response.status, 200)
  assert.equal(persistedOwnerSessionAfterRestart.body.user.role, 'pharmacy_owner')
  const persistedCustomerSessionAfterRestart = await apiRequest('/api/auth/session', {
    token: customerSession.token,
  })
  assert.equal(persistedCustomerSessionAfterRestart.response.status, 200)
  assert.equal(persistedCustomerSessionAfterRestart.body.user.role, 'customer')
  const freshLogin = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: {
      email: 'customer-customer@example.test',
      password: 'order-test-password-2026',
      role: 'customer',
    },
  })
  assert.equal(freshLogin.response.status, 200)
  customerSession = freshLogin.body
  const afterReloginCode = await apiRequest(`/api/me/orders/${id}/delivery-code`, { token: freshLogin.body.token })
  assert.equal(afterReloginCode.body.code, unavailableCode.body.code)
  const secondCustomerLogin = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: {
      email: 'customer-second@example.test',
      password: 'order-test-password-2026',
      role: 'customer',
    },
  })
  assert.equal(secondCustomerLogin.response.status, 200)
  secondCustomerSession = secondCustomerLogin.body
  const freshOwnerLogin = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: {
      email: 'pharmacy_owner-owner@example.test',
      password: 'order-test-password-2026',
      role: 'pharmacy_owner',
    },
  })
  assert.equal(freshOwnerLogin.response.status, 200)
  ownerSession = freshOwnerLogin.body

  const delivered = await apiRequest(`/api/owner/orders/${id}/verify-delivery`, {
    token: ownerSession.token,
    method: 'POST',
    body: { code: unavailableCode.body.code },
  })
  assert.equal(delivered.response.status, 200, delivered.body?.error)
  const customerNotifications = await apiRequest('/api/me/notifications', { token: customerSession.token })
  const orderNotifications = customerNotifications.body.notifications.filter((notification) => notification.referenceId === id)
  assert.deepEqual(orderNotifications.map((notification) => notification.eventStatus), [
    'delivered', 'out_for_delivery', 'ready', 'preparing', 'accepted',
  ])
  assert.ok(orderNotifications.every((notification) => notification.currentStatus === 'delivered'))

  const events = await getEvents(customerSession.token)
  assert.equal(events.response.status, 200)
  assert.deepEqual(events.body.map((event) => event.status), [
    'pending', 'accepted', 'preparing', 'ready', 'out_for_delivery', 'delivered',
  ])
  assert.equal(events.body[0].actorRole, 'customer')
  assert.equal(events.body[0].actorName, customerSession.user.fullName)
  assert.equal(events.body[1].actorRole, 'pharmacy_owner')
  assert.equal(events.body[1].actorName, ownerSession.user.fullName)
  assert.equal(events.body[1].note, 'Stock confirmed')
  assert.ok(events.body.every((event) => event.createdAt))

  const audit = await testPool.query(
    `SELECT actor, action, entity_type, entity_id, details
     FROM audit_events
     WHERE entity_type = 'sales_order' AND entity_id = $1 AND action = 'order_status_transition'
     ORDER BY id`,
    [id],
  )
  assert.equal(audit.rowCount, 4)
  assert.ok(audit.rows.every((event) => event.action === 'order_status_transition'))
  assert.equal(audit.rows[0].actor, ownerSession.user.email)
  assert.equal(audit.rows[0].details.fromStatus, 'pending')
  assert.equal(audit.rows[0].details.toStatus, 'accepted')
})

test('delivered orders allow partial returns with isolated review, blocked stock, and pending refund reconciliation', async () => {
  const medicine = await createMedicine({ name: 'Return Review Strip', stock: 5, price: 12 })
  const placed = await apiRequest('/api/orders', {
    token: customerSession.token,
    method: 'POST',
    body: orderBody(medicine, 2),
    idempotencyKey: randomUUID(),
  })
  assert.equal(placed.response.status, 201, placed.body?.error)
  await testPool.query(`UPDATE sales_orders SET payment_status = 'paid' WHERE id = $1`, [placed.body.id])
  await testPool.query(`UPDATE payments SET status = 'paid' WHERE order_id = $1`, [placed.body.id])
  const delivered = await deliverOrder(placed.body.id)
  const orderItemId = delivered.items[0].orderItemId
  const eligibleHistory = await apiRequest('/api/customer/orders', { token: customerSession.token })
  const eligibleHistoryOrder = eligibleHistory.body.find((order) => order.id === placed.body.id)
  assert.equal(eligibleHistoryOrder.returnEligible, true)
  assert.equal(eligibleHistoryOrder.items[0].reviewEligible, true)

  await testPool.query(
    `UPDATE order_status_events SET created_at = now() - interval '25 hours'
     WHERE order_id = $1 AND status = 'delivered'`,
    [placed.body.id],
  )
  const expiredHistory = await apiRequest('/api/customer/orders', { token: customerSession.token })
  const expiredHistoryOrder = expiredHistory.body.find((order) => order.id === placed.body.id)
  assert.equal(expiredHistoryOrder.returnEligible, false)
  assert.equal(expiredHistoryOrder.items[0].reviewEligible, true)
  const expiredWindowRequest = await apiRequest('/api/me/returns', {
    token: customerSession.token,
    method: 'POST',
    body: { orderId: placed.body.id, reason: 'Item not wanted', items: [{ orderItemId, quantity: 1 }] },
  })
  assert.equal(expiredWindowRequest.response.status, 409)
  await testPool.query(
    `UPDATE order_status_events SET created_at = now()
     WHERE order_id = $1 AND status = 'delivered'`,
    [placed.body.id],
  )
  const tooManyItems = await apiRequest('/api/me/returns', {
    token: customerSession.token,
    method: 'POST',
    body: { orderId: placed.body.id, reason: 'Too many items', items: [{ orderItemId, quantity: 3 }] },
  })
  assert.equal(tooManyItems.response.status, 400)
  const notOwnerCustomer = await apiRequest('/api/me/returns', {
    token: secondCustomerSession.token,
    method: 'POST',
    body: { orderId: placed.body.id, reason: 'Wrong account', items: [{ orderItemId, quantity: 1 }] },
  })
  assert.equal(notOwnerCustomer.response.status, 404)
  const notDelivered = await apiRequest('/api/me/returns', {
    token: customerSession.token,
    method: 'POST',
    body: {
      orderId: placed.body.id,
      reason: 'Damaged or defective: Seal was broken when delivered.',
      items: [{ orderItemId, quantity: 1 }],
    },
  })
  assert.equal(notDelivered.response.status, 201, notDelivered.body?.error)
  assert.equal(notDelivered.body.returnEligible, false)
  assert.equal(notDelivered.body.returnRequests[0].reason, 'Damaged or defective: Seal was broken when delivered.')
  assert.equal(notDelivered.body.returnRequests[0].refundStatus, 'not_required')
  assert.equal(notDelivered.body.paymentStatus, 'paid')

  const duplicateReturn = await apiRequest('/api/me/returns', {
    token: customerSession.token,
    method: 'POST',
    body: { orderId: placed.body.id, reason: 'Another return', items: [{ orderItemId, quantity: 1 }] },
  })
  assert.equal(duplicateReturn.response.status, 409)

  const returnRequestId = notDelivered.body.returnRequests[0].id
  const returnItemId = notDelivered.body.returnRequests[0].items[0].id
  const secondOwner = await createSession('pharmacy_owner', 'second-owner')
  const isolated = await apiRequest(`/api/owner/returns/${returnRequestId}/decision`, {
    token: secondOwner.token,
    method: 'POST',
    body: { decision: 'rejected', reason: 'Other pharmacy' },
  })
  assert.equal(isolated.response.status, 404)

  const invalidQuantity = await apiRequest('/api/me/returns', {
    token: secondCustomerSession.token,
    method: 'POST',
    body: { orderId: placed.body.id, reason: 'Wrong account', items: [{ orderItemId, quantity: 1 }] },
  })
  assert.equal(invalidQuantity.response.status, 404)

  const invalidRestock = await apiRequest(`/api/owner/returns/${returnRequestId}/decision`, {
    token: ownerSession.token,
    method: 'POST',
    body: {
      decision: 'approved',
      reason: 'Inspection completed',
      items: [{
        returnItemId: returnItemId,
        receivedQuantity: 1,
        disposition: 'inspected',
        restockSellable: true,
        lawfulRestockConfirmed: false,
      }],
    },
  })
  assert.equal(invalidRestock.response.status, 400)

  const approved = await apiRequest(`/api/owner/returns/${returnRequestId}/decision`, {
    token: ownerSession.token,
    method: 'POST',
    body: {
      decision: 'approved',
      reason: 'Received and held for inspection',
      items: [{
        returnItemId,
        receivedQuantity: 1,
        disposition: 'quarantine',
        restockSellable: false,
        lawfulRestockConfirmed: false,
      }],
    },
  })
  assert.equal(approved.response.status, 200, approved.body?.error)
  assert.equal(approved.body.returnRequests[0].items[0].receivedQuantity, 1)
  assert.equal(approved.body.returnRequests[0].items[0].restockSellable, false)
  assert.equal(approved.body.returnRequests[0].refundStatus, 'pending_reconciliation')
  assert.equal(approved.body.paymentStatus, 'paid')

  const inventory = await testPool.query(
    `SELECT m.stock, b.quantity_remaining AS "batchQuantity",
       b.quantity_blocked AS "blockedQuantity",
       (b.quantity_remaining - b.quantity_blocked)::int AS "sellableQuantity"
     FROM medicines m JOIN inventory_batches b ON b.medicine_id = m.id
     WHERE m.id = $1`,
    [medicine.id],
  )
  assert.deepEqual(inventory.rows[0], {
    stock: 4,
    batchQuantity: 4,
    blockedQuantity: 1,
    sellableQuantity: 3,
  })
  const reconciliation = await testPool.query(
    `SELECT refund_amount::float8 AS amount, refund_status AS status
     FROM customer_returns WHERE id = $1`,
    [returnRequestId],
  )
  assert.equal(reconciliation.rows[0].status, 'pending_reconciliation')
  assert.equal(reconciliation.rows[0].amount, Math.round(placed.body.items[0].lineTotal / 2 * 100) / 100)
  const audits = await testPool.query(
    `SELECT system_quantity AS "systemQuantity", counted_quantity AS "countedQuantity",
       system_sellable_quantity AS "systemSellable", counted_sellable_quantity AS "countedSellable",
       authorizer_user_id::int AS "authorizerId"
     FROM inventory_audits WHERE reason LIKE $1`,
    [`Authorized customer return ${returnRequestId};%`],
  )
  assert.deepEqual(audits.rows, [{
    systemQuantity: 3,
    countedQuantity: 4,
    systemSellable: 3,
    countedSellable: 3,
    authorizerId: ownerSession.user.id,
  }])

  const replay = await apiRequest(`/api/owner/returns/${returnRequestId}/decision`, {
    token: ownerSession.token,
    method: 'POST',
    body: {
      decision: 'approved',
      reason: 'Received and held for inspection',
      items: [{
        returnItemId,
        receivedQuantity: 1,
        disposition: 'quarantine',
        restockSellable: false,
        lawfulRestockConfirmed: false,
      }],
    },
  })
  assert.equal(replay.response.status, 200, replay.body?.error)
  assert.equal(replay.body.idempotentReplay, true)

  const inspectedOrder = await apiRequest('/api/orders', {
    token: customerSession.token,
    method: 'POST',
    body: orderBody(medicine),
    idempotencyKey: randomUUID(),
  })
  assert.equal(inspectedOrder.response.status, 201, inspectedOrder.body?.error)
  const deliveredInspected = await deliverOrder(inspectedOrder.body.id)
  const requestedInspected = await apiRequest('/api/me/returns', {
    token: customerSession.token,
    method: 'POST',
    body: {
      orderId: inspectedOrder.body.id,
      reason: 'Package intact',
      items: [{ orderItemId: deliveredInspected.items[0].orderItemId, quantity: 1 }],
    },
  })
  assert.equal(requestedInspected.response.status, 201, requestedInspected.body?.error)
  const inspectedReturn = requestedInspected.body.returnRequests[0]
  const sellableRestock = await apiRequest(`/api/owner/returns/${inspectedReturn.id}/decision`, {
    token: ownerSession.token,
    method: 'POST',
    body: {
      decision: 'approved',
      reason: 'Inspected; policy permits restock',
      items: [{
        returnItemId: inspectedReturn.items[0].id,
        receivedQuantity: 1,
        disposition: 'inspected',
        restockSellable: true,
        lawfulRestockConfirmed: true,
      }],
    },
  })
  assert.equal(sellableRestock.response.status, 200, sellableRestock.body?.error)
  const afterInspection = await testPool.query(
    `SELECT quantity_remaining AS "batchQuantity", quantity_blocked AS "blockedQuantity"
     FROM inventory_batches WHERE medicine_id = $1`,
    [medicine.id],
  )
  assert.deepEqual(afterInspection.rows[0], { batchQuantity: 4, blockedQuantity: 1 })
})

test('delivery verification limits wrong codes, locks attempts, and records no supplied code', async () => {
  const medicine = await createMedicine({ name: 'Delivery Lockout Strip', stock: 2 })
  const placed = await apiRequest('/api/orders', {
    token: customerSession.token,
    method: 'POST',
    body: orderBody(medicine),
    idempotencyKey: randomUUID(),
  })
  assert.equal(placed.response.status, 201, placed.body?.error)
  const { id } = placed.body
  for (const [status, expectedStatus] of [
    ['accepted', 'pending'],
    ['preparing', 'accepted'],
    ['ready', 'preparing'],
    ['out_for_delivery', 'ready'],
  ]) {
    const transition = await apiRequest(`/api/owner/orders/${id}/transition`, {
      token: ownerSession.token,
      method: 'POST',
      body: { status, expectedStatus },
    })
    assert.equal(transition.response.status, 200, transition.body?.error)
  }
  const customerCode = await apiRequest(`/api/me/orders/${id}/delivery-code`, { token: customerSession.token })
  assert.equal(customerCode.response.status, 200)

  const unauthorized = await apiRequest(`/api/owner/orders/${id}/verify-delivery`, {
    token: otherOwnerSession.token,
    method: 'POST',
    body: { code: customerCode.body.code },
  })
  assert.equal(unauthorized.response.status, 404)

  for (let attempt = 1; attempt <= 5; attempt += 1) {
    const invalid = await apiRequest(`/api/owner/orders/${id}/verify-delivery`, {
      token: ownerSession.token,
      method: 'POST',
      body: { code: customerCode.body.code === '000000' ? '999999' : '000000' },
    })
    assert.equal(invalid.response.status, 401)
    assert.equal(invalid.body.attemptsRemaining, 5 - attempt)
  }
  const locked = await apiRequest(`/api/owner/orders/${id}/verify-delivery`, {
    token: ownerSession.token,
    method: 'POST',
    body: { code: customerCode.body.code },
  })
  assert.equal(locked.response.status, 429)
  assert.equal(locked.body.code, 'DELIVERY_CODE_LOCKED')

  const audit = await testPool.query(
    `SELECT action, details::text AS details
     FROM audit_events
     WHERE entity_type = 'sales_order' AND entity_id = $1
       AND action IN ('delivery_verification_failed', 'delivery_verification_locked')`,
    [id],
  )
  assert.equal(audit.rowCount, 6)
  assert.equal(JSON.stringify(audit.rows).includes(customerCode.body.code), false)
  const attempts = await testPool.query(
    `SELECT outcome, failed_attempts AS "failedAttempts"
     FROM delivery_verification_attempts WHERE order_id = $1 ORDER BY id`,
    [id],
  )
  assert.deepEqual(attempts.rows.map((attempt) => attempt.outcome), [
    'failed', 'failed', 'failed', 'failed', 'failed', 'locked',
  ])
  assert.equal(attempts.rows[4].failedAttempts, 5)

  await testPool.query(
    `UPDATE sales_orders
     SET delivery_locked_until = now() - interval '1 second'
     WHERE id = $1`,
    [id],
  )
  const stockBeforeVerifiedHandoff = await testPool.query(
    'SELECT stock FROM medicines WHERE id = $1',
    [medicine.id],
  )
  const delivered = await apiRequest(`/api/owner/orders/${id}/verify-delivery`, {
    token: ownerSession.token,
    method: 'POST',
    body: { code: customerCode.body.code },
  })
  assert.equal(delivered.response.status, 200, delivered.body?.error)
  assert.equal(delivered.body.status, 'delivered')
  const stockAfterVerifiedHandoff = await testPool.query(
    'SELECT stock FROM medicines WHERE id = $1',
    [medicine.id],
  )
  assert.equal(stockAfterVerifiedHandoff.rows[0].stock, stockBeforeVerifiedHandoff.rows[0].stock)
  const repeatedVerification = await apiRequest(`/api/owner/orders/${id}/verify-delivery`, {
    token: ownerSession.token,
    method: 'POST',
    body: { code: customerCode.body.code },
  })
  assert.equal(repeatedVerification.response.status, 409)
  const completedState = await testPool.query(
    `SELECT status, payment_status AS "paymentStatus"
     FROM sales_orders WHERE id = $1`,
    [id],
  )
  assert.deepEqual(completedState.rows[0], {
    status: 'delivered',
    paymentStatus: 'pending',
  })
  const deliveredEvents = await testPool.query(
    `SELECT COUNT(*)::int AS count
     FROM order_status_events WHERE order_id = $1 AND status = 'delivered'`,
    [id],
  )
  assert.equal(deliveredEvents.rows[0].count, 1)
  const secrets = await testPool.query(
    `SELECT delivery_otp_hash, delivery_code_verifier, delivery_code_key_version
     FROM sales_orders WHERE id = $1`,
    [id],
  )
  assert.deepEqual(secrets.rows[0], {
    delivery_otp_hash: null,
    delivery_code_verifier: null,
    delivery_code_key_version: null,
  })
})

test('orders allocate FEFO across valid batches and decline restores those same batches', async () => {
  const medicine = await createMedicine({ name: 'FEFO Strip', stock: 6, price: 8 })
  await testPool.query(
    `UPDATE inventory_batches
     SET quantity_received = 0, quantity_remaining = 0
     WHERE medicine_id = $1`,
    [medicine.id],
  )
  await testPool.query('UPDATE medicines SET stock = 6 WHERE id = $1', [medicine.id])
  await testPool.query(
    `INSERT INTO inventory_batches
      (medicine_id, batch_number, quantity_received, quantity_remaining, expiry_date)
      VALUES ($1, 'FEFO-EXPIRED', 2, 2, (now() AT TIME ZONE 'UTC')::date - 1),
            ($1, 'FEFO-EARLY', 2, 2, '2030-01-01'),
            ($1, 'FEFO-LATE', 2, 2, '2032-01-01')`,
    [medicine.id],
  )

  const { response, body } = await apiRequest('/api/orders', {
    token: customerSession.token,
    method: 'POST',
    body: orderBody(medicine, 3),
    idempotencyKey: randomUUID(),
  })
  assert.equal(response.status, 201, body?.error)
  await testPool.query(`UPDATE sales_orders SET payment_status = 'paid' WHERE id = $1`, [body.id])
  await testPool.query(`UPDATE payments SET status = 'paid' WHERE order_id = $1`, [body.id])
  const allocations = await testPool.query(
    `SELECT b.batch_number AS "batchNumber", a.quantity
     FROM order_item_batch_allocations a
     JOIN inventory_batches b ON b.id = a.inventory_batch_id
     JOIN sales_order_items i ON i.id = a.order_item_id
     WHERE i.order_id = $1
     ORDER BY b.expiry_date`,
    [body.id],
  )
  assert.deepEqual(allocations.rows, [
    { batchNumber: 'FEFO-EARLY', quantity: 2 },
    { batchNumber: 'FEFO-LATE', quantity: 1 },
  ])
  const missingReason = await apiRequest(`/api/owner/orders/${body.id}/decline`, {
    token: ownerSession.token,
    method: 'POST',
    body: {},
  })
  assert.equal(missingReason.response.status, 400)

  const reason = 'Unable to fulfill this order today.'
  const declines = await Promise.all([1, 2].map(() => apiRequest(`/api/owner/orders/${body.id}/decline`, {
    token: ownerSession.token,
    method: 'POST',
    body: { reason },
  })))
  assert.deepEqual(declines.map(({ response }) => response.status), [200, 200])
  assert.equal(declines.filter(({ body: result }) => result.idempotentReplay).length, 1)
  assert.equal(declines[0].body.returnRequests[0].type, 'cancellation')
  assert.equal(declines[0].body.returnRequests[0].refundStatus, 'pending_reconciliation')
  assert.equal(declines[0].body.returnRequests[0].refundAmount, body.total)
  const paymentState = await testPool.query(
    `SELECT payment_status AS "orderPaymentStatus" FROM sales_orders WHERE id = $1`,
    [body.id],
  )
  assert.equal(paymentState.rows[0].orderPaymentStatus, 'paid')
  const restored = await testPool.query(
    `SELECT m.stock, b.batch_number AS "batchNumber", b.quantity_remaining AS "quantityRemaining"
     FROM medicines m JOIN inventory_batches b ON b.medicine_id = m.id
     WHERE m.id = $1 ORDER BY b.batch_number`,
    [medicine.id],
  )
  const quantities = new Map(restored.rows.map((row) => [row.batchNumber, row.quantityRemaining]))
  assert.equal(restored.rows[0].stock, 6)
  assert.equal(quantities.get('FEFO-EXPIRED'), 2)
  assert.equal(quantities.get('FEFO-EARLY'), 2)
  assert.equal(quantities.get('FEFO-LATE'), 2)
  const movement = await testPool.query(
    `SELECT movement_type AS type, SUM(quantity_change)::int AS quantity
     FROM stock_movements WHERE medicine_id = $1
     GROUP BY movement_type`,
    [medicine.id],
  )
  const movementTotals = new Map(movement.rows.map((row) => [row.type, row.quantity]))
  assert.equal(movementTotals.get('sale'), -3)
  assert.equal(movementTotals.get('return'), 3)
  const returnMovements = await testPool.query(
    `SELECT b.batch_number AS "batchNumber", sm.quantity_change AS quantity, sm.note
     FROM stock_movements sm
     JOIN inventory_batches b ON b.id = sm.inventory_batch_id
     WHERE sm.movement_type = 'return' AND sm.note = $1
     ORDER BY b.expiry_date`,
    [`Order ${body.id} declined: ${reason}`],
  )
  assert.deepEqual(returnMovements.rows, [
    { batchNumber: 'FEFO-EARLY', quantity: 2, note: `Order ${body.id} declined: ${reason}` },
    { batchNumber: 'FEFO-LATE', quantity: 1, note: `Order ${body.id} declined: ${reason}` },
  ])
  const declineEvents = await testPool.query(
    `SELECT status, note, actor_role AS "actorRole"
     FROM order_status_events
     WHERE order_id = $1 AND status = 'declined'`,
    [body.id],
  )
  assert.deepEqual(declineEvents.rows, [{
    status: 'declined',
    note: reason,
    actorRole: 'pharmacy_owner',
  }])
})

test('decline refuses incomplete allocations and orders already dispatched', async () => {
  const medicine = await createMedicine({ name: 'Missing Allocation', stock: 3 })
  const placed = await apiRequest('/api/orders', {
    token: customerSession.token,
    method: 'POST',
    body: orderBody(medicine, 1),
    idempotencyKey: randomUUID(),
  })
  assert.equal(placed.response.status, 201, placed.body?.error)
  await testPool.query(
    `DELETE FROM order_item_batch_allocations
     WHERE order_item_id IN (SELECT id FROM sales_order_items WHERE order_id = $1)`,
    [placed.body.id],
  )
  const incompleteDecline = await apiRequest(`/api/owner/orders/${placed.body.id}/decline`, {
    token: ownerSession.token,
    method: 'POST',
    body: { reason: 'Missing batch ledger' },
  })
  assert.equal(incompleteDecline.response.status, 409)
  assert.equal(incompleteDecline.body.code, 'ORDER_ALLOCATION_MISMATCH')
  const unchanged = await testPool.query(
    `SELECT o.status, m.stock, SUM(b.quantity_remaining)::int AS "batchStock",
       COUNT(sm.id)::int AS "returnMovements"
     FROM sales_orders o
     JOIN sales_order_items i ON i.order_id = o.id
     JOIN medicines m ON m.id = i.medicine_id
     JOIN inventory_batches b ON b.medicine_id = m.id
     LEFT JOIN stock_movements sm ON sm.medicine_id = m.id AND sm.movement_type = 'return'
     WHERE o.id = $1
     GROUP BY o.status, m.stock`,
    [placed.body.id],
  )
  assert.equal(unchanged.rows[0].status, 'pending')
  assert.equal(unchanged.rows[0].stock, 2)
  assert.equal(unchanged.rows[0].batchStock, 2)
  assert.equal(unchanged.rows[0].returnMovements, 0)

  const dispatchedMedicine = await createMedicine({ name: 'Dispatched Order', stock: 3 })
  const dispatched = await apiRequest('/api/orders', {
    token: customerSession.token,
    method: 'POST',
    body: orderBody(dispatchedMedicine, 1),
    idempotencyKey: randomUUID(),
  })
  assert.equal(dispatched.response.status, 201, dispatched.body?.error)
  for (const [status, expectedStatus] of [
    ['accepted', 'pending'],
    ['preparing', 'accepted'],
    ['ready', 'preparing'],
    ['out_for_delivery', 'ready'],
  ]) {
    const transition = await apiRequest(`/api/owner/orders/${dispatched.body.id}/transition`, {
      token: ownerSession.token,
      method: 'POST',
      body: { status, expectedStatus },
    })
    assert.equal(transition.response.status, 200, transition.body?.error)
  }
  const afterDispatch = await apiRequest(`/api/owner/orders/${dispatched.body.id}/decline`, {
    token: ownerSession.token,
    method: 'POST',
    body: { reason: 'Cannot decline after dispatch' },
  })
  assert.equal(afterDispatch.response.status, 409)
  assert.equal(afterDispatch.body.code, 'ORDER_NOT_PENDING')
  const stillDeducted = await testPool.query(
    `SELECT o.status, m.stock, SUM(b.quantity_remaining)::int AS "batchStock"
     FROM sales_orders o
     JOIN sales_order_items i ON i.order_id = o.id
     JOIN medicines m ON m.id = i.medicine_id
     JOIN inventory_batches b ON b.medicine_id = m.id
     WHERE o.id = $1
     GROUP BY o.status, m.stock`,
    [dispatched.body.id],
  )
  assert.equal(stillDeducted.rows[0].status, 'out_for_delivery')
  assert.equal(stillDeducted.rows[0].stock, 2)
  assert.equal(stillDeducted.rows[0].batchStock, 2)
})

test('catalog edits preserve audited stock and reject stock, batch, or expiry changes', async () => {
  const medicine = await createMedicine({ name: 'Owner Stock Edit', stock: 2, price: 9 })
  const catalogFields = {
    name: medicine.name,
    category: 'Tablets',
    pack: medicine.pack,
    brandName: medicine.brandName,
    genericName: medicine.genericName,
    strength: medicine.strength,
    dosageForm: medicine.dosageForm,
    packQuantity: medicine.packQuantity,
    packUnit: medicine.packUnit,
    price: medicine.price,
    reorderLevel: medicine.reorderLevel,
    sku: medicine.sku,
    manufacturer: medicine.manufacturer,
    gstRate: 0,
    hsnCode: medicine.hsnCode,
    prescriptionRequired: false,
    description: medicine.description,
    imageUrl: medicine.imageUrl,
  }
  const update = (body) => apiRequest(`/api/owner/medicines/${medicine.id}`, {
    token: ownerSession.token,
    method: 'PATCH',
    body,
  })
  const before = await testPool.query(
    `SELECT m.stock, SUM(b.quantity_remaining)::int AS "batchStock",
       (SELECT COUNT(*)::int FROM stock_movements sm WHERE sm.medicine_id = m.id) AS "movementCount"
     FROM medicines m JOIN inventory_batches b ON b.medicine_id = m.id
     WHERE m.id = $1 GROUP BY m.id`,
    [medicine.id],
  )

  const edited = await update({ ...catalogFields, price: 10.25, isActive: false, prescriptionRequired: true })
  assert.equal(edited.response.status, 200, edited.body?.error)
  assert.equal(edited.body.price, 10.25)
  assert.equal(edited.body.available, false)
  assert.equal(edited.body.prescriptionRequired, true)
  const directStockEdit = await update({ ...catalogFields, stock: 5 })
  assert.equal(directStockEdit.response.status, 400)
  assert.match(directStockEdit.body.error, /batch and stock controls/i)
  const directBatchEdit = await update({ ...catalogFields, batchNumber: 'UNTRACKED-BATCH' })
  assert.equal(directBatchEdit.response.status, 400)
  const directExpiryEdit = await update({ ...catalogFields, expiry: '2030-01-01' })
  assert.equal(directExpiryEdit.response.status, 400)

  const result = await testPool.query(
    `SELECT m.stock, SUM(b.quantity_remaining)::int AS "batchStock",
       (SELECT COUNT(*)::int FROM stock_movements sm WHERE sm.medicine_id = m.id) AS "movementCount"
     FROM medicines m
     JOIN inventory_batches b ON b.medicine_id = m.id
     WHERE m.id = $1 GROUP BY m.id`,
    [medicine.id],
  )
  assert.deepEqual(result.rows[0], before.rows[0])
})

test('owner receipts record supplier cost, reconcile stock, and keep expired lots unsellable', async () => {
  const medicine = await createMedicine({ name: 'Receipt Stock Test', stock: 0, price: 8 })
  const expiryDate = (offsetDays) => new Date(Date.now() + offsetDays * 86400000).toISOString().slice(0, 10)
  const summaryBefore = await apiRequest('/api/owner/inventory/summary', {
    token: ownerSession.token,
  })
  assert.equal(summaryBefore.response.status, 200)
  const receipt = (batchNumber, quantityReceived, expiry) => apiRequest('/api/owner/stock/receipts', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      medicineId: medicine.id,
      supplierName: 'Reliable Medical Supply',
      batchNumber,
      quantityReceived,
      purchasePrice: 13.25,
      expiryDate: expiry,
      pharmacyId: 999999,
    },
  })

  const expiredReceipt = await receipt('RCPT-EXPIRED', 4, expiryDate(-2))
  assert.equal(expiredReceipt.response.status, 201, expiredReceipt.body?.error)
  assert.equal(expiredReceipt.body.stock, 4)
  const validReceipt = await receipt('RCPT-VALID', 3, expiryDate(365))
  assert.equal(validReceipt.response.status, 201, validReceipt.body?.error)
  assert.equal(validReceipt.body.stock, 7)
  const summaryAfter = await apiRequest('/api/owner/inventory/summary', {
    token: ownerSession.token,
  })
  assert.equal(summaryAfter.response.status, 200)
  assert.equal(
    summaryAfter.body.inventoryPurchaseValueKnown - summaryBefore.body.inventoryPurchaseValueKnown,
    7 * 13.25,
  )
  assert.equal(
    summaryAfter.body.unitsWithoutKnownPurchaseCost,
    summaryBefore.body.unitsWithoutKnownPurchaseCost,
  )
  const duplicate = await receipt('RCPT-VALID', 5, expiryDate(365))
  assert.equal(duplicate.response.status, 409)

  const batches = await apiRequest(`/api/owner/medicines/${medicine.id}/batches`, {
    token: ownerSession.token,
  })
  assert.equal(batches.response.status, 200)
  assert.equal(batches.body.length, 2)
  assert.equal(batches.body[0].batchNumber, 'RCPT-EXPIRED')
  assert.equal(batches.body[0].supplierName, 'Reliable Medical Supply')
  assert.equal(batches.body[0].purchasePrice, 13.25)
  assert.equal(batches.body[0].isExpired, true)
  assert.equal(batches.body[0].isSellable, false)
  assert.equal(batches.body[0].quantityRemaining, 4)
  assert.equal(batches.body[0].sellableQuantity, 0)
  assert.equal(batches.body[1].isSellable, true)
  assert.equal(batches.body[1].quantityRemaining, 3)
  assert.equal(batches.body[1].sellableQuantity, 3)

  const ownerInventory = await apiRequest('/api/owner/medicines', {
    token: ownerSession.token,
  })
  assert.equal(ownerInventory.response.status, 200)
  const listedMedicine = ownerInventory.body.find((item) => item.id === medicine.id)
  assert.ok(listedMedicine)
  assert.equal(listedMedicine.stock, 7)
  assert.equal(listedMedicine.availableQuantity, 3)
  assert.equal(listedMedicine.available, true)
  assert.equal(batches.body.reduce((total, batch) => total + batch.quantityRemaining, 0), listedMedicine.stock)
  assert.equal(batches.body.reduce((total, batch) => total + batch.sellableQuantity, 0), listedMedicine.availableQuantity)

  await testPool.query(
    `UPDATE inventory_batches
     SET quantity_blocked = 1
     WHERE medicine_id = $1 AND batch_number = 'RCPT-VALID'`,
    [medicine.id],
  )
  const inventoryWithBlockedUnits = await apiRequest('/api/owner/medicines', {
    token: ownerSession.token,
  })
  assert.equal(inventoryWithBlockedUnits.response.status, 200)
  assert.equal(
    inventoryWithBlockedUnits.body.find((item) => item.id === medicine.id).availableQuantity,
    2,
  )
  const batchesWithBlockedUnits = await apiRequest(`/api/owner/medicines/${medicine.id}/batches`, {
    token: ownerSession.token,
  })
  const medicineWithBlockedUnits = inventoryWithBlockedUnits.body.find((item) => item.id === medicine.id)
  assert.equal(batchesWithBlockedUnits.response.status, 200)
  assert.equal(batchesWithBlockedUnits.body[1].quantityRemaining, 3)
  assert.equal(batchesWithBlockedUnits.body[1].quantityBlocked, 1)
  assert.equal(batchesWithBlockedUnits.body[1].sellableQuantity, 2)
  assert.equal(batchesWithBlockedUnits.body.reduce((total, batch) => total + batch.quantityRemaining, 0), medicineWithBlockedUnits.stock)
  assert.equal(batchesWithBlockedUnits.body.reduce((total, batch) => total + batch.sellableQuantity, 0), medicineWithBlockedUnits.availableQuantity)
  await testPool.query(
    `UPDATE inventory_batches
     SET quantity_blocked = 0
     WHERE medicine_id = $1 AND batch_number = 'RCPT-VALID'`,
    [medicine.id],
  )

  const audit = await testPool.query(
    `SELECT action, details->>'purchasePrice' AS "purchasePrice"
     FROM audit_events
     WHERE entity_type = 'inventory_batch' AND entity_id = $1`,
    [validReceipt.body.batchId],
  )
  assert.deepEqual(audit.rows, [{ action: 'stock_received', purchasePrice: '13.25' }])
  const purchaseMovement = await testPool.query(
    `SELECT movement_type AS type, quantity_change AS quantity, note
     FROM stock_movements WHERE inventory_batch_id = $1`,
    [validReceipt.body.batchId],
  )
  assert.equal(purchaseMovement.rows[0].type, 'purchase')
  assert.equal(purchaseMovement.rows[0].quantity, 3)
  assert.match(purchaseMovement.rows[0].note, /purchase price 13\.25/)

  const otherOwner = await apiRequest('/api/auth/signup', {
    method: 'POST',
    body: {
      role: 'pharmacy_owner',
      termsAccepted: true,
      termsVersion: testTermsVersion,
      email: `receipt-owner-${process.pid}@example.test`,
      password: 'order-test-password-2026',
      fullName: 'Receipt Test Owner',
      phone: '9876543211',
      pharmacyName: 'Other Receipt Pharmacy',
    },
  })
  assert.equal(otherOwner.response.status, 201, otherOwner.body?.error)
  await grantTestSubscription(otherOwner.body.user.pharmacyId)
  const otherOwnerInventory = await apiRequest('/api/owner/medicines', {
    token: otherOwner.body.token,
  })
  assert.equal(otherOwnerInventory.response.status, 200)
  assert.equal(otherOwnerInventory.body.some((item) => item.id === medicine.id), false)
  const crossPharmacyBatches = await apiRequest(`/api/owner/medicines/${medicine.id}/batches`, {
    token: otherOwner.body.token,
  })
  assert.equal(crossPharmacyBatches.response.status, 404)
  const crossPharmacyReceipt = await apiRequest('/api/owner/stock/receipts', {
    token: otherOwner.body.token,
    method: 'POST',
    body: {
      medicineId: medicine.id,
      supplierName: 'Other Supplier',
      batchNumber: 'OTHER-LOT',
      quantityReceived: 1,
      purchasePrice: 1,
      expiryDate: expiryDate(365),
    },
  })
  assert.equal(crossPharmacyReceipt.response.status, 404)

  const unavailable = await apiRequest('/api/orders', {
    token: customerSession.token,
    method: 'POST',
    body: orderBody(medicine, 4),
    idempotencyKey: randomUUID(),
  })
  assert.equal(unavailable.response.status, 409)
  const placed = await apiRequest('/api/orders', {
    token: customerSession.token,
    method: 'POST',
    body: orderBody(medicine, 3),
    idempotencyKey: randomUUID(),
  })
  assert.equal(placed.response.status, 201, placed.body?.error)
  const allocations = await testPool.query(
    `SELECT b.batch_number AS "batchNumber", a.quantity
     FROM order_item_batch_allocations a
     JOIN inventory_batches b ON b.id = a.inventory_batch_id
     JOIN sales_order_items i ON i.id = a.order_item_id
     WHERE i.order_id = $1`,
    [placed.body.id],
  )
  assert.deepEqual(allocations.rows, [{ batchNumber: 'RCPT-VALID', quantity: 3 }])
  const reconciledStock = await testPool.query(
    `SELECT m.stock, SUM(b.quantity_remaining)::int AS "batchStock"
     FROM medicines m JOIN inventory_batches b ON b.medicine_id = m.id
     WHERE m.id = $1 GROUP BY m.id`,
    [medicine.id],
  )
  assert.equal(reconciledStock.rows[0].stock, 4)
  assert.equal(reconciledStock.rows[0].batchStock, 4)
})

test('owner medicine routes scope edits, audit price changes, and deactivate without losing snapshots', async () => {
  const medicine = await createMedicine({ name: 'Owner Scoped Product', stock: 3, price: 10 })
  const catalogFields = {
    name: medicine.name,
    category: medicine.category,
    pack: medicine.pack,
    brandName: medicine.brandName,
    genericName: medicine.genericName,
    strength: medicine.strength,
    dosageForm: medicine.dosageForm,
    packQuantity: medicine.packQuantity,
    packUnit: medicine.packUnit,
    price: medicine.price,
    reorderLevel: medicine.reorderLevel,
    sku: medicine.sku,
    manufacturer: medicine.manufacturer,
    gstRate: medicine.gstRate,
    hsnCode: medicine.hsnCode,
    prescriptionRequired: medicine.prescriptionRequired,
    description: medicine.description,
    imageUrl: medicine.imageUrl,
  }
  assert.equal(medicine.pharmacyId, ownerSession.user.pharmacyId)
  await testPool.query(
    `UPDATE pharmacies SET approval_status = 'approved' WHERE id = $1`,
    [ownerSession.user.pharmacyId],
  )

  const otherOwner = await apiRequest('/api/auth/signup', {
    method: 'POST',
    body: {
      role: 'pharmacy_owner',
      termsAccepted: true,
      termsVersion: testTermsVersion,
      email: `product-owner-${process.pid}@example.test`,
      password: 'order-test-password-2026',
      fullName: 'Product Test Owner',
      phone: '8812345678',
      pharmacyName: 'Other Product Pharmacy',
    },
  })
  assert.equal(otherOwner.response.status, 201, otherOwner.body?.error)
  await grantTestSubscription(otherOwner.body.user.pharmacyId)
  const crossPharmacyEdit = await apiRequest(`/api/owner/medicines/${medicine.id}`, {
    token: otherOwner.body.token,
    method: 'PATCH',
    body: { ...catalogFields, price: 99 },
  })
  assert.equal(crossPharmacyEdit.response.status, 404)

  const invalidIdentifier = await apiRequest('/api/owner/medicines/1e0', {
    token: ownerSession.token,
    method: 'PATCH',
    body: { ...catalogFields },
  })
  assert.equal(invalidIdentifier.response.status, 400)
  const invalidPrice = await apiRequest(`/api/owner/medicines/${medicine.id}`, {
    token: ownerSession.token,
    method: 'PATCH',
    body: { ...catalogFields, price: 10.001 },
  })
  assert.equal(invalidPrice.response.status, 400)
  const invalidReorderLevel = await apiRequest(`/api/owner/medicines/${medicine.id}`, {
    token: ownerSession.token,
    method: 'PATCH',
    body: { ...catalogFields, reorderLevel: 1.5 },
  })
  assert.equal(invalidReorderLevel.response.status, 400)
  const invalidSku = await apiRequest('/api/owner/medicines', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      ...medicine,
      name: 'Malformed SKU Product',
      sku: 'bad sku!',
    },
  })
  assert.equal(invalidSku.response.status, 400)

  const edited = await apiRequest(`/api/owner/medicines/${medicine.id}`, {
    token: ownerSession.token,
    method: 'PATCH',
    body: { ...catalogFields, price: 12.75 },
  })
  assert.equal(edited.response.status, 200, edited.body?.error)
  assert.equal(edited.body.price, 12.75)
  const priceAudit = await testPool.query(
    `SELECT action, details->>'fromPrice' AS "fromPrice", details->>'toPrice' AS "toPrice"
     FROM audit_events
     WHERE entity_type = 'medicine' AND entity_id = $1 AND action = 'medicine_price_changed'`,
    [medicine.id],
  )
  assert.equal(priceAudit.rowCount, 1)
  assert.equal(priceAudit.rows[0].fromPrice, '10')
  assert.equal(priceAudit.rows[0].toPrice, '12.75')

  const placed = await apiRequest('/api/orders', {
    token: customerSession.token,
    method: 'POST',
    body: orderBody(edited.body),
    idempotencyKey: randomUUID(),
  })
  assert.equal(placed.response.status, 201, placed.body?.error)
  const catalogBeforeDeactivate = await apiRequest(
    `/api/catalog/medicines?pharmacyId=${medicine.pharmacyId}&q=${encodeURIComponent(medicine.name)}`,
  )
  assert.equal(catalogBeforeDeactivate.body.some((item) => item.id === medicine.id), true)

  const deactivated = await apiRequest(`/api/owner/medicines/${medicine.id}/deactivate`, {
    token: ownerSession.token,
    method: 'POST',
  })
  assert.equal(deactivated.response.status, 204)
  const ownerInventory = await apiRequest('/api/owner/medicines', {
    token: ownerSession.token,
  })
  assert.equal(ownerInventory.response.status, 200)
  const archivedMedicine = ownerInventory.body.find((item) => item.id === medicine.id)
  assert.ok(archivedMedicine)
  assert.equal(archivedMedicine.available, false)
  assert.equal(archivedMedicine.availableQuantity, 0)
  const expectedExpiry = await testPool.query(
    `SELECT COALESCE(
       (SELECT to_char(MIN(b.expiry_date), 'YYYY-MM-DD')
        FROM inventory_batches b
        WHERE b.medicine_id = m.id AND b.quantity_remaining > 0 AND b.expiry_date IS NOT NULL),
       to_char(m.expiry_date, 'YYYY-MM-DD')
     ) AS expiry
     FROM medicines m WHERE m.id = $1`,
    [medicine.id],
  )
  assert.equal(archivedMedicine.nextBatchExpiry, expectedExpiry.rows[0].expiry)
  const otherOwnerInventory = await apiRequest('/api/owner/medicines', {
    token: otherOwner.body.token,
  })
  assert.equal(otherOwnerInventory.response.status, 200)
  assert.equal(otherOwnerInventory.body.some((item) => item.id === medicine.id), false)
  const crossPharmacyInactiveEdit = await apiRequest(`/api/owner/medicines/${medicine.id}`, {
    token: otherOwner.body.token,
    method: 'PATCH',
    body: { ...catalogFields, name: 'Unauthorized edit' },
  })
  assert.equal(crossPharmacyInactiveEdit.response.status, 404)
  const crossPharmacyActivation = await apiRequest(`/api/owner/medicines/${medicine.id}/activate`, {
    token: otherOwner.body.token,
    method: 'POST',
  })
  assert.equal(crossPharmacyActivation.response.status, 404)
  const catalogAfterDeactivate = await apiRequest(
    `/api/catalog/medicines?pharmacyId=${medicine.pharmacyId}&q=${encodeURIComponent(medicine.name)}`,
  )
  assert.equal(catalogAfterDeactivate.body.some((item) => item.id === medicine.id), false)
  const history = await testPool.query(
    `SELECT i.medicine_name, i.unit_price::float8 AS "unitPrice",
       i.medicine_snapshot->>'sku' AS sku, m.is_active
     FROM sales_orders o
     JOIN sales_order_items i ON i.order_id = o.id
     JOIN medicines m ON m.id = i.medicine_id
     WHERE o.id = $1 AND i.medicine_id = $2`,
    [placed.body.id, medicine.id],
  )
  assert.equal(history.rowCount, 1)
  assert.equal(history.rows[0].medicine_name, medicine.name)
  assert.equal(history.rows[0].unitPrice, 12.75)
  assert.equal(history.rows[0].sku, medicine.sku)
  assert.equal(history.rows[0].is_active, false)

  const inactiveEdit = await apiRequest(`/api/owner/medicines/${medicine.id}`, {
    token: ownerSession.token,
    method: 'PATCH',
    body: { ...catalogFields, name: 'Owner Scoped Product Restored' },
  })
  assert.equal(inactiveEdit.response.status, 200, inactiveEdit.body?.error)
  assert.equal(inactiveEdit.body.available, false)
  const reactivated = await apiRequest(`/api/owner/medicines/${medicine.id}/activate`, {
    token: ownerSession.token,
    method: 'POST',
  })
  assert.equal(reactivated.response.status, 204)
  const activeInventory = await apiRequest('/api/owner/medicines', {
    token: ownerSession.token,
  })
  const restoredMedicine = activeInventory.body.find((item) => item.id === medicine.id)
  assert.ok(restoredMedicine)
  assert.equal(restoredMedicine.available, true)
  assert.equal(restoredMedicine.customerListingStatus, 'pending')
  const catalogAfterReactivate = await apiRequest(
    `/api/catalog/medicines?pharmacyId=${medicine.pharmacyId}&q=${encodeURIComponent(inactiveEdit.body.name)}`,
  )
  assert.equal(catalogAfterReactivate.body.some((item) => item.id === medicine.id), false)
})

test('owner medicine creation validates price and identity and preserves listing state', async () => {
  const listingBody = {
    name: `Listing state ${process.pid}`,
    category: 'Tablets',
    pack: '10 tablets',
    genericName: 'Paracetamol',
    strength: '500 mg',
    dosageForm: 'Tablet',
    packQuantity: 10,
    packUnit: 'tablets',
    price: 85,
    stock: 0,
    reorderLevel: 10,
    prescriptionRequired: false,
  }

  const invalidPrice = await apiRequest('/api/owner/medicines', {
    token: ownerSession.token,
    method: 'POST',
    body: { ...listingBody, price: 0 },
  })
  assert.equal(invalidPrice.response.status, 400)

  const invalidIdentity = await apiRequest('/api/owner/medicines', {
    token: ownerSession.token,
    method: 'POST',
    body: { ...listingBody, genericName: '   ' },
  })
  assert.equal(invalidIdentity.response.status, 400)

  const missingOpeningBatch = await apiRequest('/api/owner/medicines', {
    token: ownerSession.token,
    method: 'POST',
    body: { ...listingBody, name: `${listingBody.name} missing batch`, stock: 4 },
  })
  assert.equal(missingOpeningBatch.response.status, 400)
  assert.match(missingOpeningBatch.body.error, /actual batch number/i)
  const rejectedMedicine = await testPool.query(
    'SELECT id FROM medicines WHERE pharmacy_id = $1 AND name = $2',
    [ownerSession.user.pharmacyId, `${listingBody.name} missing batch`],
  )
  assert.deepEqual(rejectedMedicine.rows, [])

  const missingOpeningExpiry = await apiRequest('/api/owner/medicines', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      ...listingBody,
      name: `${listingBody.name} missing expiry`,
      stock: 4,
      batchNumber: 'LOT-WITHOUT-EXPIRY',
    },
  })
  assert.equal(missingOpeningExpiry.response.status, 400)
  assert.match(missingOpeningExpiry.body.error, /expiry date/i)
  const missingExpiryMedicine = await testPool.query(
    'SELECT id FROM medicines WHERE pharmacy_id = $1 AND name = $2',
    [ownerSession.user.pharmacyId, `${listingBody.name} missing expiry`],
  )
  assert.deepEqual(missingExpiryMedicine.rows, [])

  const active = await apiRequest('/api/owner/medicines', {
    token: ownerSession.token,
    method: 'POST',
    body: listingBody,
  })
  assert.equal(active.response.status, 201, active.body?.error)
  assert.equal(active.body.pharmacyId, ownerSession.user.pharmacyId)
  assert.equal(active.body.isActive, true)
  assert.equal(active.body.available, true)

  const inactive = await apiRequest('/api/owner/medicines', {
    token: ownerSession.token,
    method: 'POST',
    body: { ...listingBody, name: `${listingBody.name} inactive`, isActive: false },
  })
  assert.equal(inactive.response.status, 201, inactive.body?.error)
  assert.equal(inactive.body.isActive, false)
  assert.equal(inactive.body.available, false)

  const openingStock = await apiRequest('/api/owner/medicines', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      ...listingBody,
      name: `${listingBody.name} opening stock`,
      stock: 4,
      batchNumber: 'REAL-LOT-2026',
      expiry: '2035-01-01',
    },
  })
  assert.equal(openingStock.response.status, 201, openingStock.body?.error)
  const openingBatch = await testPool.query(
    'SELECT batch_number FROM inventory_batches WHERE medicine_id = $1',
    [openingStock.body.id],
  )
  assert.deepEqual(openingBatch.rows, [{ batch_number: 'REAL-LOT-2026' }])

  const ownerListings = await apiRequest('/api/owner/medicines', { token: ownerSession.token })
  assert.equal(ownerListings.body.some((item) => item.id === inactive.body.id), true)
  const catalog = await apiRequest(`/api/catalog/medicines?q=${encodeURIComponent(inactive.body.name)}`)
  assert.equal(catalog.body.some((item) => item.id === inactive.body.id), false)
})

test('owner inventory summary separates sellable stock, recorded costs, and expired stock', async () => {
  const readiness = await apiRequest('/api/health/ready')
  assert.equal(readiness.response.status, 200, readiness.body?.code)
  assert.equal(readiness.body.apiContractVersion, '1')
  assert.equal(readiness.response.headers.get('x-pharma-api-version'), '1')
  assert.equal(typeof readiness.body.schemaVersion, 'string')

  const unauthenticated = await apiRequest('/api/owner/inventory/summary')
  assert.equal(unauthenticated.response.status, 401)
  const customerAccess = await apiRequest('/api/owner/inventory/summary', { token: customerSession.token })
  assert.equal(customerAccess.response.status, 403)

  const readSummary = async (token = ownerSession.token) => {
    let response
    try {
      response = await apiRequest('/api/owner/inventory/summary', { token })
    } catch (error) {
      throw new Error(`Inventory summary request failed: ${error.message}\n${sanitizedApiOutput()}`, { cause: error })
    }
    assert.equal(response.response.status, 200, response.body?.error)
    return response.body
  }
  const before = await readSummary()
  if (before.totalMedicines === 0) {
    assert.deepEqual(before, {
      totalMedicines: 0,
      activeMedicines: 0,
      physicalStock: 0,
      reservedStock: 0,
      sellableUnits: 0,
      lowStock: 0,
      outOfStock: 0,
      expiringMedicines: 0,
      expiredMedicines: 0,
      potentialSalesValue: 0,
      expiredUnits: 0,
      inventoryPurchaseValueKnown: 0,
      unitsWithoutKnownPurchaseCost: 0,
      expiringBatches30Days: 0,
    })
  }
  const knownCost = await createMedicine({ name: 'Summary Known Cost', stock: 4, price: 20 })
  await testPool.query(
    `UPDATE inventory_batches
     SET purchase_price = 2.5, purchase_cost_known = true
     WHERE medicine_id = $1`,
    [knownCost.id],
  )
  await createMedicine({ name: 'Summary Unknown Cost', stock: 2, price: 12 })
  await createMedicine({ name: 'Summary Expired', stock: 3, price: 5, expiry: '2000-01-01' })
  const soonExpiry = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10)
  await createMedicine({ name: 'Summary Expiring Soon', stock: 1, price: 5, expiry: soonExpiry })
  const after = await readSummary()

  assert.equal(after.totalMedicines - before.totalMedicines, 4)
  assert.equal(after.activeMedicines - before.activeMedicines, 4)
  assert.equal(after.physicalStock - before.physicalStock, 10)
  assert.equal(after.sellableUnits - before.sellableUnits, 7)
  assert.equal(after.reservedStock - before.reservedStock, 0)
  assert.equal(after.lowStock - before.lowStock, 3)
  assert.equal(after.outOfStock - before.outOfStock, 1)
  assert.equal(after.inventoryPurchaseValueKnown - before.inventoryPurchaseValueKnown, 10)
  assert.equal(after.unitsWithoutKnownPurchaseCost - before.unitsWithoutKnownPurchaseCost, 6)
  assert.equal(
    Number((after.potentialSalesValue - before.potentialSalesValue).toFixed(2)),
    109,
  )
  assert.equal(after.expiringMedicines - before.expiringMedicines, 1)
  assert.equal(after.expiredMedicines - before.expiredMedicines, 1)
  assert.equal(after.expiringBatches30Days - before.expiringBatches30Days, 1)
  assert.equal(after.expiredUnits - before.expiredUnits, 3)

  await createMedicine({
    name: 'Summary Other Pharmacy',
    stock: 100,
    price: 500,
    token: otherOwnerSession.token,
  })
  const otherPharmacySummary = await readSummary(otherOwnerSession.token)
  assert.deepEqual(await readSummary(), after)

  const reservedMedicine = await createMedicine({ name: 'Summary Reserved Stock', stock: 4, price: 8 })
  const reservedOrder = await apiRequest('/api/orders', {
    token: customerSession.token,
    method: 'POST',
    body: orderBody(reservedMedicine, 2),
    idempotencyKey: randomUUID(),
  })
  assert.equal(reservedOrder.response.status, 201, reservedOrder.body?.error)
  const afterReservation = await readSummary()
  assert.equal(afterReservation.physicalStock, after.physicalStock + 4)
  assert.equal(afterReservation.sellableUnits, after.sellableUnits + 2)
  assert.equal(afterReservation.reservedStock, after.reservedStock + 2)
  assert.equal(afterReservation.potentialSalesValue, after.potentialSalesValue + 16)
  assert.deepEqual(await readSummary(otherOwnerSession.token), otherPharmacySummary)
})

test('catalog comparison separates listings with different product identity fields', async () => {
  await testPool.query(
    `UPDATE pharmacies SET approval_status = 'approved' WHERE id = ANY($1::int[])`,
    [[ownerSession.user.pharmacyId, otherOwnerSession.user.pharmacyId]],
  )

  const identity = {
    brandName: 'Vitamin C Demo',
    genericName: 'Ascorbic acid',
    strength: '500 mg',
    dosageForm: 'Tablet',
    packQuantity: 10,
    packUnit: 'tablets',
  }
  const source = await createMedicine({
    name: 'Compare Identity Source',
    stock: 5,
    token: ownerSession.token,
    ...identity,
  })
  const exactMatch = await createMedicine({
    name: 'Compare Identity Exact',
    stock: 5,
    token: otherOwnerSession.token,
    ...identity,
  })
  const variants = []
  for (const variant of [
    { name: 'Compare Identity Brand', brandName: 'Different Brand' },
    { name: 'Compare Identity Ingredient', genericName: 'Different ingredient' },
    { name: 'Compare Identity Strength', strength: '1000 mg' },
    { name: 'Compare Identity Form', dosageForm: 'Capsule' },
    { name: 'Compare Identity Pack', packQuantity: 20 },
  ]) {
    variants.push(await createMedicine({
      name: variant.name,
      stock: 5,
      token: otherOwnerSession.token,
      ...identity,
      ...variant,
    }))
  }

  const comparison = await apiRequest(`/api/catalog/compare?productKey=${source.id}`)
  assert.equal(comparison.response.status, 200, comparison.body?.error)
  assert.equal(comparison.body.product.identityComplete, true)
  assert.deepEqual(
    comparison.body.listings.map((listing) => listing.medicineId).sort((a, b) => a - b),
    [source.id, exactMatch.id].sort((a, b) => a - b),
  )
  assert.deepEqual(
    comparison.body.nonIdenticalListings.map((listing) => listing.medicineId).sort((a, b) => a - b),
    variants.map((medicine) => medicine.id).sort((a, b) => a - b),
  )
  assert.ok(comparison.body.nonIdenticalListings.every((listing) => listing.nonIdentical))
  assert.ok(comparison.body.listings.every((listing) => !('estimatedDeliveryTotal' in listing)))
})

test('approved product comparison and customer refill reminders work from catalog IDs', async () => {
  await testPool.query(
    `UPDATE pharmacies SET approval_status = 'approved' WHERE id = $1`,
    [ownerSession.user.pharmacyId],
  )
  const medicine = await createMedicine({ name: 'Catalog Reminder Demo', stock: 4 })
  const medicineDetails = await apiRequest(`/api/medicines/${medicine.id}`)
  assert.equal(medicineDetails.response.status, 200, medicineDetails.body?.error)
  assert.equal(medicineDetails.body.medicine.expiryDate, '2035-01-01')
  const comparison = await apiRequest(`/api/catalog/compare?productKey=${medicine.id}`)
  assert.equal(comparison.response.status, 200, comparison.body?.error)
  assert.equal(comparison.body.product.id, medicine.id)
  assert.ok(comparison.body.listings.some((listing) => listing.medicineId === medicine.id))

  const reminder = await apiRequest('/api/me/reminders', {
    token: customerSession.token,
    method: 'POST',
    body: {
      medicineId: medicine.id,
      pharmacyId: medicine.pharmacyId,
      nextReminderDate: '2099-12-31',
      intervalDays: 30,
    },
  })
  assert.equal(reminder.response.status, 201, reminder.body?.error)
  assert.equal(reminder.body.pharmacyId, medicine.pharmacyId)
  assert.equal(reminder.body.nextReminderDate, '2099-12-31')
  assert.equal(reminder.body.optIn, true)

  const todayReminder = await apiRequest(`/api/me/reminders/${reminder.body.id}`, {
    token: customerSession.token,
    method: 'PATCH',
    body: {
      nextReminderDate: dateInTimeZone(new Date()),
      intervalDays: 7,
    },
  })
  assert.equal(todayReminder.response.status, 200, todayReminder.body?.error)
  assert.equal(todayReminder.body.intervalDays, 7)

  const invalidInterval = await apiRequest(`/api/me/reminders/${reminder.body.id}`, {
    token: customerSession.token,
    method: 'PATCH',
    body: { intervalDays: 0 },
  })
  assert.equal(invalidInterval.response.status, 400)

  const pastDate = await apiRequest(`/api/me/reminders/${reminder.body.id}`, {
    token: customerSession.token,
    method: 'PATCH',
    body: { nextReminderDate: '2000-01-01' },
  })
  assert.equal(pastDate.response.status, 400)

  const saved = await apiRequest('/api/me/reminders', { token: customerSession.token })
  assert.equal(saved.response.status, 200)
  assert.equal(
    saved.body.reminders.find((item) => item.id === reminder.body.id)?.nextReminderDate,
    dateInTimeZone(new Date()),
  )

  const cancelled = await apiRequest(`/api/me/reminders/${reminder.body.id}`, {
    token: customerSession.token,
    method: 'PATCH',
    body: { optIn: false },
  })
  assert.equal(cancelled.response.status, 200, cancelled.body?.error)
  assert.equal(cancelled.body.optIn, false)
})

test('confirmed checkout quotes can be placed as orders', async () => {
  await testPool.query(
    `UPDATE pharmacies SET approval_status = 'approved' WHERE id = $1`,
    [ownerSession.user.pharmacyId],
  )
  const medicine = await createMedicine({ name: 'Confirmed Checkout Demo', stock: 3, price: 12 })
  await testPool.query(
    `INSERT INTO pharmacy_settings (setting_key, setting_value)
     VALUES ($1, $2::jsonb)
     ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value`,
    [`marketplace:${medicine.pharmacyId}`, JSON.stringify({ pickupAvailable: false, deliveryFee: 42 })],
  )
  const ownerSettings = await apiRequest('/api/owner/marketplace-settings', { token: ownerSession.token })
  assert.equal(ownerSettings.response.status, 200, ownerSettings.body?.error)
  assert.equal(ownerSettings.body.name, ownerSession.user.pharmacyName)
  assert.equal(ownerSettings.body.deliveryAvailable, true)
  assert.equal(ownerSettings.body.upiQrUploadsEnabled, uploadIntegrationEnabled)
  const otherOwnerSettings = await apiRequest('/api/owner/marketplace-settings', { token: otherOwnerSession.token })
  assert.equal(otherOwnerSettings.response.status, 200, otherOwnerSettings.body?.error)
  assert.equal(otherOwnerSettings.body.name, otherOwnerSession.user.pharmacyName)

  const customerSettingsWrite = await apiRequest('/api/owner/marketplace-settings', {
    token: customerSession.token,
    method: 'PUT',
    body: {
      deliveryAvailable: false,
      pickupAvailable: false,
      deliveryFee: 42,
      latitude: null,
      longitude: null,
    },
  })
  assert.equal(customerSettingsWrite.response.status, 403)

  const enabledWithoutFee = await apiRequest('/api/owner/marketplace-settings', {
    token: ownerSession.token,
    method: 'PUT',
    body: {
      name: ownerSession.user.pharmacyName,
      deliveryAvailable: true,
      pickupAvailable: false,
      deliveryFee: null,
      latitude: null,
      longitude: null,
    },
  })
  assert.equal(enabledWithoutFee.response.status, 400)

  const crossPharmacySettings = await apiRequest('/api/owner/marketplace-settings', {
    token: ownerSession.token,
    method: 'PUT',
    body: {
      name: 'Updated Checkout Pharmacy',
      deliveryAvailable: false,
      pickupAvailable: false,
      deliveryFee: 42,
      latitude: 13.0827,
      longitude: 80.2707,
      pharmacyId: otherOwnerSession.user.pharmacyId,
    },
  })
  assert.equal(crossPharmacySettings.response.status, 400)

  const savedSettings = await apiRequest('/api/owner/marketplace-settings', {
    token: ownerSession.token,
    method: 'PUT',
    body: {
      name: 'Updated Checkout Pharmacy',
      deliveryAvailable: false,
      pickupAvailable: false,
      deliveryFee: 42,
      latitude: 13.0827,
      longitude: 80.2707,
    },
  })
  assert.equal(savedSettings.response.status, 200, savedSettings.body?.error)
  assert.equal(savedSettings.body.name, 'Updated Checkout Pharmacy')
  assert.equal(savedSettings.body.deliveryAvailable, false)
  const publicSettings = await apiRequest(`/api/pharmacies/${medicine.pharmacyId}`)
  assert.equal(publicSettings.response.status, 200, publicSettings.body?.error)
  assert.equal(publicSettings.body.deliveryAvailable, false)
  assert.equal(publicSettings.body.deliveryFee, 42)
  const catalogPharmacies = await apiRequest('/api/catalog/pharmacies')
  const configuredPharmacy = catalogPharmacies.body.find((item) => item.id === medicine.pharmacyId)
  assert.equal(configuredPharmacy?.deliveryAvailable, false)
  assert.equal(configuredPharmacy?.deliveryFee, 42)

  const checkout = {
    items: [{ medicineId: medicine.id, pharmacy_id: medicine.pharmacyId, quantity: 1 }],
    paymentMethod: 'Cash on Delivery',
    fulfillmentMethod: 'pickup',
    discountCode: null,
  }
  const unavailablePickup = await apiRequest('/api/checkout/quote', {
    token: customerSession.token,
    method: 'POST',
    body: checkout,
  })
  assert.equal(unavailablePickup.response.status, 409)
  assert.match(unavailablePickup.body.error, /does not offer pickup/)

  const missingAddress = await apiRequest('/api/checkout/quote', {
    token: customerSession.token,
    method: 'POST',
    body: { ...checkout, fulfillmentMethod: 'delivery' },
  })
  assert.equal(missingAddress.response.status, 400)
  assert.match(missingAddress.body.error, /saved address/)

  const missingRequiredAddressFields = await apiRequest('/api/me/addresses', {
    token: customerSession.token,
    method: 'POST',
    body: {
      label: 'Incomplete address',
      address: '42 Test Street',
      locality: '',
      city: 'Chennai',
      postalCode: '',
    },
  })
  assert.equal(missingRequiredAddressFields.response.status, 400)
  assert.match(missingRequiredAddressFields.body.error, /locality.*city.*PIN/i)

  const missingStreetAddress = await apiRequest('/api/me/addresses', {
    token: customerSession.token,
    method: 'POST',
    body: {
      label: 'Address missing street',
      address: '',
      locality: 'Adyar',
      city: 'Chennai',
      postalCode: '600001',
      latitude: 13.0067,
      longitude: 80.2570,
    },
  })
  assert.equal(missingStreetAddress.response.status, 400)
  assert.match(missingStreetAddress.body.error, /street address/i)

  const invalidPinCode = await apiRequest('/api/me/addresses', {
    token: customerSession.token,
    method: 'POST',
    body: {
      label: 'Invalid PIN address',
      address: '42 Test Street',
      locality: 'Adyar',
      city: 'Chennai',
      postalCode: '60000',
    },
  })
  assert.equal(invalidPinCode.response.status, 400)
  assert.match(invalidPinCode.body.error, /PIN/i)
  const longPinCode = await apiRequest('/api/me/addresses', {
    token: customerSession.token,
    method: 'POST',
    body: {
      label: 'Long PIN address',
      address: '42 Test Street',
      locality: 'Adyar',
      city: 'Chennai',
      postalCode: '6000010',
    },
  })
  assert.equal(longPinCode.response.status, 400)
  assert.match(longPinCode.body.error, /PIN/i)

  const otherCustomerAddress = await apiRequest('/api/me/addresses', {
    token: secondCustomerSession.token,
    method: 'POST',
    body: {
      label: 'Test address',
      contactPhone: null,
      address: '42 Test Street',
      locality: 'Adyar',
      city: 'Chennai',
      state: 'Tamil Nadu',
      postalCode: '600001',
      latitude: null,
      longitude: null,
      isDefault: true,
    },
  })
  assert.equal(otherCustomerAddress.response.status, 201, otherCustomerAddress.body?.error)
  const unownedAddress = await apiRequest('/api/checkout/quote', {
    token: customerSession.token,
    method: 'POST',
    body: { ...checkout, fulfillmentMethod: 'delivery', addressId: otherCustomerAddress.body.id },
  })
  assert.equal(unownedAddress.response.status, 400)
  assert.match(unownedAddress.body.error, /saved address/)

  const customerAddress = await apiRequest('/api/me/addresses', {
    token: customerSession.token,
    method: 'POST',
    body: {
      label: 'Customer delivery address',
      contactPhone: null,
      address: '7 Customer Road',
      locality: 'T Nagar',
      city: 'Chennai',
      state: 'Tamil Nadu',
      postalCode: '600017',
      latitude: null,
      longitude: null,
      isDefault: true,
    },
  })
  assert.equal(customerAddress.response.status, 201, customerAddress.body?.error)
  assert.equal(customerAddress.body.address, '7 Customer Road, T Nagar')
  assert.equal(customerAddress.body.postalCode, '600017')
  const savedAddresses = await apiRequest('/api/me/addresses', { token: customerSession.token })
  assert.ok(savedAddresses.body.addresses.some((address) => address.id === customerAddress.body.id))
  const otherAccountAddresses = await apiRequest('/api/me/addresses', { token: secondCustomerSession.token })
  assert.equal(otherAccountAddresses.body.addresses.some((address) => address.id === customerAddress.body.id), false)

  const otherAccountAddressEdit = await apiRequest(`/api/me/addresses/${customerAddress.body.id}`, {
    token: secondCustomerSession.token,
    method: 'PATCH',
    body: { label: 'Unauthorized edit' },
  })
  assert.equal(otherAccountAddressEdit.response.status, 404)

  const disabledDeliveryQuote = await apiRequest('/api/checkout/quote', {
    token: customerSession.token,
    method: 'POST',
    body: { ...checkout, fulfillmentMethod: 'delivery', addressId: customerAddress.body.id },
  })
  assert.equal(disabledDeliveryQuote.response.status, 409)
  assert.match(disabledDeliveryQuote.body.error, /not enabled/i)

  const reenabledSettings = await apiRequest('/api/owner/marketplace-settings', {
    token: ownerSession.token,
    method: 'PUT',
    body: {
      name: ownerSession.user.pharmacyName,
      deliveryAvailable: true,
      pickupAvailable: false,
      deliveryFee: 42,
      latitude: 13.0827,
      longitude: 80.2707,
    },
  })
  assert.equal(reenabledSettings.response.status, 200, reenabledSettings.body?.error)

  const deliveryQuote = await apiRequest('/api/checkout/quote', {
    token: customerSession.token,
    method: 'POST',
    body: { ...checkout, fulfillmentMethod: 'delivery', addressId: customerAddress.body.id },
  })
  assert.equal(deliveryQuote.response.status, 200, deliveryQuote.body?.error)
  assert.equal(deliveryQuote.body.deliveryFee, 42)
  assert.ok(Math.abs(
    deliveryQuote.body.total -
      (deliveryQuote.body.subtotal - deliveryQuote.body.discountAmount +
        deliveryQuote.body.taxAmount + deliveryQuote.body.deliveryFee),
  ) < 0.001)

  await testPool.query(
    `UPDATE pharmacy_settings SET setting_value = $2::jsonb WHERE setting_key = $1`,
    [`marketplace:${medicine.pharmacyId}`, JSON.stringify({ pickupAvailable: true, deliveryFee: null })],
  )
  const quote = await apiRequest('/api/checkout/quote', {
    token: customerSession.token,
    method: 'POST',
    body: checkout,
  })
  assert.equal(quote.response.status, 200, quote.body?.error)
  assert.equal(quote.body.pharmacyId, medicine.pharmacyId)

  const codIdempotencyKey = randomUUID()
  const codOrderBody = { ...checkout, quoteId: quote.body.quoteId }
  const placed = await apiRequest('/api/orders', {
    token: customerSession.token,
    method: 'POST',
    body: codOrderBody,
    idempotencyKey: codIdempotencyKey,
  })
  assert.equal(placed.response.status, 201, placed.body?.error)
  assert.equal(placed.body.status, 'pending')
  assert.equal(placed.body.fulfillmentMethod, 'pickup')
  assert.equal(placed.body.paymentMethod, 'Cash on Delivery')
  assert.equal(placed.body.paymentStatus, 'pending')
  assert.ok(placed.body.orderNumber)
  const pickupEvents = await apiRequest(`/api/me/orders/${placed.body.id}/events`, {
    token: customerSession.token,
  })
  assert.equal(pickupEvents.response.status, 200, pickupEvents.body?.error)
  assert.deepEqual(pickupEvents.body.map((event) => event.status), ['pending'])
  assert.ok(pickupEvents.body[0].createdAt)
  const confirmedOrder = await apiRequest(`/api/orders/${placed.body.id}`, {
    token: customerSession.token,
  })
  assert.equal(confirmedOrder.response.status, 200, confirmedOrder.body?.error)
  assert.equal(confirmedOrder.body.id, placed.body.id)
  assert.equal(confirmedOrder.body.orderNumber, placed.body.orderNumber)
  assert.equal(confirmedOrder.body.status, placed.body.status)
  assert.equal(confirmedOrder.body.pharmacyName, placed.body.pharmacyName)
  assert.equal(confirmedOrder.body.paymentMethod, placed.body.paymentMethod)
  assert.equal(confirmedOrder.body.paymentStatus, placed.body.paymentStatus)
  assert.equal(confirmedOrder.body.total, placed.body.total)
  const customerOrders = await apiRequest('/api/customer/orders', {
    token: customerSession.token,
  })
  assert.equal(customerOrders.response.status, 200, customerOrders.body?.error)
  assert.ok(customerOrders.body.some((order) => order.id === placed.body.id))
  const otherCustomerOrders = await apiRequest('/api/customer/orders', {
    token: secondCustomerSession.token,
  })
  assert.equal(otherCustomerOrders.response.status, 200, otherCustomerOrders.body?.error)
  assert.equal(otherCustomerOrders.body.some((order) => order.id === placed.body.id), false)
  const stockAfterConfirmationRead = await testPool.query('SELECT stock FROM medicines WHERE id = $1', [medicine.id])
  assert.equal(stockAfterConfirmationRead.rows[0].stock, 2)
  const replayedCodOrder = await apiRequest('/api/orders', {
    token: customerSession.token,
    method: 'POST',
    body: codOrderBody,
    idempotencyKey: codIdempotencyKey,
  })
  assert.equal(replayedCodOrder.response.status, 200, replayedCodOrder.body?.error)
  assert.equal(replayedCodOrder.body.id, placed.body.id)
  assert.equal(replayedCodOrder.body.idempotentReplay, true)
  const upiCheckout = { ...checkout, paymentMethod: 'UPI Payment' }
  const upiQuote = await apiRequest('/api/checkout/quote', {
    token: customerSession.token,
    method: 'POST',
    body: upiCheckout,
  })
  assert.equal(upiQuote.response.status, 200, upiQuote.body?.error)
  const referenceAttempt = await apiRequest('/api/orders', {
    token: customerSession.token,
    method: 'POST',
    body: {
      ...upiCheckout,
      quoteId: upiQuote.body.quoteId,
      paymentReference: 'CUSTOMER-REFERENCE-123',
    },
    idempotencyKey: randomUUID(),
  })
  assert.equal(referenceAttempt.response.status, 400)
  assert.match(referenceAttempt.body.error, /does not accept payment references/)
  const stockAfterReferenceAttempt = await testPool.query('SELECT stock FROM medicines WHERE id = $1', [medicine.id])
  assert.equal(stockAfterReferenceAttempt.rows[0].stock, 2)
  const upiOrder = await apiRequest('/api/orders', {
    token: customerSession.token,
    method: 'POST',
    body: { ...upiCheckout, quoteId: upiQuote.body.quoteId },
    idempotencyKey: randomUUID(),
  })
  assert.equal(upiOrder.response.status, 201, upiOrder.body?.error)
  assert.equal(upiOrder.body.paymentMethod, 'UPI Payment')
  assert.equal(upiOrder.body.paymentStatus, 'pending')
  const savedUpiPayment = await testPool.query(
    'SELECT status, reference FROM payments WHERE order_id = $1',
    [upiOrder.body.id],
  )
  assert.deepEqual(savedUpiPayment.rows[0], { status: 'pending', reference: null })
  const stock = await testPool.query('SELECT stock FROM medicines WHERE id = $1', [medicine.id])
  assert.equal(stock.rows[0].stock, 1)
})

test('owner dashboard aggregates batch stock, expiry, pending orders, and collected payments', async () => {
  const medicine = await createMedicine({ name: 'Owner Dashboard Batch', stock: 4, price: 37.5 })
  await testPool.query(
    `UPDATE medicines SET reorder_level = 5 WHERE id = $1`,
    [medicine.id],
  )
  await testPool.query(
    `UPDATE inventory_batches SET expiry_date = (now() AT TIME ZONE 'UTC')::date + 5
     WHERE medicine_id = $1`,
    [medicine.id],
  )

  const placed = await apiRequest('/api/orders', {
    token: customerSession.token,
    method: 'POST',
    body: orderBody(medicine),
    idempotencyKey: randomUUID(),
  })
  assert.equal(placed.response.status, 201, placed.body?.error)
  const order = await testPool.query(
    `SELECT id, total FROM sales_orders WHERE pharmacy_id = $1 ORDER BY id DESC LIMIT 1`,
    [ownerSession.user.pharmacyId],
  )
  await testPool.query(`UPDATE payments SET status = 'paid' WHERE order_id = $1`, [order.rows[0].id])

  const [dashboard, alerts, rawTotals] = await Promise.all([
    apiRequest('/api/owner/dashboard?range=week', { token: ownerSession.token }),
    apiRequest('/api/owner/alerts', { token: ownerSession.token }),
    testPool.query(
      `WITH medicine_stock AS (
         SELECT m.id, m.reorder_level,
           CASE
             WHEN m.expiry_date IS NOT NULL AND m.expiry_date < (now() AT TIME ZONE 'UTC')::date THEN 0
             WHEN EXISTS (SELECT 1 FROM inventory_batches ib WHERE ib.medicine_id = m.id)
               THEN LEAST(m.stock, COALESCE((
                 SELECT SUM(ib.quantity_remaining - ib.quantity_blocked)::int
                 FROM inventory_batches ib
                 WHERE ib.medicine_id = m.id AND ib.quantity_remaining > ib.quantity_blocked
                   AND (ib.expiry_date IS NULL OR ib.expiry_date >= (now() AT TIME ZONE 'UTC')::date)
               ), 0))
             ELSE m.stock
           END AS sellable_stock
         FROM medicines m WHERE m.pharmacy_id = $1 AND m.is_active
       )
       SELECT
         (SELECT COUNT(*)::int FROM medicine_stock) AS "activeMedicines",
         (SELECT COALESCE(SUM(sellable_stock), 0)::int FROM medicine_stock) AS "sellableUnits",
         (SELECT COUNT(*)::int FROM medicine_stock
          WHERE sellable_stock > 0 AND sellable_stock <= reorder_level) AS "lowStock",
         (SELECT COUNT(*)::int FROM medicine_stock WHERE sellable_stock = 0) AS "outOfStock",
         (SELECT COUNT(*)::int FROM sales_orders WHERE pharmacy_id = $1 AND status = 'pending') AS pending,
         (SELECT COUNT(*)::int FROM sales_orders
          WHERE pharmacy_id = $1 AND order_channel = 'ONLINE'
            AND created_at >= date_trunc('day', now())) AS "todayOnlineOrders",
         (SELECT COUNT(*)::int FROM sales_orders
          WHERE pharmacy_id = $1 AND order_channel = 'ONLINE' AND status = 'pending') AS "pendingOnlineOrders",
         (SELECT COALESCE(SUM(total), 0)::float8 FROM sales_orders
          WHERE pharmacy_id = $1 AND created_at >= date_trunc('day', now())
            AND status NOT IN ('cancelled', 'declined')) AS "todayGrossSales",
         (SELECT approval_status FROM pharmacies WHERE id = $1) AS "pharmacyApprovalStatus",
         (SELECT COUNT(*)::int FROM inventory_batches ib JOIN medicines m ON m.id = ib.medicine_id
          WHERE m.pharmacy_id = $1 AND m.is_active AND ib.quantity_remaining > ib.quantity_blocked
            AND ib.expiry_date >= (now() AT TIME ZONE 'UTC')::date
            AND ib.expiry_date <= (now() AT TIME ZONE 'UTC')::date + 7) AS "batches7Days",
         (SELECT COALESCE(SUM(ib.quantity_remaining - ib.quantity_blocked), 0)::int FROM inventory_batches ib JOIN medicines m ON m.id = ib.medicine_id
          WHERE m.pharmacy_id = $1 AND m.is_active AND ib.quantity_remaining > ib.quantity_blocked
            AND ib.expiry_date >= (now() AT TIME ZONE 'UTC')::date
            AND ib.expiry_date <= (now() AT TIME ZONE 'UTC')::date + 7) AS "units7Days",
         (SELECT COALESCE(SUM(total), 0)::float8 FROM sales_orders
          WHERE pharmacy_id = $1 AND created_at >= date_trunc('day', now()) - INTERVAL '6 days'
            AND status NOT IN ('cancelled', 'declined')) AS gross,
         (SELECT COALESCE(SUM(p.amount), 0)::float8 FROM payments p
          JOIN sales_orders o ON o.id = p.order_id
          WHERE o.pharmacy_id = $1 AND p.status = 'paid'
            AND p.created_at >= date_trunc('day', now()) - INTERVAL '6 days') AS collected`,
      [ownerSession.user.pharmacyId],
    ),
  ])
  assert.equal(dashboard.response.status, 200, dashboard.body?.error)
  assert.equal(alerts.response.status, 200, alerts.body?.error)
  assert.equal(dashboard.body.kpis.activeMedicines, rawTotals.rows[0].activeMedicines)
  assert.equal(dashboard.body.kpis.sellableUnits, rawTotals.rows[0].sellableUnits)
  assert.equal(dashboard.body.kpis.lowStock, rawTotals.rows[0].lowStock)
  assert.equal(dashboard.body.kpis.outOfStock, rawTotals.rows[0].outOfStock)
  assert.equal(dashboard.body.kpis.pendingOrders, rawTotals.rows[0].pending)
  assert.equal(dashboard.body.kpis.todayOnlineOrders, rawTotals.rows[0].todayOnlineOrders)
  assert.equal(dashboard.body.kpis.pendingOnlineOrders, rawTotals.rows[0].pendingOnlineOrders)
  assert.equal(dashboard.body.kpis.todayGrossSales, rawTotals.rows[0].todayGrossSales)
  assert.equal(dashboard.body.pharmacyApprovalStatus, rawTotals.rows[0].pharmacyApprovalStatus)
  assert.equal(dashboard.body.kpis.batches7Days, rawTotals.rows[0].batches7Days)
  assert.equal(dashboard.body.kpis.units7Days, rawTotals.rows[0].units7Days)
  assert.ok(Math.abs(dashboard.body.sales.reduce((sum, point) => sum + point.grossSales, 0) - rawTotals.rows[0].gross) < 0.005)
  assert.ok(Math.abs(dashboard.body.sales.reduce((sum, point) => sum + point.collectedPayments, 0) - rawTotals.rows[0].collected) < 0.005)
  assert.equal(alerts.body.lowStock.some((item) => item.medicineId === medicine.id), true)
  assert.equal(alerts.body.expiringBatches.some((batch) => batch.medicineId === medicine.id), true)

  for (const range of ['today', 'month']) {
    const rangedDashboard = await apiRequest(`/api/owner/dashboard?range=${range}`, { token: ownerSession.token })
    assert.equal(rangedDashboard.response.status, 200, rangedDashboard.body?.error)
    assert.equal(rangedDashboard.body.range, range)
    assert.ok(rangedDashboard.body.sales.length > 0)
  }

  const secondOwner = await apiRequest('/api/auth/signup', {
    method: 'POST',
    body: {
      role: 'pharmacy_owner',
      termsAccepted: true,
      termsVersion: testTermsVersion,
      email: `isolated-owner-${process.pid}@example.test`,
      password: 'order-test-password-2026',
      fullName: 'Isolated Dashboard Owner',
      phone: '9876543212',
      pharmacyName: 'Isolated Dashboard Pharmacy',
    },
  })
  assert.equal(secondOwner.response.status, 201, secondOwner.body?.error)
  await grantTestSubscription(secondOwner.body.user.pharmacyId)
  const [isolatedDashboard, isolatedAlerts] = await Promise.all([
    apiRequest('/api/owner/dashboard', { token: secondOwner.body.token }),
    apiRequest('/api/owner/alerts', { token: secondOwner.body.token }),
  ])
  assert.equal(isolatedDashboard.response.status, 200, isolatedDashboard.body?.error)
  assert.equal(isolatedAlerts.response.status, 200, isolatedAlerts.body?.error)
  assert.equal(isolatedDashboard.body.kpis.activeMedicines, 0)
  assert.equal(isolatedDashboard.body.kpis.sellableUnits, 0)
  assert.equal(isolatedDashboard.body.kpis.pendingOrders, 0)
  assert.equal(isolatedDashboard.body.kpis.todayOnlineOrders, 0)
  assert.equal(isolatedDashboard.body.kpis.pendingOnlineOrders, 0)
  assert.equal(isolatedDashboard.body.kpis.todayGrossSales, 0)
  assert.equal(isolatedDashboard.body.pharmacyApprovalStatus, 'pending')
  assert.deepEqual(isolatedAlerts.body.lowStock, [])
  assert.deepEqual(isolatedAlerts.body.outOfStock, [])
  assert.deepEqual(isolatedAlerts.body.expiringBatches, [])
  assert.equal(isolatedDashboard.body.recentStockMovements.length, 0)
  assert.equal(isolatedDashboard.body.recentOrderEvents.length, 0)

  const invalidRange = await apiRequest('/api/owner/dashboard?range=year', { token: ownerSession.token })
  assert.equal(invalidRange.response.status, 400)
})

test('owner expiry risk uses UTC cutoffs and inventory counts are authorized and atomic', async () => {
  const timezoneCheck = await testPool.connect()
  let utcDateInKiritimati
  let utcDateInAdak
  try {
    await timezoneCheck.query('BEGIN')
    await timezoneCheck.query("SET LOCAL TIME ZONE 'Pacific/Kiritimati'")
    utcDateInKiritimati = (await timezoneCheck.query(
      `SELECT (now() AT TIME ZONE 'UTC')::date::text AS utc_date`,
    )).rows[0].utc_date
    await timezoneCheck.query("SET LOCAL TIME ZONE 'America/Adak'")
    utcDateInAdak = (await timezoneCheck.query(
      `SELECT (now() AT TIME ZONE 'UTC')::date::text AS utc_date`,
    )).rows[0].utc_date
    await timezoneCheck.query('ROLLBACK')
  } finally {
    timezoneCheck.release()
  }
  assert.equal(utcDateInKiritimati, utcDateInAdak)

  const medicine = await createMedicine({ name: 'Audited Expiry Batch', stock: 10 })
  await testPool.query('UPDATE medicines SET reorder_level = 9 WHERE id = $1', [medicine.id])
  const batchResult = await testPool.query(
    `UPDATE inventory_batches
     SET expiry_date = (now() AT TIME ZONE 'UTC')::date + 7, purchase_price = 2.50
     WHERE medicine_id = $1
     RETURNING id::int AS id`,
    [medicine.id],
  )
  const batchId = batchResult.rows[0].id

  const unauthorized = await apiRequest('/api/owner/expiry')
  assert.equal(unauthorized.response.status, 401)

  const expiry = await apiRequest('/api/owner/expiry', { token: ownerSession.token })
  assert.equal(expiry.response.status, 200, expiry.body?.error)
  const expiringBatch = expiry.body.batches.find((batch) => batch.batchId === batchId)
  assert.ok(expiringBatch)
  assert.equal(expiringBatch.daysUntilExpiry, 7)
  assert.equal(expiringBatch.sellableQuantity, 10)
  assert.equal(expiringBatch.purchaseCostAtRisk, 25)
  assert.ok(expiry.body.summary.batches7Days >= 1)

  const negativeCount = await apiRequest('/api/owner/inventory-audits', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      reason: 'Reject negative physical quantity',
      items: [{ medicineId: medicine.id, batchId, countedQuantity: -1, countedSellableQuantity: 0 }],
    },
  })
  assert.equal(negativeCount.response.status, 400)
  const unauthorizedAdjustment = await apiRequest('/api/owner/inventory-audits', {
    token: customerSession.token,
    method: 'POST',
    body: {
      mode: 'adjustment',
      reason: 'Unauthorized inventory change',
      items: [{ medicineId: medicine.id, batchId, quantity: 1, direction: 'increase', stockCondition: 'sellable' }],
    },
  })
  assert.equal(unauthorizedAdjustment.response.status, 403)

  const counted = await apiRequest('/api/owner/inventory-audits', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      reason: 'Physical count found two additional units',
      authorizerUserId: 999999,
      items: [{ medicineId: medicine.id, batchId, countedQuantity: 12, countedSellableQuantity: 9 }],
    },
  })
  assert.equal(counted.response.status, 201, counted.body?.error)
  assert.equal(counted.body.authorizer, ownerSession.user.fullName)
  assert.equal(counted.body.adjustments[0].quantityChange, 2)
  assert.equal(counted.body.adjustments[0].sellableQuantityChange, -1)

  const databaseState = await testPool.query(
    `SELECT m.stock, b.quantity_remaining, b.quantity_blocked,
       a.system_quantity, a.counted_quantity, a.system_sellable_quantity,
       a.counted_sellable_quantity, a.authorizer_user_id::int AS authorizer_user_id, a.authorizer_name
     FROM medicines m
     JOIN inventory_batches b ON b.medicine_id = m.id
     JOIN inventory_audits a ON a.inventory_batch_id = b.id
     WHERE b.id = $1`,
    [batchId],
  )
  assert.equal(databaseState.rows[0].stock, 12)
  assert.equal(databaseState.rows[0].quantity_remaining, 12)
  assert.equal(databaseState.rows[0].quantity_blocked, 3)
  assert.equal(databaseState.rows[0].system_quantity, 10)
  assert.equal(databaseState.rows[0].counted_quantity, 12)
  assert.equal(databaseState.rows[0].system_sellable_quantity, 10)
  assert.equal(databaseState.rows[0].counted_sellable_quantity, 9)
  assert.equal(databaseState.rows[0].authorizer_user_id, ownerSession.user.id)
  assert.equal(databaseState.rows[0].authorizer_name, ownerSession.user.fullName)

  const lowStock = await apiRequest('/api/owner/low-stock', { token: ownerSession.token })
  assert.equal(lowStock.response.status, 200, lowStock.body?.error)
  assert.equal(lowStock.body.lowStock.some((item) => item.medicineId === medicine.id && item.sellableStock === 9), true)

  const updatedExpiry = await apiRequest('/api/owner/expiry', { token: ownerSession.token })
  const updatedBatch = updatedExpiry.body.batches.find((batch) => batch.batchId === batchId)
  assert.equal(updatedBatch.sellableQuantity, 9)
  assert.equal(updatedBatch.purchaseCostAtRisk, 22.5)

  const negativeAdjustment = await apiRequest('/api/owner/inventory-audits', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      mode: 'adjustment',
      reason: 'Reject negative adjustment amount',
      items: [{ medicineId: medicine.id, batchId, quantity: -1, direction: 'decrease', stockCondition: 'sellable' }],
    },
  })
  assert.equal(negativeAdjustment.response.status, 400)

  const zeroAdjustment = await apiRequest('/api/owner/inventory-audits', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      mode: 'adjustment',
      reason: 'Reject zero adjustment amount',
      items: [{ medicineId: medicine.id, batchId, quantity: 0, direction: 'increase', stockCondition: 'sellable' }],
    },
  })
  assert.equal(zeroAdjustment.response.status, 400)

  const overRemoval = await apiRequest('/api/owner/inventory-audits', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      mode: 'adjustment',
      reason: 'Reject removal beyond damaged stock',
      items: [{ medicineId: medicine.id, batchId, quantity: 4, direction: 'decrease', stockCondition: 'non_sellable' }],
    },
  })
  assert.equal(overRemoval.response.status, 400)

  const otherMedicine = await createMedicine({ name: 'Foreign Audit Batch', stock: 1, token: otherOwnerSession.token })
  const foreignBatches = await apiRequest(`/api/owner/medicines/${otherMedicine.id}/batches`, {
    token: otherOwnerSession.token,
  })
  assert.equal(foreignBatches.response.status, 200, foreignBatches.body?.error)
  const foreignBatchAdjustment = await apiRequest('/api/owner/inventory-audits', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      mode: 'adjustment',
      reason: 'Reject another pharmacy batch',
      items: [{
        medicineId: otherMedicine.id,
        batchId: foreignBatches.body[0].id,
        quantity: 1,
        direction: 'increase',
        stockCondition: 'sellable',
      }],
    },
  })
  assert.equal(foreignBatchAdjustment.response.status, 404)

  const damagedStockAdded = await apiRequest('/api/owner/inventory-audits', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      mode: 'adjustment',
      reason: 'Damaged stock from inspection',
      items: [{ medicineId: medicine.id, batchId, quantity: 2, direction: 'increase', stockCondition: 'non_sellable' }],
    },
  })
  assert.equal(damagedStockAdded.response.status, 201, damagedStockAdded.body?.error)
  assert.equal(damagedStockAdded.body.adjustments[0].quantityChange, 2)
  assert.equal(damagedStockAdded.body.adjustments[0].sellableQuantityChange, 0)
  const sellableStockRemoved = await apiRequest('/api/owner/inventory-audits', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      mode: 'adjustment',
      reason: 'Remove sellable stock after correction',
      items: [{ medicineId: medicine.id, batchId, quantity: 1, direction: 'decrease', stockCondition: 'sellable' }],
    },
  })
  assert.equal(sellableStockRemoved.response.status, 201, sellableStockRemoved.body?.error)
  assert.equal(sellableStockRemoved.body.adjustments[0].quantityChange, -1)
  assert.equal(sellableStockRemoved.body.adjustments[0].sellableQuantityChange, -1)
  const adjustmentAudit = await testPool.query(
    `SELECT m.stock, b.quantity_remaining, b.quantity_blocked,
       a.quantity_change, a.sellable_quantity_change, a.authorizer_user_id::int AS authorizer_user_id,
       sm.actor_user_id::int AS movement_actor_id
     FROM medicines m
     JOIN inventory_batches b ON b.medicine_id = m.id
     JOIN inventory_audits a ON a.inventory_batch_id = b.id
     JOIN stock_movements sm ON sm.inventory_batch_id = b.id AND sm.movement_type = 'adjustment'
     WHERE b.id = $1
     ORDER BY a.created_at DESC, a.id DESC
     LIMIT 1`,
    [batchId],
  )
  assert.equal(adjustmentAudit.rows[0].stock, 13)
  assert.equal(adjustmentAudit.rows[0].quantity_remaining, 13)
  assert.equal(adjustmentAudit.rows[0].quantity_blocked, 5)
  assert.equal(adjustmentAudit.rows[0].quantity_change, -1)
  assert.equal(adjustmentAudit.rows[0].sellable_quantity_change, -1)
  assert.equal(adjustmentAudit.rows[0].authorizer_user_id, ownerSession.user.id)
  assert.equal(adjustmentAudit.rows[0].movement_actor_id, ownerSession.user.id)

  await testPool.query(
    `UPDATE inventory_batches SET expiry_date = (now() AT TIME ZONE 'UTC')::date - 1 WHERE id = $1`,
    [batchId],
  )
  const expiredCount = await apiRequest('/api/owner/inventory-audits', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      reason: 'Attempt to mark expired units sellable',
      items: [{ medicineId: medicine.id, batchId, countedQuantity: 12, countedSellableQuantity: 1 }],
    },
  })
  assert.equal(expiredCount.response.status, 400)
  assert.match(expiredCount.body.error, /Expired inventory cannot be marked sellable/)
  const unchanged = await testPool.query(
    `SELECT quantity_remaining, quantity_blocked, (SELECT COUNT(*)::int FROM inventory_audits WHERE inventory_batch_id = $1) AS audit_count
     FROM inventory_batches WHERE id = $1`,
    [batchId],
  )
  assert.equal(unchanged.rows[0].quantity_remaining, 13)
  assert.equal(unchanged.rows[0].quantity_blocked, 5)
  assert.equal(unchanged.rows[0].audit_count, 3)
  const expiredSellableAdjustment = await apiRequest('/api/owner/inventory-audits', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      mode: 'adjustment',
      reason: 'Reject expired sellable stock',
      items: [{ medicineId: medicine.id, batchId, quantity: 1, direction: 'increase', stockCondition: 'sellable' }],
    },
  })
  assert.equal(expiredSellableAdjustment.response.status, 400)
  const stillUnchanged = await testPool.query(
    `SELECT quantity_remaining, quantity_blocked,
       (SELECT COUNT(*)::int FROM inventory_audits WHERE inventory_batch_id = b.id) AS audit_count
     FROM inventory_batches b WHERE b.id = $1`,
    [batchId],
  )
  assert.equal(stillUnchanged.rows[0].quantity_remaining, 13)
  assert.equal(stillUnchanged.rows[0].quantity_blocked, 5)
  assert.equal(stillUnchanged.rows[0].audit_count, 3)
})

test('only delivered buyers can create one order-linked review per medicine', async () => {
  await testPool.query(
    "UPDATE pharmacies SET approval_status = 'approved' WHERE id = $1",
    [ownerSession.user.pharmacyId],
  )
  const medicine = await createMedicine({ name: 'Verified Review Strip', stock: 3 })
  const unratedCatalog = await apiRequest(`/api/catalog/medicines?q=${encodeURIComponent(medicine.name)}`)
  const unratedMedicine = unratedCatalog.body.find((entry) => entry.id === medicine.id)
  assert.equal(unratedMedicine.rating, 0)
  assert.equal(unratedMedicine.reviewCount, 0)
  const placed = await apiRequest('/api/orders', {
    token: customerSession.token,
    method: 'POST',
    body: orderBody(medicine),
    idempotencyKey: randomUUID(),
  })
  assert.equal(placed.response.status, 201, placed.body?.error)
  const orderId = placed.body.id
  const reviewPath = `/api/customer/medicines/${medicine.id}/reviews`

  const invalidStars = await apiRequest(reviewPath, {
    token: customerSession.token,
    method: 'POST',
    body: { rating: 6, comment: '' },
  })
  assert.equal(invalidStars.response.status, 400)
  const longComment = await apiRequest(reviewPath, {
    token: customerSession.token,
    method: 'POST',
    body: { rating: 4, comment: '💊'.repeat(501) },
  })
  assert.equal(longComment.response.status, 400)
  const invalidComment = await apiRequest(reviewPath, {
    token: customerSession.token,
    method: 'POST',
    body: { rating: 4, comment: { text: 'not a string' } },
  })
  assert.equal(invalidComment.response.status, 400)
  const beforeDelivery = await apiRequest(reviewPath, {
    token: customerSession.token,
    method: 'POST',
    body: { rating: 4, comment: 'Delivered-buyer review' },
  })
  assert.equal(beforeDelivery.response.status, 403)
  const eligibilityBeforeDelivery = await apiRequest(`/api/customer/medicines/${medicine.id}/review-eligibility`, {
    token: customerSession.token,
  })
  assert.equal(eligibilityBeforeDelivery.response.status, 200)
  assert.equal(eligibilityBeforeDelivery.body.eligible, false)
  const historyBeforeDelivery = await apiRequest(`/api/customer/orders/${orderId}`, {
    token: customerSession.token,
  })
  assert.equal(historyBeforeDelivery.body.items[0].reviewEligible, false)

  for (const [status, expectedStatus] of [
    ['accepted', 'pending'],
    ['preparing', 'accepted'],
    ['ready', 'preparing'],
    ['out_for_delivery', 'ready'],
  ]) {
    const transition = await apiRequest(`/api/owner/orders/${orderId}/transition`, {
      token: ownerSession.token,
      method: 'POST',
      body: { status, expectedStatus },
    })
    assert.equal(transition.response.status, 200, transition.body?.error)
  }
  const deliveryCode = await apiRequest(`/api/me/orders/${orderId}/delivery-code`, { token: customerSession.token })
  assert.equal(deliveryCode.response.status, 200)
  const delivered = await apiRequest(`/api/owner/orders/${orderId}/verify-delivery`, {
    token: ownerSession.token,
    method: 'POST',
    body: { code: deliveryCode.body.code },
  })
  assert.equal(delivered.response.status, 200, delivered.body?.error)
  const historyAfterDelivery = await apiRequest(`/api/customer/orders/${orderId}`, {
    token: customerSession.token,
  })
  assert.equal(historyAfterDelivery.body.items[0].reviewEligible, true)

  const nonBuyer = await apiRequest(reviewPath, {
    token: secondCustomerSession.token,
    method: 'POST',
    body: { rating: 5, comment: 'Not purchased' },
  })
  assert.equal(nonBuyer.response.status, 403)
  const eligibility = await apiRequest(`/api/customer/medicines/${medicine.id}/review-eligibility`, {
    token: customerSession.token,
  })
  assert.equal(eligibility.response.status, 200)
  assert.equal(eligibility.body.eligible, true)
  assert.equal(eligibility.body.review, null)

  const comment = '💊'.repeat(500)
  const review = await apiRequest(reviewPath, {
    token: customerSession.token,
    method: 'POST',
    body: { rating: 4, comment },
  })
  assert.equal(review.response.status, 201, review.body?.error)
  assert.equal(review.body.orderId, orderId)
  assert.equal(review.body.comment, comment)
  const reviewImmediatelyVisible = await apiRequest(`/api/catalog/medicines/${medicine.id}/reviews`)
  assert.equal(reviewImmediatelyVisible.body.reviews[0].comment, comment)
  const duplicate = await apiRequest(reviewPath, {
    token: customerSession.token,
    method: 'POST',
    body: { rating: 3, comment: 'Updated review' },
  })
  assert.equal(duplicate.response.status, 201, duplicate.body?.error)

  const secondOrder = await apiRequest('/api/orders', {
    token: secondCustomerSession.token,
    method: 'POST',
    body: orderBody(medicine),
    idempotencyKey: randomUUID(),
  })
  assert.equal(secondOrder.response.status, 201, secondOrder.body?.error)
  await deliverOrder(secondOrder.body.id, { buyerToken: secondCustomerSession.token })
  const secondCustomerReview = await apiRequest(reviewPath, {
    token: secondCustomerSession.token,
    method: 'POST',
    body: { rating: 5, comment: 'Second verified customer' },
  })
  assert.equal(secondCustomerReview.response.status, 201, secondCustomerReview.body?.error)

  const reviewRows = await testPool.query(
    `SELECT medicine_id::int AS "medicineId", customer_id::int AS "customerId",
       order_id::int AS "orderId", rating, comment
     FROM product_reviews WHERE medicine_id = $1 AND order_id = $2`,
    [medicine.id, orderId],
  )
  assert.equal(reviewRows.rowCount, 1)
  assert.equal(reviewRows.rows[0].rating, 3)
  assert.equal(reviewRows.rows[0].comment, 'Updated review')

  const legacyCustomerSession = await createUniqueCustomerSession('legacy-rater')
  const nonBuyerCustomer = await testPool.query(
    'SELECT id FROM customers WHERE user_account_id = $1',
    [legacyCustomerSession.user.id],
  )
  await testPool.query(
    `INSERT INTO product_reviews (medicine_id, customer_id, rating, comment)
     VALUES ($1, $2, 5, 'Legacy unverified review')`,
    [medicine.id, nonBuyerCustomer.rows[0].id],
  )
  const publicReviews = await apiRequest(`/api/catalog/medicines/${medicine.id}/reviews`)
  assert.equal(publicReviews.response.status, 200)
  assert.equal(publicReviews.body.rating, 4)
  assert.equal(publicReviews.body.reviewCount, 2)
  assert.deepEqual(publicReviews.body.ratingDistribution, { '3': 1, '5': 1 })
  assert.equal(publicReviews.body.reviews.length, 2)
  assert.ok(publicReviews.body.reviews.every((item) => item.verifiedPurchase))
  assert.ok(publicReviews.body.reviews.some((item) => item.comment === 'Updated review'))
  assert.ok(publicReviews.body.reviews.some((item) => item.comment === 'Second verified customer'))
  const catalog = await apiRequest(`/api/catalog/medicines?q=${encodeURIComponent(medicine.name)}`)
  const catalogMedicine = catalog.body.find((entry) => entry.id === medicine.id)
  assert.equal(catalogMedicine.rating, 4)
  assert.equal(catalogMedicine.reviewCount, 2)
  const medicineDetails = await apiRequest(`/api/medicines/${medicine.id}`)
  assert.equal(medicineDetails.response.status, 200, medicineDetails.body?.error)
  assert.equal(medicineDetails.body.medicine.rating, 4)
  assert.equal(medicineDetails.body.medicine.reviewCount, 2)
  const updatedEligibility = await apiRequest(`/api/customer/medicines/${medicine.id}/review-eligibility`, {
    token: customerSession.token,
  })
  assert.equal(updatedEligibility.body.review.orderId, orderId)
  assert.equal(updatedEligibility.body.review.rating, 3)

  await testPool.query(
    'UPDATE sales_order_items SET medicine_id = NULL WHERE order_id = $1',
    [orderId],
  )
  const historyWithoutMedicine = await apiRequest(`/api/customer/orders/${orderId}`, {
    token: customerSession.token,
  })
  assert.equal(historyWithoutMedicine.response.status, 200)
  assert.equal(historyWithoutMedicine.body.items[0].medicineId, null)
  assert.equal(historyWithoutMedicine.body.items[0].reviewEligible, false)
})

test('family profiles require authorization, remain account-private, and record revocation and removal', async () => {
  const missingAuthorization = await apiRequest('/api/me/family', {
    token: customerSession.token,
    method: 'POST',
    body: { displayName: 'Adult Family Member', relationship: 'parent', memberType: 'adult' },
  })
  assert.equal(missingAuthorization.response.status, 400)
  const rejectedSensitiveData = await apiRequest('/api/me/family', {
    token: customerSession.token,
    method: 'POST',
    body: {
      displayName: 'Adult Family Member',
      relationship: 'parent',
      memberType: 'adult',
      authorizationConfirmed: true,
      prescriptionDetails: 'must not be accepted',
    },
  })
  assert.equal(rejectedSensitiveData.response.status, 400)

  const adult = await apiRequest('/api/me/family', {
    token: customerSession.token,
    method: 'POST',
    body: {
      displayName: 'Adult Family Member',
      relationship: 'parent',
      memberType: 'adult',
      authorizationConfirmed: true,
    },
  })
  assert.equal(adult.response.status, 201, adult.body?.error)
  assert.equal(adult.body.displayName, 'Adult Family Member')
  assert.equal(adult.body.authorizationType, 'adult_consent')
  assert.equal(adult.body.authorizationVersion, 'v1')
  assert.ok(adult.body.authorizationConfirmedAt)
  assert.equal(adult.body.status, 'active')

  const minor = await apiRequest('/api/me/family', {
    token: customerSession.token,
    method: 'POST',
    body: {
      displayName: 'Minor Family Member',
      relationship: 'child',
      memberType: 'minor',
      authorizationConfirmed: true,
    },
  })
  assert.equal(minor.response.status, 201, minor.body?.error)
  assert.equal(minor.body.authorizationType, 'guardian_authorization')

  const list = await apiRequest('/api/me/family', { token: customerSession.token })
  assert.deepEqual(list.body.familyProfiles.map(({ id }) => id), [adult.body.id, minor.body.id])
  const privateList = await apiRequest('/api/me/family', { token: secondCustomerSession.token })
  assert.deepEqual(privateList.body.familyProfiles, [])

  const unauthorizedEdit = await apiRequest(`/api/me/family/${adult.body.id}`, {
    token: secondCustomerSession.token,
    method: 'PATCH',
    body: { displayName: 'Changed by another account' },
  })
  assert.equal(unauthorizedEdit.response.status, 404)

  const edited = await apiRequest(`/api/me/family/${adult.body.id}`, {
    token: customerSession.token,
    method: 'PATCH',
    body: { displayName: 'Updated Family Member', relationship: 'parent' },
  })
  assert.equal(edited.response.status, 200, edited.body?.error)
  assert.equal(edited.body.displayName, 'Updated Family Member')

  const revoked = await apiRequest(`/api/me/family/${adult.body.id}/revoke`, {
    token: customerSession.token,
    method: 'POST',
  })
  assert.equal(revoked.response.status, 200, revoked.body?.error)
  assert.equal(revoked.body.status, 'revoked')
  const editAfterRevocation = await apiRequest(`/api/me/family/${adult.body.id}`, {
    token: customerSession.token,
    method: 'PATCH',
    body: { displayName: 'Should not save' },
  })
  assert.equal(editAfterRevocation.response.status, 409)

  const removed = await apiRequest(`/api/me/family/${minor.body.id}`, {
    token: customerSession.token,
    method: 'DELETE',
  })
  assert.equal(removed.response.status, 200, removed.body?.error)
  assert.equal(removed.body.status, 'removed')
  assert.equal(removed.body.displayName, 'Removed profile')

  const history = await testPool.query(
    `SELECT action FROM family_profile_audit_events
     WHERE family_profile_id = $1 AND actor_user_id = $2 ORDER BY id`,
    [adult.body.id, customerSession.user.id],
  )
  assert.deepEqual(history.rows.map(({ action }) => action), ['created', 'updated', 'authorization_revoked'])
  const removedHistory = await testPool.query(
    `SELECT action FROM family_profile_audit_events
     WHERE family_profile_id = $1 AND actor_user_id = $2 ORDER BY id`,
    [minor.body.id, customerSession.user.id],
  )
  assert.deepEqual(removedHistory.rows.map(({ action }) => action), ['created', 'removed'])
})

test('customer profile fields reject invalid names and phone numbers', async () => {
  const shortName = await apiRequest('/api/me/profile', {
    token: customerSession.token,
    method: 'PATCH',
    body: { fullName: 'A', phone: '9876543210' },
  })
  assert.equal(shortName.response.status, 400)

  const invalidPhone = await apiRequest('/api/me/profile', {
    token: customerSession.token,
    method: 'PATCH',
    body: { fullName: 'Valid Customer Name', phone: '12345' },
  })
  assert.equal(invalidPhone.response.status, 400)

  const invalidPostalCode = await apiRequest('/api/customer/profile', {
    token: customerSession.token,
    method: 'PUT',
    body: {
      fullName: 'Valid Customer Name',
      phone: '9876543210',
      postalCode: '6000010',
    },
  })
  assert.equal(invalidPostalCode.response.status, 400)
  assert.match(invalidPostalCode.body.error, /6-digit.*PIN/i)
})

test('customer settings persist per account and notification preferences are honored', async () => {
  const defaults = await apiRequest('/api/me/settings', { token: customerSession.token })
  assert.equal(defaults.response.status, 200, defaults.body?.error)
  assert.equal(defaults.body.settings.language, 'en')
  assert.equal(defaults.body.settings.theme, 'system')
  assert.equal(defaults.body.settings.textScale, 1)
  assert.equal(defaults.body.settings.refillRemindersEnabled, true)
  assert.equal(defaults.body.settings.stockAlertsEnabled, true)

  const saved = await apiRequest('/api/me/settings', {
    token: customerSession.token,
    method: 'PATCH',
    body: {
      theme: 'dark',
      textScale: 1.15,
      orderNotificationsEnabled: false,
      refillRemindersEnabled: false,
      stockAlertsEnabled: true,
    },
  })
  assert.equal(saved.response.status, 200, `${saved.body?.error ?? ''}\n${apiOutput}`)
  assert.equal(saved.body.settings.theme, 'dark')
  assert.equal(saved.body.settings.textScale, 1.15)
  assert.equal(saved.body.settings.orderNotificationsEnabled, false)
  assert.equal(saved.body.settings.refillRemindersEnabled, false)
  assert.equal(saved.body.settings.stockAlertsEnabled, true)

  const invalidTheme = await apiRequest('/api/me/settings', {
    token: customerSession.token,
    method: 'PATCH',
    body: { theme: 'sepia' },
  })
  assert.equal(invalidTheme.response.status, 400)

  const invalidScale = await apiRequest('/api/me/settings', {
    token: customerSession.token,
    method: 'PATCH',
    body: { textScale: 1.25 },
  })
  assert.equal(invalidScale.response.status, 400)

  const independentOptOut = await apiRequest('/api/me/settings', {
    token: customerSession.token,
    method: 'PATCH',
    body: { stockAlertsEnabled: false },
  })
  assert.equal(independentOptOut.response.status, 200, independentOptOut.body?.error)
  assert.equal(independentOptOut.body.settings.refillRemindersEnabled, false)
  assert.equal(independentOptOut.body.settings.stockAlertsEnabled, false)

  const independentOptIn = await apiRequest('/api/me/settings', {
    token: customerSession.token,
    method: 'PATCH',
    body: { refillRemindersEnabled: true },
  })
  assert.equal(independentOptIn.response.status, 200, independentOptIn.body?.error)
  assert.equal(independentOptIn.body.settings.refillRemindersEnabled, true)
  assert.equal(independentOptIn.body.settings.stockAlertsEnabled, false)

  const unsupportedLanguage = await apiRequest('/api/me/settings', {
    token: customerSession.token,
    method: 'PATCH',
    body: { language: 'ta' },
  })
  assert.equal(unsupportedLanguage.response.status, 400)

  const otherDefaults = await apiRequest('/api/me/settings', { token: secondCustomerSession.token })
  assert.equal(otherDefaults.body.settings.language, 'en')
  assert.equal(otherDefaults.body.settings.orderNotificationsEnabled, true)
  assert.equal(otherDefaults.body.settings.refillRemindersEnabled, true)
  assert.equal(otherDefaults.body.settings.stockAlertsEnabled, true)
  const medicine = await createMedicine({ name: 'Customer Notifications Disabled', stock: 1 })
  const order = await apiRequest('/api/orders', {
    token: customerSession.token,
    method: 'POST',
    body: orderBody(medicine),
    idempotencyKey: randomUUID(),
  })
  assert.equal(order.response.status, 201, `${order.body?.error ?? ''}\n${apiOutput}`)
  const notifications = await apiRequest('/api/me/notifications', { token: customerSession.token })
  assert.equal(notifications.body.notifications.some((item) => item.referenceId === order.body.id), false)
})

test('medicine alert processing sends opted-in reminders and stock alerts only once', async () => {
  await testPool.query(
    `UPDATE pharmacies SET approval_status = 'approved' WHERE id = $1`,
    [ownerSession.user.pharmacyId],
  )
  const medicine = await createMedicine({ name: 'Alert Scheduler Demo', stock: 4 })
  await testPool.query(
    `INSERT INTO customer_settings
       (user_account_id, refill_reminders_enabled, stock_alerts_enabled)
     VALUES ($1, true, true)
     ON CONFLICT (user_account_id) DO UPDATE SET
       refill_reminders_enabled = true, stock_alerts_enabled = true`,
    [customerSession.user.id],
  )
  await testPool.query(
    `INSERT INTO medicine_reminders
       (customer_account_id, medicine_id, pharmacy_id, next_reminder_date, interval_days)
     VALUES ($1, $2, $3, CURRENT_DATE, 7)`,
    [customerSession.user.id, medicine.id, medicine.pharmacyId],
  )
  await testPool.query(
    `INSERT INTO stock_alert_subscriptions
       (customer_account_id, medicine_id, pharmacy_id, active)
     VALUES ($1, $2, $3, true)`,
    [customerSession.user.id, medicine.id, medicine.pharmacyId],
  )

  await processMedicineAlerts(testPool, 'm.stock')
  await processMedicineAlerts(testPool, 'm.stock')

  const generated = await testPool.query(
    `SELECT alert_type, count(*)::int AS count
     FROM medicine_alert_events
     WHERE customer_account_id = $1 AND medicine_id = $2
     GROUP BY alert_type ORDER BY alert_type`,
    [customerSession.user.id, medicine.id],
  )
  assert.deepEqual(generated.rows, [
    { alert_type: 'refill_reminder', count: 1 },
    { alert_type: 'stock_available', count: 1 },
  ])
  const notifications = await testPool.query(
    `SELECT type, count(*)::int AS count
     FROM notifications
     WHERE recipient_user_id = $1 AND reference_id = $2
     GROUP BY type ORDER BY type`,
    [customerSession.user.id, medicine.id],
  )
  assert.deepEqual(notifications.rows, [
    { type: 'refill_reminder', count: 1 },
    { type: 'stock_available', count: 1 },
  ])
})

test('pharmacy-owned suppliers and purchase receipts isolate access and reconcile partial stock', async () => {
  const secondOwner = await apiRequest('/api/auth/signup', {
    method: 'POST',
    body: {
      role: 'pharmacy_owner',
      termsAccepted: true,
      termsVersion: testTermsVersion,
      email: `supplier-isolation-owner-${process.pid}@example.test`,
      password: 'order-test-password-2026',
      fullName: 'Supplier Isolation Owner',
      phone: '9876500001',
      pharmacyName: 'Supplier Isolation Pharmacy',
    },
  })
  assert.equal(secondOwner.response.status, 201, secondOwner.body?.error)
  await grantTestSubscription(secondOwner.body.user.pharmacyId)

  const missingSupplierContact = await apiRequest('/api/owner/suppliers', {
    token: ownerSession.token,
    method: 'POST',
    body: { name: 'Contactless Supplier' },
  })
  assert.equal(missingSupplierContact.response.status, 400)
  assert.match(missingSupplierContact.body.error, /at least one supplier contact method/i)
  const unauthorizedSupplier = await apiRequest('/api/owner/suppliers', {
    token: customerSession.token,
    method: 'POST',
    body: { name: 'Unauthorized Supplier', phone: '9876543210' },
  })
  assert.equal(unauthorizedSupplier.response.status, 403)

  const supplier = await apiRequest('/api/owner/suppliers', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      name: 'Local Test Supplier',
      contactName: 'Test Contact',
      phone: '9876543210',
      email: 'supplier@example.test',
      gstin: '29ABCDE1234F1Z5',
    },
  })
  assert.equal(supplier.response.status, 201, supplier.body?.error)
  const otherOwnerSuppliers = await apiRequest('/api/owner/suppliers', { token: secondOwner.body.token })
  assert.equal(otherOwnerSuppliers.response.status, 200, otherOwnerSuppliers.body?.error)
  assert.deepEqual(otherOwnerSuppliers.body, [])
  const ownerSuppliers = await apiRequest('/api/owner/suppliers', { token: ownerSession.token })
  assert.equal(ownerSuppliers.response.status, 200, ownerSuppliers.body?.error)
  assert.equal(
    ownerSuppliers.body.filter((item) => item.id === supplier.body.id && item.name === 'Local Test Supplier').length,
    1,
  )

  const medicine = await createMedicine({ name: 'Purchase Receipt Strip', stock: 1 })
  const invalidLineTotal = await apiRequest('/api/owner/purchase-orders', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      supplierId: supplier.body.id,
      lines: [{ medicineId: medicine.id, orderedQuantity: 1000000, quotedUnitCost: 1000000000 }],
    },
  })
  assert.equal(invalidLineTotal.response.status, 400)
  const secondMedicine = await createMedicine({ name: 'Purchase Receipt Second Line', stock: 1 })
  const invalidOrderTotal = await apiRequest('/api/owner/purchase-orders', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      supplierId: supplier.body.id,
      lines: [
        { medicineId: medicine.id, orderedQuantity: 1, quotedUnitCost: 6000000000 },
        { medicineId: secondMedicine.id, orderedQuantity: 1, quotedUnitCost: 6000000000 },
      ],
    },
  })
  assert.equal(invalidOrderTotal.response.status, 400)
  const draft = await apiRequest('/api/owner/purchase-orders', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      supplierId: supplier.body.id,
      lines: [{ medicineId: medicine.id, orderedQuantity: 4, quotedUnitCost: 2.5 }],
    },
  })
  assert.equal(draft.response.status, 201, draft.body?.error)
  assert.equal(draft.body.status, 'draft')
  assert.equal(draft.body.lines[0].remainingQuantity, 4)
  const hiddenOrder = await apiRequest(`/api/owner/purchase-orders/${draft.body.id}`, {
    token: secondOwner.body.token,
  })
  assert.equal(hiddenOrder.response.status, 404)

  const inventoryStaff = await apiRequest('/api/owner/staff', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      fullName: 'Purchase Inventory Staff',
      email: `purchase-inventory-${process.pid}@example.test`,
      role: 'inventory',
      password: 'purchase-inventory-temporary-2026',
    },
  })
  assert.equal(inventoryStaff.response.status, 201, inventoryStaff.body?.error)
  const inventoryLogin = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: {
      email: inventoryStaff.body.email,
      password: 'purchase-inventory-temporary-2026',
      role: 'pharmacy_staff',
    },
  })
  assert.equal(inventoryLogin.response.status, 200, inventoryLogin.body?.error)
  const changedPassword = await apiRequest('/api/auth/password', {
    token: inventoryLogin.body.token,
    method: 'POST',
    body: {
      currentPassword: 'purchase-inventory-temporary-2026',
      newPassword: 'purchase-inventory-new-password-2026',
    },
  })
  assert.equal(changedPassword.response.status, 200, changedPassword.body?.error)

  const receiptBody = (quantity, batchNumber, invoiceNumber) => ({
    supplierInvoiceNumber: invoiceNumber,
    supplierInvoiceDate: new Date().toISOString().slice(0, 10),
    supplierInvoiceTotal: quantity * 2.5,
    otherCharges: 0,
    lines: [{
      purchaseOrderItemId: draft.body.lines[0].id,
      quantity,
      batchNumber,
      expiryDate: '2035-01-01',
      unitCost: 2.5,
    }],
  })
  const prematureReceipt = await apiRequest(`/api/owner/purchase-orders/${draft.body.id}/receive`, {
    token: ownerSession.token,
    method: 'POST',
    body: receiptBody(2, 'PURCHASE-BATCH-1', 'INV-1'),
  })
  assert.equal(prematureReceipt.response.status, 409)

  const submitted = await apiRequest(`/api/owner/purchase-orders/${draft.body.id}/submit`, {
    token: ownerSession.token,
    method: 'POST',
    body: {},
  })
  assert.equal(submitted.response.status, 200, submitted.body?.error)
  assert.equal(submitted.body.status, 'submitted')
  const inventoryApproval = await apiRequest(`/api/owner/purchase-orders/${draft.body.id}/approve`, {
    token: inventoryLogin.body.token,
    method: 'POST',
    body: {},
  })
  assert.equal(inventoryApproval.response.status, 403)
  const approved = await apiRequest(`/api/owner/purchase-orders/${draft.body.id}/approve`, {
    token: ownerSession.token,
    method: 'POST',
    body: {},
  })
  assert.equal(approved.response.status, 200, approved.body?.error)
  assert.equal(approved.body.status, 'ordered')

  const firstReceipt = await apiRequest(`/api/owner/purchase-orders/${draft.body.id}/receive`, {
    token: ownerSession.token,
    method: 'POST',
    body: receiptBody(2, 'PURCHASE-BATCH-1', 'INV-1'),
  })
  assert.equal(firstReceipt.response.status, 201, firstReceipt.body?.error)
  assert.equal(firstReceipt.body.order.status, 'partially_received')
  assert.equal(firstReceipt.body.order.lines[0].remainingQuantity, 2)
  assert.equal(firstReceipt.body.order.receipts[0].reconciliationStatus, 'balanced')

  const duplicateBatch = await apiRequest(`/api/owner/purchase-orders/${draft.body.id}/receive`, {
    token: ownerSession.token,
    method: 'POST',
    body: receiptBody(2, 'PURCHASE-BATCH-1', 'INV-2'),
  })
  assert.equal(duplicateBatch.response.status, 409)
  const afterDuplicate = await testPool.query('SELECT stock FROM medicines WHERE id = $1', [medicine.id])
  assert.equal(afterDuplicate.rows[0].stock, 3)

  const secondReceipt = await apiRequest(`/api/owner/purchase-orders/${draft.body.id}/receive`, {
    token: ownerSession.token,
    method: 'POST',
    body: receiptBody(2, 'PURCHASE-BATCH-2', 'INV-2'),
  })
  assert.equal(secondReceipt.response.status, 201, secondReceipt.body?.error)
  assert.equal(secondReceipt.body.order.status, 'received')
  assert.equal(secondReceipt.body.order.lines[0].remainingQuantity, 0)
  const firstReceiptRecord = firstReceipt.body.order.receipts.find((receipt) =>
    receipt.id === firstReceipt.body.receiptId)
  const crossPharmacyReceipt = await apiRequest(
    `/api/owner/purchase-orders/${draft.body.id}/receipts/${firstReceipt.body.receiptId}`,
    {
      token: secondOwner.body.token,
      method: 'PATCH',
      body: {
        reconciliationNote: 'Unauthorized correction',
        lines: [{ receiptItemId: firstReceiptRecord.lines[0].id, quantity: 1 }],
      },
    },
  )
  assert.equal(crossPharmacyReceipt.response.status, 404)

  const corrected = await apiRequest(
    `/api/owner/purchase-orders/${draft.body.id}/receipts/${firstReceipt.body.receiptId}`,
    {
      token: ownerSession.token,
      method: 'PATCH',
      body: {
        reconciliationNote: 'Invoice confirmed one fewer pack.',
        supplierInvoiceTotal: 2.5,
        lines: [{ receiptItemId: firstReceiptRecord.lines[0].id, quantity: 1 }],
      },
    },
  )
  assert.equal(corrected.response.status, 200, corrected.body?.error)
  assert.equal(corrected.body.status, 'partially_received')
  assert.equal(corrected.body.lines[0].receivedQuantity, 3)
  assert.equal(corrected.body.lines[0].remainingQuantity, 1)
  assert.ok(corrected.body.events.some((event) => event.action === 'receipt_corrected'))
  const finalStock = await testPool.query(
    `SELECT m.stock, SUM(ib.quantity_remaining)::int AS "batchStock",
       SUM(ib.quantity_received)::int AS "batchReceived"
     FROM medicines m JOIN inventory_batches ib ON ib.medicine_id = m.id
     WHERE m.id = $1 GROUP BY m.id`,
    [medicine.id],
  )
  const correctionMovement = await testPool.query(
    `SELECT SUM(quantity_change)::int AS quantity
     FROM stock_movements WHERE medicine_id = $1 AND movement_type = 'adjustment'`,
    [medicine.id],
  )
  assert.deepEqual(finalStock.rows[0], { stock: 4, batchStock: 4, batchReceived: 4 })
  assert.equal(correctionMovement.rows[0].quantity, -1)

  const firstBatchId = firstReceiptRecord.lines[0].inventoryBatchId
  await testPool.query('UPDATE inventory_batches SET quantity_remaining = 0 WHERE id = $1', [firstBatchId])
  await testPool.query('UPDATE medicines SET stock = stock - 1 WHERE id = $1', [medicine.id])
  await testPool.query(
    `INSERT INTO stock_movements (medicine_id, inventory_batch_id, movement_type, quantity_change, note)
     VALUES ($1, $2, 'sale', -1, 'Test consumed a received unit')`,
    [medicine.id, firstBatchId],
  )
  const reverseConsumedStock = await apiRequest(
    `/api/owner/purchase-orders/${draft.body.id}/receipts/${firstReceipt.body.receiptId}`,
    {
      token: ownerSession.token,
      method: 'PATCH',
      body: {
        reconciliationNote: 'Attempt to reverse already consumed stock.',
        lines: [{ receiptItemId: firstReceiptRecord.lines[0].id, quantity: 0 }],
      },
    },
  )
  assert.equal(reverseConsumedStock.response.status, 409)
  assert.equal(reverseConsumedStock.body.code, 'RECEIPT_STOCK_CONSUMED')
})

test('customer favorites survive re-login, stay account-scoped, and handle unavailable listings', async () => {
  await testPool.query(
    `UPDATE pharmacies SET approval_status = 'approved' WHERE id = $1`,
    [ownerSession.user.pharmacyId],
  )
  const activeMedicine = await createMedicine({ name: 'Favorite Persistence Demo', stock: 3 })
  const outOfStockMedicine = await createMedicine({ name: 'Favorite Out of Stock Demo', stock: 0 })
  const customerLogin = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { email: customerSession.user.email, password: 'order-test-password-2026' },
  })
  const otherCustomerLogin = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { email: secondCustomerSession.user.email, password: 'order-test-password-2026' },
  })
  assert.equal(customerLogin.response.status, 200, customerLogin.body?.error)
  assert.equal(otherCustomerLogin.response.status, 200, otherCustomerLogin.body?.error)

  const unauthenticated = await apiRequest('/api/me/favorites')
  assert.equal(unauthenticated.response.status, 401)
  for (const medicine of [activeMedicine, outOfStockMedicine]) {
    const saved = await apiRequest('/api/me/favorites', {
      token: customerLogin.body.token,
      method: 'POST',
      body: { medicineId: medicine.id },
    })
    assert.equal(saved.response.status, 201, saved.body?.error)
  }

  const firstCustomerFavorites = await apiRequest('/api/me/favorites', { token: customerLogin.body.token })
  const otherCustomerFavorites = await apiRequest('/api/me/favorites', { token: otherCustomerLogin.body.token })
  const expectedFavoriteIds = [activeMedicine.id, outOfStockMedicine.id].sort((a, b) => a - b)
  assert.deepEqual(firstCustomerFavorites.body.medicineIds.sort((a, b) => a - b), expectedFavoriteIds)
  assert.deepEqual(otherCustomerFavorites.body.medicineIds, [])

  const relogin = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { email: customerSession.user.email, password: 'order-test-password-2026' },
  })
  assert.equal(relogin.response.status, 200, relogin.body?.error)
  const persistedFavorites = await apiRequest('/api/me/favorites', { token: relogin.body.token })
  assert.deepEqual(persistedFavorites.body.medicineIds.sort((a, b) => a - b), expectedFavoriteIds)

  const outOfStockDetails = await apiRequest(`/api/medicines/${outOfStockMedicine.id}`)
  assert.equal(outOfStockDetails.response.status, 200, outOfStockDetails.body?.error)
  assert.equal(outOfStockDetails.body.medicine.available, false)
  assert.equal(outOfStockDetails.body.medicine.availabilityReason, 'out_of_stock')

  await testPool.query(
    `UPDATE pharmacies SET approval_status = 'rejected' WHERE id = $1`,
    [ownerSession.user.pharmacyId],
  )
  const hiddenDetails = await apiRequest(`/api/medicines/${activeMedicine.id}`)
  assert.equal(hiddenDetails.response.status, 404)
  const favoritesAfterApprovalChange = await apiRequest('/api/me/favorites', { token: relogin.body.token })
  assert.deepEqual(favoritesAfterApprovalChange.body.medicineIds.sort((a, b) => a - b), expectedFavoriteIds)

  const removed = await apiRequest(`/api/me/favorites/${activeMedicine.id}`, {
    token: relogin.body.token,
    method: 'DELETE',
  })
  assert.equal(removed.response.status, 200, removed.body?.error)
  const favoritesAfterRemoval = await apiRequest('/api/me/favorites', { token: relogin.body.token })
  assert.deepEqual(favoritesAfterRemoval.body.medicineIds, [outOfStockMedicine.id])
})

test('catalogue APIs enforce admin approval, exact licensed source, search isolation, and pharmacy request scope', async () => {
  const adminOnly = await apiRequest('/api/admin/medicine-catalogue', { token: ownerSession.token })
  assert.equal(adminOnly.response.status, 403)

  const taxonomy = await apiRequest('/api/admin/medicine-catalogue/categories', { token: adminSession.token })
  assert.equal(taxonomy.response.status, 200, taxonomy.body?.error)
  const category = await testPool.query(
    `SELECT id, name FROM categories c
     WHERE c.is_active AND NOT EXISTS (
       SELECT 1 FROM categories child WHERE child.parent_id = c.id AND child.is_active
     )
     ORDER BY c.id LIMIT 1`,
  )
  const dosageForm = await testPool.query(
    `SELECT id, name FROM medicine_dosage_forms f
     WHERE f.is_active AND NOT EXISTS (
       SELECT 1 FROM medicine_dosage_forms child WHERE child.parent_id = f.id AND child.is_active
     )
     ORDER BY f.id LIMIT 1`,
  )
  assert.equal(category.rowCount, 1)
  assert.equal(dosageForm.rowCount, 1)

  const invalidSource = await apiRequest('/api/admin/medicine-catalogue', {
    token: adminSession.token,
    method: 'POST',
    body: {
      categoryId: category.rows[0].id,
      dosageFormId: dosageForm.rows[0].id,
      name: 'Isolated Invalid Source Product',
      brandName: 'Test',
      genericName: 'Test generic',
      composition: 'Test compound',
      strength: '5 mg',
      manufacturer: 'Test manufacturer',
      packQuantity: 10,
      packUnit: 'tablets',
      prescriptionRequired: false,
      dataSource: 'Unapproved test source',
      licenseReference: 'Not licensed',
    },
  })
  assert.equal(invalidSource.response.status, 503)

  const product = await apiRequest('/api/admin/medicine-catalogue', {
    token: adminSession.token,
    method: 'POST',
    body: {
      categoryId: category.rows[0].id,
      dosageFormId: dosageForm.rows[0].id,
      name: 'Isolated Test Catalogue Medicine',
      brandName: 'Test Brand',
      genericName: 'Isolated generic medicine',
      composition: 'Isolated test compound',
      strength: '5 mg',
      manufacturer: 'Isolated test manufacturer',
      barcode: `CAT-${testRunId.slice(0, 8)}`,
      referenceImageUrl: 'https://catalogue.example.test/isolated-test.png',
      packQuantity: 10,
      packUnit: 'tablets',
      prescriptionRequired: false,
      dataSource: testCatalogueSource.name,
      licenseReference: testCatalogueSource.licenseReference,
    },
  })
  assert.equal(product.response.status, 201, product.body?.error)
  assert.equal(product.body.status, 'pending')
  assert.equal(product.body.barcode, `CAT-${testRunId.slice(0, 8)}`)
  assert.equal(product.body.referenceImageUrl, 'https://catalogue.example.test/isolated-test.png')

  const pendingSearch = await apiRequest('/api/owner/medicine-catalogue/search?q=Isolated%20Test%20Catalogue', {
    token: ownerSession.token,
  })
  assert.equal(pendingSearch.response.status, 200)
  assert.equal(pendingSearch.body.total, 0)
  const approved = await apiRequest(`/api/admin/medicine-catalogue/${product.body.id}/decision`, {
    token: adminSession.token,
    method: 'POST',
    body: { decision: 'approved' },
  })
  assert.equal(approved.response.status, 200, approved.body?.error)

  const visibleToOwner = await apiRequest('/api/owner/medicine-catalogue/search?q=Isolated%20Test%20Catalogue', {
    token: ownerSession.token,
  })
  assert.equal(visibleToOwner.response.status, 200)
  assert.equal(visibleToOwner.body.total, 1)
  assert.equal(visibleToOwner.body.items[0].id, product.body.id)
  assert.equal(visibleToOwner.body.items[0].barcode, product.body.barcode)

  const selectedProductBody = {
    catalogueProductId: product.body.id,
    name: 'Owner submitted name must not override verified catalogue data',
    brandName: 'Owner submitted brand',
    genericName: 'Owner submitted generic',
    composition: 'Owner submitted composition',
    strength: '999 mg',
    dosageForm: 'Not a verified form',
    packQuantity: 10,
    packUnit: 'tablets',
    category: category.rows[0].name,
    pack: '10 tablets',
    price: 2,
    mrp: 3,
    stock: 0,
    reorderLevel: 5,
    sku: `CAT-SKU-${testRunId.slice(0, 8)}`,
    prescriptionRequired: false,
  }
  const ownerListing = await apiRequest('/api/owner/medicines', {
    token: ownerSession.token,
    method: 'POST',
    body: selectedProductBody,
  })
  assert.equal(ownerListing.response.status, 201, ownerListing.body?.error)
  assert.equal(ownerListing.body.composition, 'Isolated test compound')
  assert.equal(ownerListing.body.barcode, product.body.barcode)
  assert.equal(ownerListing.body.strength, '5 mg')
  assert.equal(ownerListing.body.dosageForm, dosageForm.rows[0].name)
  assert.equal(ownerListing.body.mrp, 3)
  assert.equal(ownerListing.body.imageUrl, product.body.referenceImageUrl)
  const duplicateListing = await apiRequest('/api/owner/medicines', {
    token: ownerSession.token,
    method: 'POST',
    body: { ...selectedProductBody, sku: `CAT-SKU-DUP-${testRunId.slice(0, 8)}` },
  })
  assert.equal(duplicateListing.response.status, 409)
  assert.equal(duplicateListing.body.code, 'DUPLICATE_MEDICINE_LISTING')
  assert.equal(duplicateListing.body.existingMedicineId, ownerListing.body.id)

  const requested = await apiRequest('/api/owner/medicine-catalogue-requests', {
    token: ownerSession.token,
    method: 'POST',
    body: {
      name: 'Isolated Missing Medicine Request',
      genericName: 'Isolated requested generic',
      composition: 'Synthetic test composition',
      strength: '2 mg',
      dosageForm: 'Tablet',
      note: 'Isolated test fixture; not a real medicine record.',
    },
  })
  assert.equal(requested.response.status, 201, requested.body?.error)
  const otherOwnerList = await apiRequest('/api/owner/medicine-catalogue-requests', { token: otherOwnerSession.token })
  assert.equal(otherOwnerList.response.status, 200)
  assert.equal(otherOwnerList.body.items.some(({ id }) => id === requested.body.id), false)
  const otherOwnerDetail = await apiRequest(`/api/owner/medicine-catalogue-requests/${requested.body.id}`, {
    token: otherOwnerSession.token,
  })
  assert.equal(otherOwnerDetail.response.status, 404)

  const resolvedRequest = await apiRequest(`/api/admin/medicine-catalogue/requests/${requested.body.id}/decision`, {
    token: adminSession.token,
    method: 'POST',
    body: { decision: 'approved', catalogueProductId: product.body.id },
  })
  assert.equal(resolvedRequest.response.status, 200, resolvedRequest.body?.error)
  assert.equal(resolvedRequest.body.linkedProductId, product.body.id)
  const audit = await apiRequest('/api/admin/medicine-catalogue/audit?pageSize=100', { token: adminSession.token })
  assert.equal(audit.response.status, 200, audit.body?.error)
  assert.ok(audit.body.items.some(({ action }) => action === 'request_approved'))
})

test('catalogue import previews validate rows, detect duplicates, and keep imports pending', async () => {
  const category = await testPool.query(
    `SELECT c.name FROM categories c
     WHERE c.is_active AND NOT EXISTS (
       SELECT 1 FROM categories child WHERE child.parent_id = c.id AND child.is_active
     )
     ORDER BY c.id LIMIT 1`,
  )
  const dosageForm = await testPool.query(
    `SELECT f.name FROM medicine_dosage_forms f
     WHERE f.is_active AND NOT EXISTS (
       SELECT 1 FROM medicine_dosage_forms child WHERE child.parent_id = f.id AND child.is_active
     )
     ORDER BY f.id LIMIT 1`,
  )
  const csvEscape = (value) => `"${String(value).replaceAll('"', '""')}"`
  const row = [
    'Isolated Import Fixture',
    category.rows[0].name,
    dosageForm.rows[0].name,
    'Isolated Import Brand',
    'Isolated Import Generic',
    'Isolated Test Compound',
    '1 mg',
    'Isolated Test Manufacturer',
    '',
    '',
    '12',
    'tablets',
    'false',
  ].map(csvEscape).join(',')
  const csv = Buffer.concat([createMedicineCatalogueCsvTemplate(), Buffer.from(`${row}\r\n`)])
  const fields = {
    dataSource: testCatalogueSource.name,
    licenseReference: testCatalogueSource.licenseReference,
    licenseConfirmed: 'true',
  }
  const preview = await apiMultipartRequest('/api/admin/medicine-catalogue/imports', {
    token: adminSession.token,
    fields,
    file: { name: 'isolated-catalogue.csv', type: 'text/csv', bytes: csv },
  })
  assert.equal(preview.response.status, 201, preview.body?.error)
  assert.equal(preview.body.total, 1)
  assert.equal(preview.body.valid, 1)

  const previewDetails = await apiRequest(`/api/admin/medicine-catalogue/imports/${preview.body.id}`, {
    token: adminSession.token,
  })
  assert.equal(previewDetails.response.status, 200)
  assert.equal(previewDetails.body.rows[0].status, 'ready')

  const committed = await apiRequest(`/api/admin/medicine-catalogue/imports/${preview.body.id}/commit`, {
    token: adminSession.token,
    method: 'POST',
  })
  assert.equal(committed.response.status, 200, committed.body?.error)
  assert.equal(committed.body.imported, 1)
  const ownerSearch = await apiRequest('/api/owner/medicine-catalogue/search?q=Isolated%20Import%20Fixture', {
    token: ownerSession.token,
  })
  assert.equal(ownerSearch.response.status, 200)
  assert.equal(ownerSearch.body.total, 0)

  const duplicatePreview = await apiMultipartRequest('/api/admin/medicine-catalogue/imports', {
    token: adminSession.token,
    fields,
    file: { name: 'isolated-catalogue-duplicate.csv', type: 'text/csv', bytes: csv },
  })
  assert.equal(duplicatePreview.response.status, 201, duplicatePreview.body?.error)
  assert.equal(duplicatePreview.body.duplicates, 1)

  const unconfirmed = await apiMultipartRequest('/api/admin/medicine-catalogue/imports', {
    token: adminSession.token,
    fields: { ...fields, licenseConfirmed: 'false' },
    file: { name: 'isolated-catalogue-unconfirmed.csv', type: 'text/csv', bytes: csv },
  })
  assert.equal(unconfirmed.response.status, 201, unconfirmed.body?.error)
  const blockedCommit = await apiRequest(`/api/admin/medicine-catalogue/imports/${unconfirmed.body.id}/commit`, {
    token: adminSession.token,
    method: 'POST',
  })
  assert.equal(blockedCommit.response.status, 503)
})

test('catalogue taxonomy edits are admin-only, auditable, and soft-deactivated', async () => {
  const denied = await apiRequest('/api/admin/medicine-catalogue/categories/1', {
    token: ownerSession.token,
    method: 'PATCH',
    body: { name: 'Owner must not manage global taxonomy' },
  })
  assert.equal(denied.response.status, 403)

  const suffix = testRunId.slice(0, 8)
  const createdCategory = await apiRequest('/api/admin/medicine-catalogue/categories', {
    token: adminSession.token,
    method: 'POST',
    body: { name: `Isolated category ${suffix}` },
  })
  assert.equal(createdCategory.response.status, 201, createdCategory.body?.error)
  const renamedCategory = await apiRequest(`/api/admin/medicine-catalogue/categories/${createdCategory.body.id}`, {
    token: adminSession.token,
    method: 'PATCH',
    body: { name: `Renamed isolated category ${suffix}` },
  })
  assert.equal(renamedCategory.response.status, 200, renamedCategory.body?.error)
  assert.equal(renamedCategory.body.name, `Renamed isolated category ${suffix}`)
  const inactiveCategory = await apiRequest(`/api/admin/medicine-catalogue/categories/${createdCategory.body.id}`, {
    token: adminSession.token,
    method: 'PATCH',
    body: { isActive: false },
  })
  assert.equal(inactiveCategory.response.status, 200, inactiveCategory.body?.error)
  assert.equal(inactiveCategory.body.isActive, false)

  const createdForm = await apiRequest('/api/admin/medicine-catalogue/dosage-forms', {
    token: adminSession.token,
    method: 'POST',
    body: { name: `Isolated form ${suffix}` },
  })
  assert.equal(createdForm.response.status, 201, createdForm.body?.error)
  const renamedForm = await apiRequest(`/api/admin/medicine-catalogue/dosage-forms/${createdForm.body.id}`, {
    token: adminSession.token,
    method: 'PATCH',
    body: { name: `Renamed isolated form ${suffix}` },
  })
  assert.equal(renamedForm.response.status, 200, renamedForm.body?.error)
  assert.equal(renamedForm.body.name, `Renamed isolated form ${suffix}`)
  const inactiveForm = await apiRequest(`/api/admin/medicine-catalogue/dosage-forms/${createdForm.body.id}`, {
    token: adminSession.token,
    method: 'PATCH',
    body: { isActive: false },
  })
  assert.equal(inactiveForm.response.status, 200, inactiveForm.body?.error)
  assert.equal(inactiveForm.body.isActive, false)

  const audit = await apiRequest('/api/admin/medicine-catalogue/audit?pageSize=100', {
    token: adminSession.token,
  })
  assert.equal(audit.response.status, 200, audit.body?.error)
  assert.ok(audit.body.items.some(({ action }) => action === 'category_updated'))
  assert.ok(audit.body.items.some(({ action }) => action === 'dosage_form_updated'))
})

test('push devices are encrypted, recipient-scoped, and invalidated by authenticated logout', async () => {
  const deviceInstanceId = randomUUID()
  const tokenValue = `isolated-fcm-token-${randomUUID()}`
  const registration = await apiRequest('/api/me/push-devices', {
    token: customerSession.token,
    method: 'POST',
    body: { platform: 'android', token: tokenValue, deviceInstanceId },
  })
  assert.equal(registration.response.status, 200, registration.body?.error)
  const stored = await testPool.query(
    `SELECT token_fingerprint, token_ciphertext, token_nonce, token_auth_tag, is_active
     FROM push_devices WHERE user_account_id = $1 AND device_instance_id = $2`,
    [customerSession.user.id, deviceInstanceId],
  )
  assert.equal(stored.rowCount, 1)
  assert.notEqual(stored.rows[0].token_ciphertext, tokenValue)
  assert.equal(stored.rows[0].token_fingerprint.length, 64)
  assert.equal(stored.rows[0].is_active, true)

  const otherCustomerCannotInvalidate = await apiRequest(`/api/me/push-devices/${deviceInstanceId}`, {
    token: secondCustomerSession.token,
    method: 'DELETE',
  })
  assert.equal(otherCustomerCannotInvalidate.response.status, 200)
  assert.equal(otherCustomerCannotInvalidate.body.invalidated, false)

  const logout = await apiRequest('/api/auth/logout', {
    token: customerSession.token,
    method: 'POST',
    body: { deviceInstanceId },
  })
  assert.equal(logout.response.status, 204)
  const invalidated = await testPool.query(
    'SELECT is_active FROM push_devices WHERE user_account_id = $1 AND device_instance_id = $2',
    [customerSession.user.id, deviceInstanceId],
  )
  assert.equal(invalidated.rows[0].is_active, false)
})

test('notification trigger queues only for matching recipient devices and rolls back with its transaction', async () => {
  const customerDeviceId = randomUUID()
  const ownerDeviceId = randomUUID()
  const registerDevice = async (token, deviceInstanceId, role, session) => {
    const path = role === 'customer' ? '/api/me/push-devices' : '/api/owner/push-devices'
    const result = await apiRequest(path, {
      token: session.token,
      method: 'POST',
      body: { platform: 'android', token, deviceInstanceId },
    })
    assert.equal(result.response.status, 200, result.body?.error)
  }
  await registerDevice(`customer-token-${randomUUID()}`, customerDeviceId, 'customer', secondCustomerSession)
  await registerDevice(`owner-token-${randomUUID()}`, ownerDeviceId, 'pharmacy_owner', ownerSession)

  const insertNotification = async (client) => client.query(
    `INSERT INTO notifications
       (recipient_user_id, recipient_role, pharmacy_id, type, reference_type,
        reference_id, title, message)
     VALUES ($1, 'customer', NULL, 'stock_available', 'medicine', 1,
       'Stock update', 'Sign in to view your account update.')
     RETURNING id`,
    [secondCustomerSession.user.id],
  )
  const client = await testPool.connect()
  let rolledBackNotificationId
  try {
    await client.query('BEGIN')
    const inserted = await insertNotification(client)
    rolledBackNotificationId = inserted.rows[0].id
    const queuedWithinTransaction = await client.query(
      'SELECT COUNT(*)::int AS count FROM push_delivery_queue WHERE notification_id = $1',
      [rolledBackNotificationId],
    )
    assert.equal(queuedWithinTransaction.rows[0].count, 1)
    await client.query('ROLLBACK')
  } finally {
    client.release()
  }
  const rolledBackQueue = await testPool.query(
    'SELECT COUNT(*)::int AS count FROM push_delivery_queue WHERE notification_id = $1',
    [rolledBackNotificationId],
  )
  assert.equal(rolledBackQueue.rows[0].count, 0)

  const committed = await testPool.query(
    `INSERT INTO notifications
       (recipient_user_id, recipient_role, pharmacy_id, type, reference_type,
        reference_id, title, message)
     VALUES ($1, 'customer', NULL, 'stock_available', 'medicine', 2,
       'Stock update', 'Sign in to view your account update.')
     RETURNING id`,
    [secondCustomerSession.user.id],
  )
  const queueRows = await testPool.query(
    `SELECT q.push_device_id, d.user_account_id
     FROM push_delivery_queue q
     JOIN push_devices d ON d.id = q.push_device_id
     WHERE q.notification_id = $1`,
    [committed.rows[0].id],
  )
  assert.equal(queueRows.rowCount, 1)
  assert.equal(String(queueRows.rows[0].user_account_id), String(secondCustomerSession.user.id))
})

test('pharmacy customer directory is tenant-scoped and POS association requires explicit customer consent', async () => {
  const pharmacyId = ownerSession.user.pharmacyId
  const otherPharmacyId = otherOwnerSession.user.pharmacyId
  await testPool.query("UPDATE pharmacies SET approval_status = 'approved' WHERE id = ANY($1::bigint[])", [
    [pharmacyId, otherPharmacyId],
  ])
  const firstCustomer = await createUniqueCustomerSession('directory-a')
  const secondCustomer = await createUniqueCustomerSession('directory-b')
  const firstPurchase = await seedDeliveredPurchase(firstCustomer, pharmacyId)
  const secondPurchase = await seedDeliveredPurchase(secondCustomer, otherPharmacyId, { name: 'Other Pharmacy Purchase' })

  const directory = await apiRequest(`/api/owner/customers?q=${encodeURIComponent(firstCustomer.user.fullName)}&pageSize=1`, {
    token: ownerSession.token,
  })
  assert.equal(directory.response.status, 200, directory.body?.error)
  assert.equal(directory.body.customers.length, 1)
  assert.equal(directory.body.customers[0].id, firstPurchase.customerId)
  assert.equal(directory.body.customers[0].purchaseCount, 1)
  assert.equal(directory.body.customers[0].purchaseTotal, 25)
  assert.equal(directory.body.customers[0].isRepeatCustomer, false)

  const profile = await apiRequest(`/api/owner/customers/${firstPurchase.customerId}`, { token: ownerSession.token })
  assert.equal(profile.response.status, 200, profile.body?.error)
  assert.equal(profile.body.orders.length, 1)
  assert.equal(profile.body.invoices.length, 1)
  assert.equal(profile.body.invoices[0].invoiceNumber, firstPurchase.invoiceNumber)
  assert.equal(profile.body.customer.firstPurchaseAt, profile.body.customer.lastPurchaseAt)
  assert.equal('dateOfBirth' in profile.body.customer, false)
  assert.equal('medicalHistory' in profile.body.customer, false)

  const otherPharmacyProfile = await apiRequest(
    `/api/owner/customers/${firstPurchase.customerId}`,
    { token: otherOwnerSession.token },
  )
  assert.equal(otherPharmacyProfile.response.status, 404)
  const otherDirectory = await apiRequest(
    `/api/owner/customers?q=${encodeURIComponent(firstCustomer.user.fullName)}`,
    { token: otherOwnerSession.token },
  )
  assert.equal(otherDirectory.response.status, 200)
  assert.equal(otherDirectory.body.customers.some(({ id }) => id === firstPurchase.customerId), false)
  const customerDenied = await apiRequest('/api/owner/customers', { token: firstCustomer.token })
  assert.equal(customerDenied.response.status, 403)

  const unrelatedPreference = await apiRequest(`/api/me/pharmacy-communications/${pharmacyId}`, {
    token: secondCustomer.token,
    method: 'PUT',
    body: { communicationConsent: true, contactMethod: 'phone', posAssociationConsent: true },
  })
  assert.equal(unrelatedPreference.response.status, 404)
  const preference = await apiRequest(`/api/me/pharmacy-communications/${pharmacyId}`, {
    token: firstCustomer.token,
    method: 'PUT',
    body: { communicationConsent: true, contactMethod: 'phone', posAssociationConsent: true },
  })
  assert.equal(preference.response.status, 200, preference.body?.error)
  assert.equal(preference.body.communicationConsent, true)
  assert.equal(preference.body.posAssociationConsent, true)

  const medicine = await createMedicine({ name: `Consent POS ${testRunId}`, stock: 3, price: 14 })
  const deniedAssociation = await apiRequest('/api/owner/pos/sales', {
    token: ownerSession.token,
    method: 'POST',
    body: { items: [{ medicineId: medicine.id, quantity: 1 }], paymentMethod: 'cash', customerId: secondPurchase.customerId },
    idempotencyKey: randomUUID(),
  })
  assert.equal(deniedAssociation.response.status, 404, deniedAssociation.body?.error)
  assert.equal(deniedAssociation.body.code, 'POS_CUSTOMER_NOT_FOUND')

  const associatedSale = await apiRequest('/api/owner/pos/sales', {
    token: ownerSession.token,
    method: 'POST',
    body: { items: [{ medicineId: medicine.id, quantity: 1 }], paymentMethod: 'cash', customerId: firstPurchase.customerId },
    idempotencyKey: randomUUID(),
  })
  assert.equal(associatedSale.response.status, 201, associatedSale.body?.error)
  const associatedOrder = await testPool.query(
    'SELECT customer_id FROM sales_orders WHERE id = $1 AND pharmacy_id = $2',
    [associatedSale.body.id, pharmacyId],
  )
  assert.equal(Number(associatedOrder.rows[0].customer_id), firstPurchase.customerId)

  const repeatDirectory = await apiRequest(
    `/api/owner/customers?q=${encodeURIComponent(firstCustomer.user.fullName)}&filter=repeat`,
    { token: ownerSession.token },
  )
  assert.equal(repeatDirectory.response.status, 200, repeatDirectory.body?.error)
  assert.equal(repeatDirectory.body.customers.length, 1)
  assert.equal(repeatDirectory.body.customers[0].purchaseCount, 2)
  assert.equal(repeatDirectory.body.customers[0].isRepeatCustomer, true)
  assert.equal(repeatDirectory.body.customers[0].purchaseTotal, 25 + associatedSale.body.invoice.total)

  const anonymousSale = await apiRequest('/api/owner/pos/sales', {
    token: ownerSession.token,
    method: 'POST',
    body: { items: [{ medicineId: medicine.id, quantity: 1 }], paymentMethod: 'cash' },
    idempotencyKey: randomUUID(),
  })
  assert.equal(anonymousSale.response.status, 201, anonymousSale.body?.error)
  const anonymousOrder = await testPool.query(
    'SELECT customer_id FROM sales_orders WHERE id = $1',
    [anonymousSale.body.id],
  )
  assert.equal(anonymousOrder.rows[0].customer_id, null)
  assert.equal(secondPurchase.customerId > 0, true)
})

test('pharmacy follow-ups enforce consent, dependent authorization, lifecycle audit, and contact-method changes', async () => {
  const pharmacyId = ownerSession.user.pharmacyId
  await testPool.query("UPDATE pharmacies SET approval_status = 'approved' WHERE id = $1", [pharmacyId])
  const customer = await createUniqueCustomerSession('followup-customer')
  const foreignCustomer = await createUniqueCustomerSession('followup-foreign')
  const purchase = await seedDeliveredPurchase(customer, pharmacyId)
  const foreignPurchase = await seedDeliveredPurchase(foreignCustomer, pharmacyId, { name: 'Separate Customer Purchase' })
  const dependent = await testPool.query(
    `INSERT INTO family_profiles
       (owner_user_id, display_name, relationship, member_type, authorization_type)
     VALUES ($1, 'Authorized Test Dependent', 'child', 'minor', 'guardian_authorization')
     RETURNING id`,
    [customer.user.id],
  )
  const allowedPreference = await apiRequest(`/api/me/pharmacy-communications/${pharmacyId}`, {
    token: customer.token,
    method: 'PUT',
    body: { communicationConsent: true, contactMethod: 'phone', posAssociationConsent: false },
  })
  assert.equal(allowedPreference.response.status, 200, allowedPreference.body?.error)
  const availableContactMethods = await apiRequest('/api/me/pharmacy-communications', { token: customer.token })
  assert.equal(availableContactMethods.response.status, 200, availableContactMethods.body?.error)
  const savedPreference = availableContactMethods.body.pharmacies.find((item) => item.pharmacyId === pharmacyId)
  assert.equal(savedPreference.phoneAvailable, true)
  assert.equal(savedPreference.emailAvailable, true)

  await testPool.query('UPDATE user_accounts SET phone = NULL WHERE id = $1', [customer.user.id])
  const noPhonePreferences = await apiRequest('/api/me/pharmacy-communications', { token: customer.token })
  assert.equal(noPhonePreferences.response.status, 200, noPhonePreferences.body?.error)
  const noPhonePreference = noPhonePreferences.body.pharmacies.find((item) => item.pharmacyId === pharmacyId)
  assert.equal(noPhonePreference.phoneAvailable, false)
  assert.equal(noPhonePreference.emailAvailable, true)
  const unavailablePhoneMethod = await apiRequest(`/api/me/pharmacy-communications/${pharmacyId}`, {
    token: customer.token,
    method: 'PUT',
    body: { communicationConsent: true, contactMethod: 'phone', posAssociationConsent: false },
  })
  assert.equal(unavailablePhoneMethod.response.status, 409)
  await testPool.query('UPDATE user_accounts SET phone = $2 WHERE id = $1', [customer.user.id, customer.user.phone])

  const scheduledAt = new Date(Date.now() + 60 * 60 * 1000).toISOString()
  const body = {
    customerId: purchase.customerId,
    familyProfileId: Number(dependent.rows[0].id),
    assignedToUserAccountId: ownerSession.user.id,
    reason: 'general_follow_up',
    contactMethod: 'phone',
    scheduledAt,
  }
  const deniedWithoutConsent = await apiRequest('/api/owner/followups', {
    token: ownerSession.token,
    method: 'POST',
    body: { ...body, customerId: foreignPurchase.customerId },
  })
  assert.equal(deniedWithoutConsent.response.status, 404)

  const foreignPreference = await apiRequest(`/api/me/pharmacy-communications/${pharmacyId}`, {
    token: foreignCustomer.token,
    method: 'PUT',
    body: { communicationConsent: true, contactMethod: 'phone', posAssociationConsent: false },
  })
  assert.equal(foreignPreference.response.status, 200, foreignPreference.body?.error)
  const wrongDependent = await apiRequest('/api/owner/followups', {
    token: ownerSession.token,
    method: 'POST',
    body: { ...body, customerId: foreignPurchase.customerId },
  })
  assert.equal(wrongDependent.response.status, 404)

  const created = await apiRequest('/api/owner/followups', {
    token: ownerSession.token,
    method: 'POST',
    body,
  })
  assert.equal(created.response.status, 201, created.body?.error)
  const listed = await apiRequest('/api/owner/followups?view=all&timeZone=America%2FToronto', {
    token: ownerSession.token,
  })
  assert.equal(listed.response.status, 200, listed.body?.error)
  assert.equal(listed.body.timeZone, 'America/Toronto')
  const item = listed.body.followups.find(({ id }) => id === created.body.id)
  assert.ok(item)
  assert.equal(item.customerPhone, customer.user.phone)
  assert.equal(item.dependentName, 'Authorized Test Dependent')

  const rescheduledAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString()
  const rescheduled = await apiRequest(`/api/owner/followups/${created.body.id}`, {
    token: ownerSession.token,
    method: 'PATCH',
    body: { action: 'reschedule', scheduledAt: rescheduledAt },
  })
  assert.equal(rescheduled.response.status, 200, `${rescheduled.body?.error ?? ''}\n${apiOutput}`)
  assert.equal(rescheduled.body.status, 'scheduled')
  const contacted = await apiRequest(`/api/owner/followups/${created.body.id}`, {
    token: ownerSession.token,
    method: 'PATCH',
    body: { action: 'contacted' },
  })
  assert.equal(contacted.response.status, 200, contacted.body?.error)
  const completed = await apiRequest(`/api/owner/followups/${created.body.id}`, {
    token: ownerSession.token,
    method: 'PATCH',
    body: { action: 'completed' },
  })
  assert.equal(completed.response.status, 200, completed.body?.error)
  assert.equal(completed.body.status, 'completed')

  const audit = await apiRequest(`/api/owner/followups/${created.body.id}/audit`, { token: ownerSession.token })
  assert.equal(audit.response.status, 200, audit.body?.error)
  assert.deepEqual(new Set(audit.body.events.map(({ action }) => action)), new Set([
    'created', 'rescheduled', 'contacted', 'completed',
  ]))
  const completedList = await apiRequest('/api/owner/followups?view=completed', { token: ownerSession.token })
  assert.ok(completedList.body.followups.some(({ id }) => id === created.body.id))

  const secondFollowup = await apiRequest('/api/owner/followups', {
    token: ownerSession.token,
    method: 'POST',
    body: { ...body, familyProfileId: null, scheduledAt: new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString() },
  })
  assert.equal(secondFollowup.response.status, 201, secondFollowup.body?.error)
  const changedMethod = await apiRequest(`/api/me/pharmacy-communications/${pharmacyId}`, {
    token: customer.token,
    method: 'PUT',
    body: { communicationConsent: true, contactMethod: 'email', posAssociationConsent: false },
  })
  assert.equal(changedMethod.response.status, 200, changedMethod.body?.error)
  const afterMethodChange = await apiRequest('/api/owner/followups?view=cancelled', { token: ownerSession.token })
  const cancelledByMethodChange = afterMethodChange.body.followups.find(({ id }) => id === secondFollowup.body.id)
  assert.equal(cancelledByMethodChange.status, 'cancelled')
  assert.equal(cancelledByMethodChange.customerPhone, null)
  const methodAudit = await apiRequest(`/api/owner/followups/${secondFollowup.body.id}/audit`, {
    token: ownerSession.token,
  })
  assert.ok(methodAudit.body.events.some(({ action }) => action === 'contact_method_changed'))

  const thirdFollowup = await apiRequest('/api/owner/followups', {
    token: ownerSession.token,
    method: 'POST',
    body: { ...body, familyProfileId: null, contactMethod: 'email', scheduledAt: new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString() },
  })
  assert.equal(thirdFollowup.response.status, 201, thirdFollowup.body?.error)
  const withdrawn = await apiRequest(`/api/me/pharmacy-communications/${pharmacyId}`, {
    token: customer.token,
    method: 'PUT',
    body: { communicationConsent: false, contactMethod: null, posAssociationConsent: false },
  })
  assert.equal(withdrawn.response.status, 200, withdrawn.body?.error)
  const cancelledList = await apiRequest('/api/owner/followups?view=cancelled', { token: ownerSession.token })
  assert.ok(cancelledList.body.followups.some(({ id, customerPhone, customerEmail }) =>
    id === thirdFollowup.body.id && customerPhone === null && customerEmail === null))
  const withdrawnAction = await apiRequest(`/api/owner/followups/${thirdFollowup.body.id}`, {
    token: ownerSession.token,
    method: 'PATCH',
    body: { action: 'contacted' },
  })
  assert.equal(withdrawnAction.response.status, 409)
})

test('medicine-specific pharmacy discovery returns only approved in-radius listings with sellable stock', {
  skip: !uploadIntegrationEnabled,
}, async (context) => {
  const rotatedDeliveryCodeEnv = {
    DELIVERY_CODE_SECRET: 'rotated-test-delivery-secret-at-least-32-bytes',
    DELIVERY_CODE_KEY_VERSION: 'test-v2',
    DELIVERY_CODE_PREVIOUS_KEYS: JSON.stringify({ 'test-v1': testDeliverySecret }),
  }
  await stopApiServer()
  await startApiServer(rotatedDeliveryCodeEnv)
  context.after(async () => {
    await stopApiServer()
    await startApiServer(rotatedDeliveryCodeEnv)
  })
  const origin = { latitude: 12, longitude: 77 }
  const catalogCategory = await testPool.query(
    `SELECT id, name FROM categories c
     WHERE c.is_active AND NOT EXISTS (
       SELECT 1 FROM categories child WHERE child.parent_id = c.id AND child.is_active
     )
     ORDER BY c.id LIMIT 1`,
  )
  const dosageForm = await testPool.query(
    `SELECT id, name FROM medicine_dosage_forms f
     WHERE f.is_active AND NOT EXISTS (
       SELECT 1 FROM medicine_dosage_forms child WHERE child.parent_id = f.id AND child.is_active
     )
     ORDER BY f.id LIMIT 1`,
  )
  assert.equal(catalogCategory.rowCount, 1)
  assert.equal(dosageForm.rowCount, 1)
  const product = await apiRequest('/api/admin/medicine-catalogue', {
    token: adminSession.token,
    method: 'POST',
    body: {
      categoryId: catalogCategory.rows[0].id,
      dosageFormId: dosageForm.rows[0].id,
      name: `Location Test Medicine ${testRunId}`,
      brandName: 'Synthetic Brand',
      genericName: 'Synthetic generic',
      composition: 'Synthetic composition',
      strength: '5 mg',
      manufacturer: 'Synthetic manufacturer',
      packQuantity: 10,
      packUnit: 'tablets',
      prescriptionRequired: true,
      dataSource: testCatalogueSource.name,
      licenseReference: testCatalogueSource.licenseReference,
    },
  })
  assert.equal(product.response.status, 201, product.body?.error)
  const approved = await apiRequest(`/api/admin/medicine-catalogue/${product.body.id}/decision`, {
    token: adminSession.token,
    method: 'POST',
    body: { decision: 'approved' },
  })
  assert.equal(approved.response.status, 200, approved.body?.error)

  const purchaseProduct = await apiRequest('/api/admin/medicine-catalogue', {
    token: adminSession.token,
    method: 'POST',
    body: {
      categoryId: catalogCategory.rows[0].id,
      dosageFormId: dosageForm.rows[0].id,
      name: `Location Purchase Medicine ${testRunId}`,
      brandName: 'Synthetic Purchase Brand',
      genericName: 'Synthetic purchase generic',
      composition: 'Synthetic purchase composition',
      strength: '10 mg',
      manufacturer: 'Synthetic test manufacturer',
      packQuantity: 10,
      packUnit: 'tablets',
      prescriptionRequired: false,
      dataSource: testCatalogueSource.name,
      licenseReference: testCatalogueSource.licenseReference,
    },
  })
  assert.equal(purchaseProduct.response.status, 201, purchaseProduct.body?.error)
  const purchaseProductApproval = await apiRequest(
    `/api/admin/medicine-catalogue/${purchaseProduct.body.id}/decision`,
    {
      token: adminSession.token,
      method: 'POST',
      body: { decision: 'approved' },
    },
  )
  assert.equal(purchaseProductApproval.response.status, 200, purchaseProductApproval.body?.error)

  const distances = [4.99, 5, 5.01]
  const pharmacies = []
  for (const [index, distanceKm] of distances.entries()) {
    const latitude = origin.latitude
    const longitude = origin.longitude + discoveryLongitudeAtDistance(latitude, distanceKm)
    const owner = await createApprovedDiscoveryPharmacy(
      `medicine-recommendation-${index}`,
      latitude,
      longitude,
    )
    const listing = await apiRequest('/api/owner/medicines', {
      token: owner.token,
      method: 'POST',
      body: {
        catalogueProductId: product.body.id,
        name: `Untrusted submitted name ${index}`,
        brandName: 'Untrusted brand',
        genericName: 'Untrusted generic',
        composition: 'Untrusted composition',
        strength: '999 mg',
        dosageForm: 'Invalid form',
        packQuantity: 10,
        packUnit: 'tablets',
        category: catalogCategory.rows[0].name,
        pack: '10 tablets',
        price: 10 + index,
        mrp: 20 + index,
        stock: 5,
        reorderLevel: 1,
        expiry: '2035-01-01',
        batchNumber: `LOC-BATCH-${index}-${testRunId.slice(0, 8)}`,
        sku: `LOC-${index}-${testRunId.slice(0, 8)}`,
        prescriptionRequired: false,
      },
    })
    assert.equal(listing.response.status, 201, listing.body?.error)
    assert.equal(listing.body.name, `Location Test Medicine ${testRunId}`)
    assert.equal(listing.body.strength, '5 mg')
    assert.equal(listing.body.prescriptionRequired, true)
    pharmacies.push({ owner, medicine: listing.body })
  }

  const purchaseListing = await apiRequest('/api/owner/medicines', {
      token: pharmacies[1].owner.token,
      method: 'POST',
      body: {
        catalogueProductId: purchaseProduct.body.id,
        name: 'Untrusted purchase name',
        brandName: 'Untrusted purchase brand',
        genericName: 'Untrusted purchase generic',
        composition: 'Untrusted purchase composition',
        strength: '999 mg',
        dosageForm: 'Invalid form',
        packQuantity: 10,
        packUnit: 'tablets',
        category: catalogCategory.rows[0].name,
        pack: '10 tablets',
        price: 12,
        mrp: 20,
        stock: 5,
        reorderLevel: 1,
        expiry: '2035-01-01',
        batchNumber: `LOC-PURCHASE-${testRunId.slice(0, 8)}`,
        sku: `LOC-PURCHASE-${testRunId.slice(0, 8)}`,
        prescriptionRequired: true,
      },
    })
  assert.equal(purchaseListing.response.status, 201, purchaseListing.body?.error)
  assert.equal(purchaseListing.body.name, `Location Purchase Medicine ${testRunId}`)
  assert.equal(purchaseListing.body.prescriptionRequired, false)
  const purchaseDiscovery = await apiRequest('/api/me/pharmacy-recommendations', {
    token: (await createUniqueCustomerSession('medicine-purchase-discovery')).token,
    method: 'POST',
    body: { ...origin, catalogueProductId: purchaseProduct.body.id, pageSize: 10 },
  })
  assert.equal(purchaseDiscovery.response.status, 200, purchaseDiscovery.body?.error)
  assert.deepEqual(purchaseDiscovery.body.nearby.items.map(({ id }) => id), [
    pharmacies[1].owner.user.pharmacyId,
  ])

  const unavailable = await testPool.query(
    `UPDATE inventory_batches
     SET quantity_blocked = quantity_remaining,
         quantity_quarantined = quantity_remaining
     WHERE medicine_id = $1`,
    [pharmacies[0].medicine.id],
  )
  assert.equal(unavailable.rowCount, 1)
  const customer = await createUniqueCustomerSession('medicine-recommendation')
  const result = await apiRequest('/api/me/pharmacy-recommendations', {
    token: customer.token,
    method: 'POST',
    body: { ...origin, catalogueProductId: product.body.id, pageSize: 10 },
  })
  assert.equal(result.response.status, 200, result.body?.error)
  assert.equal(result.body.nearby.radiusKm, 5)
  assert.deepEqual(
    result.body.nearby.items.map(({ id }) => id),
    [pharmacies[1].owner.user.pharmacyId],
  )
  assert.ok(Math.abs(result.body.nearby.items[0].distanceKm - 5) < 1e-8)
  const medicineDetails = await apiRequest(`/api/medicines/${pharmacies[1].medicine.id}`)
  assert.equal(medicineDetails.response.status, 200, medicineDetails.body?.error)
  assert.equal(medicineDetails.body.medicine.name, `Location Test Medicine ${testRunId}`)
  assert.equal(medicineDetails.body.medicine.strength, '5 mg')
  assert.equal(medicineDetails.body.medicine.prescriptionRequired, true)
  assert.equal(medicineDetails.body.medicine.available, true)
  assert.equal(medicineDetails.body.medicine.price, 11)

  const noSellableStock = await apiRequest('/api/me/pharmacy-recommendations', {
    token: customer.token,
    method: 'POST',
    body: { ...origin, catalogueProductId: product.body.id, pageSize: 10 },
  })
  assert.equal(noSellableStock.response.status, 200, noSellableStock.body?.error)
  assert.deepEqual(noSellableStock.body.nearby.items.map(({ id }) => id), [
    pharmacies[1].owner.user.pharmacyId,
  ])

  const boundaryMedicineId = pharmacies[1].medicine.id
  for (const expected of ['expired', 'damaged', 'quarantined']) {
    await testPool.query(
      `UPDATE inventory_batches
       SET expiry_date = CASE WHEN $2 = 'expired' THEN '2020-01-01'::date ELSE '2035-01-01'::date END,
           quantity_blocked = quantity_remaining,
           quantity_damaged = CASE WHEN $2 = 'damaged' THEN quantity_remaining ELSE 0 END,
           quantity_quarantined = CASE WHEN $2 = 'quarantined' THEN quantity_remaining ELSE 0 END,
           quantity_expired = CASE WHEN $2 = 'expired' THEN quantity_remaining ELSE 0 END
       WHERE medicine_id = $1`,
      [boundaryMedicineId, expected],
    )
    const excluded = await apiRequest('/api/me/pharmacy-recommendations', {
      token: customer.token,
      method: 'POST',
      body: { ...origin, catalogueProductId: product.body.id, pageSize: 10 },
    })
    assert.equal(excluded.response.status, 200, excluded.body?.error)
    assert.deepEqual(excluded.body.nearby.items, [], `${expected} stock must not be recommended as sellable.`)
  }
  await testPool.query(
    `UPDATE inventory_batches
     SET expiry_date = '2035-01-01', quantity_remaining = 0, quantity_blocked = 0,
         quantity_damaged = 0, quantity_quarantined = 0, quantity_expired = 0
     WHERE medicine_id = $1`,
    [boundaryMedicineId],
  )
  await testPool.query('UPDATE medicines SET stock = 0 WHERE id = $1', [boundaryMedicineId])
  const outOfStock = await apiRequest('/api/me/pharmacy-recommendations', {
    token: customer.token,
    method: 'POST',
    body: { ...origin, catalogueProductId: product.body.id, pageSize: 10 },
  })
  assert.equal(outOfStock.response.status, 200, outOfStock.body?.error)
  assert.deepEqual(outOfStock.body.nearby.items, [])

  await testPool.query(
    `UPDATE inventory_batches
     SET expiry_date = '2035-01-01', quantity_remaining = 5, quantity_blocked = 0,
         quantity_damaged = 0, quantity_quarantined = 0, quantity_expired = 0
     WHERE medicine_id = $1`,
    [boundaryMedicineId],
  )
  await testPool.query('UPDATE medicines SET stock = 5 WHERE id = $1', [boundaryMedicineId])
  const buyerPharmacy = pharmacies[1]
  const marketplace = await apiRequest('/api/owner/marketplace-settings', {
    token: buyerPharmacy.owner.token,
    method: 'PUT',
    body: {
      latitude: origin.latitude,
      longitude: origin.longitude + discoveryLongitudeAtDistance(origin.latitude, 5),
      pickupAvailable: true,
      deliveryAvailable: true,
      deliveryFee: 0,
    },
  })
  assert.equal(marketplace.response.status, 200, marketplace.body?.error)
  const address = await apiRequest('/api/me/addresses', {
    token: customer.token,
    method: 'POST',
    body: {
      label: 'Synthetic medicine discovery delivery',
      contactPhone: customer.user.phone,
      address: '10 Synthetic Test Street',
      locality: 'Test Locality',
      city: 'Test City',
      state: 'Test State',
      postalCode: '600001',
      latitude: origin.latitude,
      longitude: origin.longitude,
      isDefault: true,
    },
  })
  assert.equal(address.response.status, 201, address.body?.error)
  const firstOrder = await apiRequest('/api/orders', {
    token: customer.token,
    method: 'POST',
    body: {
      pharmacyId: buyerPharmacy.medicine.pharmacyId,
      items: [{
        medicineId: purchaseListing.body.id,
        quantity: 1,
        unitPrice: purchaseListing.body.price,
      }],
      paymentMethod: 'Cash on Delivery',
      fulfillmentMethod: 'delivery',
      addressId: address.body.id,
    },
    idempotencyKey: randomUUID(),
  })
  assert.equal(firstOrder.response.status, 201, firstOrder.body?.error)
  await deliverOrder(firstOrder.body.id, {
    ownerToken: buyerPharmacy.owner.token,
    buyerToken: customer.token,
  })
  await testPool.query("UPDATE sales_orders SET payment_status = 'paid' WHERE id = $1", [firstOrder.body.id])
  const firstInvoice = await testPool.query(
    'SELECT id FROM invoices WHERE order_id = $1 AND pharmacy_id = $2',
    [firstOrder.body.id, buyerPharmacy.medicine.pharmacyId],
  )
  assert.equal(firstInvoice.rowCount, 1)

  const customerIdResult = await testPool.query(
    'SELECT id::int AS id FROM customers WHERE user_account_id = $1',
    [customer.user.id],
  )
  const customerId = customerIdResult.rows[0].id
  const ownerDirectory = await apiRequest(
    `/api/owner/customers?q=${encodeURIComponent(customer.user.fullName)}`,
    { token: buyerPharmacy.owner.token },
  )
  assert.equal(ownerDirectory.response.status, 200, ownerDirectory.body?.error)
  assert.equal(ownerDirectory.body.customers[0].id, customerId)
  assert.equal(ownerDirectory.body.customers[0].purchaseCount, 1)
  const ownerProfile = await apiRequest(`/api/owner/customers/${customerId}`, { token: buyerPharmacy.owner.token })
  assert.equal(ownerProfile.response.status, 200, ownerProfile.body?.error)
  assert.equal(ownerProfile.body.orders[0].id, firstOrder.body.id)
  assert.equal(ownerProfile.body.invoices.length, 1)

  const customerConsent = await apiRequest(
    `/api/me/pharmacy-communications/${buyerPharmacy.medicine.pharmacyId}`,
    {
      token: customer.token,
      method: 'PUT',
      body: { communicationConsent: true, contactMethod: 'phone', posAssociationConsent: false },
    },
  )
  assert.equal(customerConsent.response.status, 200, customerConsent.body?.error)
  const followup = await apiRequest('/api/owner/followups', {
    token: buyerPharmacy.owner.token,
    method: 'POST',
    body: {
      customerId,
      assignedToUserAccountId: buyerPharmacy.owner.user.id,
      reason: 'refill_request',
      contactMethod: 'phone',
      scheduledAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    },
  })
  assert.equal(followup.response.status, 201, followup.body?.error)
  await testPool.query(
    `UPDATE pharmacy_customer_followups
     SET scheduled_at = now() - INTERVAL '1 day'
     WHERE id = $1`,
    [followup.body.id],
  )
  const overdueFollowup = await apiRequest('/api/owner/followups?view=overdue&timeZone=UTC', {
    token: buyerPharmacy.owner.token,
  })
  assert.equal(overdueFollowup.response.status, 200, overdueFollowup.body?.error)
  assert.equal(overdueFollowup.body.followups.find(({ id }) => id === followup.body.id)?.dueState, 'overdue')

  const today = await testPool.query("SELECT to_char(CURRENT_DATE, 'YYYY-MM-DD') AS current_date")
  const reminder = await apiRequest('/api/me/reminders', {
    token: customer.token,
    method: 'POST',
    body: {
      medicineId: purchaseListing.body.id,
      pharmacyId: buyerPharmacy.medicine.pharmacyId,
      nextReminderDate: today.rows[0].current_date,
      intervalDays: 30,
    },
  })
  assert.equal(reminder.response.status, 201, reminder.body?.error)
  await processMedicineAlerts(testPool, 'm.stock', { currentDate: today.rows[0].current_date })
  const reminderNotification = await testPool.query(
    `SELECT COUNT(*)::int AS count FROM notifications
     WHERE recipient_user_id = $1 AND type = 'refill_reminder' AND reference_id = $2`,
    [customer.user.id, purchaseListing.body.id],
  )
  assert.equal(reminderNotification.rows[0].count, 1)

  const repeatRecommendation = await apiRequest('/api/me/pharmacy-recommendations', {
    token: customer.token,
    method: 'POST',
    body: { ...origin, catalogueProductId: purchaseProduct.body.id, pageSize: 10 },
  })
  assert.equal(repeatRecommendation.response.status, 200, repeatRecommendation.body?.error)
  const buyAgain = repeatRecommendation.body.buyAgain.find(({ medicineId }) => medicineId === purchaseListing.body.id)
  assert.equal(buyAgain.available, true)
  assert.equal(buyAgain.currentPrice, purchaseListing.body.price)
  assert.equal(buyAgain.prescriptionRequired, false)
  const secondOrder = await apiRequest('/api/orders', {
    token: customer.token,
    method: 'POST',
    body: {
      pharmacyId: buyerPharmacy.medicine.pharmacyId,
      items: [{
        medicineId: purchaseListing.body.id,
        quantity: 1,
        unitPrice: purchaseListing.body.price,
      }],
      paymentMethod: 'Cash on Delivery',
      fulfillmentMethod: 'delivery',
      addressId: address.body.id,
    },
    idempotencyKey: randomUUID(),
  })
  assert.equal(secondOrder.response.status, 201, secondOrder.body?.error)
  await deliverOrder(secondOrder.body.id, {
    ownerToken: buyerPharmacy.owner.token,
    buyerToken: customer.token,
  })
  await testPool.query("UPDATE sales_orders SET payment_status = 'paid' WHERE id = $1", [secondOrder.body.id])
  const completedProfile = await apiRequest(`/api/owner/customers/${customerId}`, {
    token: buyerPharmacy.owner.token,
  })
  assert.equal(completedProfile.response.status, 200, completedProfile.body?.error)
  assert.equal(completedProfile.body.customer.purchaseCount, 2)
  assert.equal(completedProfile.body.orders.length, 2)
  assert.equal(completedProfile.body.invoices.length, 2)

  const otherCustomer = await createUniqueCustomerSession('medicine-recommendation-isolation')
  const isolated = await apiRequest('/api/me/pharmacy-recommendations', {
    token: otherCustomer.token,
    method: 'POST',
    body: { ...origin, catalogueProductId: product.body.id, pageSize: 10 },
  })
  assert.equal(isolated.response.status, 200, isolated.body?.error)
  assert.deepEqual(isolated.body.recentlyPurchased, [])
  assert.deepEqual(isolated.body.buyAgain, [])
})

test('API readiness detects schema drift and blocks business routes without database retries', async () => {
  await stopApiServer()
  await testPool.query('ALTER TABLE customer_settings DROP COLUMN stock_alerts_enabled')
  await startApiServer({}, { expectUnready: true })

  const live = await fetch(`${apiBaseUrl}/api/health/live`)
  assert.equal(live.status, 200)

  const readiness = await fetch(`${apiBaseUrl}/api/health/ready`)
  assert.equal(readiness.status, 503)
  assert.equal((await readiness.json()).code, 'DATABASE_SCHEMA_NOT_READY')

  const blockedApi = await fetch(`${apiBaseUrl}/api/medicines`)
  assert.equal(blockedApi.status, 503)
  assert.match(blockedApi.headers.get('x-request-id'), /^[0-9a-f-]{36}$/i)
  assert.equal((await blockedApi.json()).code, 'DATABASE_SCHEMA_NOT_READY')
})
