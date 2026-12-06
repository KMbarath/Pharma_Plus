import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import {
  decryptPushToken,
  encryptPushToken,
  isPushTokenEncryptionConfigured,
  pushProviderConfigured,
} from './push-delivery.mjs'

const originalEncryptionKey = process.env.PUSH_TOKEN_ENCRYPTION_KEY
const originalFcmCredentials = process.env.FCM_SERVICE_ACCOUNT_JSON
const originalApnsTeam = process.env.APNS_TEAM_ID
const originalApnsKeyId = process.env.APNS_KEY_ID
const originalApnsBundle = process.env.APNS_BUNDLE_ID
const originalApnsPrivateKey = process.env.APNS_PRIVATE_KEY

before(() => {
  process.env.PUSH_TOKEN_ENCRYPTION_KEY = 'ab'.repeat(32)
})

after(() => {
  for (const [name, value] of [
    ['PUSH_TOKEN_ENCRYPTION_KEY', originalEncryptionKey],
    ['FCM_SERVICE_ACCOUNT_JSON', originalFcmCredentials],
    ['APNS_TEAM_ID', originalApnsTeam],
    ['APNS_KEY_ID', originalApnsKeyId],
    ['APNS_BUNDLE_ID', originalApnsBundle],
    ['APNS_PRIVATE_KEY', originalApnsPrivateKey],
  ]) {
    if (value === undefined) delete process.env[name]
    else process.env[name] = value
  }
})

test('push tokens are encrypted at rest and decrypt only with the configured key', () => {
  const token = 'isolated-test-token-value'
  const encrypted = encryptPushToken(token)
  assert.notEqual(encrypted.ciphertext, token)
  assert.equal(encrypted.nonce.length, 24)
  assert.equal(encrypted.authTag.length, 32)
  assert.equal(decryptPushToken({
    token_ciphertext: encrypted.ciphertext,
    token_nonce: encrypted.nonce,
    token_auth_tag: encrypted.authTag,
  }), token)
  assert.throws(() => decryptPushToken({
    token_ciphertext: Buffer.from('tampered-token').toString('base64'),
    token_nonce: encrypted.nonce,
    token_auth_tag: encrypted.authTag,
  }))
})

test('push delivery remains disabled until provider and encryption configuration exist', () => {
  assert.equal(isPushTokenEncryptionConfigured(), true)
  delete process.env.FCM_SERVICE_ACCOUNT_JSON
  assert.equal(pushProviderConfigured('android'), false)
  process.env.FCM_SERVICE_ACCOUNT_JSON = JSON.stringify({
    project_id: 'isolated-test-project',
    client_email: 'isolated-test@example.invalid',
    private_key: 'test-key',
  })
  assert.equal(pushProviderConfigured('android'), true)
  delete process.env.APNS_TEAM_ID
  delete process.env.APNS_KEY_ID
  delete process.env.APNS_BUNDLE_ID
  delete process.env.APNS_PRIVATE_KEY
  assert.equal(pushProviderConfigured('ios'), false)
  process.env.APNS_TEAM_ID = 'TEAMTEST'
  process.env.APNS_KEY_ID = 'KEYTEST'
  process.env.APNS_BUNDLE_ID = 'com.pharmaplus.app'
  process.env.APNS_PRIVATE_KEY = 'test-key'
  assert.equal(pushProviderConfigured('ios'), true)
})
