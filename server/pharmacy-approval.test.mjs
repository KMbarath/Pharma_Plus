import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hasCompletePharmacyVerification } from './pharmacy-approval.mjs'

const completeVerification = {
  registrationNumber: 'REG-TEST',
  licenseNumber: 'LIC-TEST',
  licenseExpiryDate: '2035-01-01',
  authorizedPharmacistName: 'Test Pharmacist',
  authorizedPharmacistRegistration: 'PH-TEST',
  evidenceStorageKey: 'pharmacy-verification/123/2a629a5a-3749-4cc7-9e49-aed91035bcec.bin',
  evidenceMimeType: 'application/pdf',
  evidenceFileSize: 1024,
  evidenceSha256: 'a'.repeat(64),
  evidenceScanStatus: 'clean',
  evidenceScannedAt: '2026-01-01T00:00:00.000Z',
}

test('pharmacy approval requires complete current licensing and scanned private evidence', () => {
  assert.equal(hasCompletePharmacyVerification(completeVerification, '2030-01-01'), true)
  assert.equal(hasCompletePharmacyVerification({
    ...completeVerification,
    evidenceScannedAt: new Date(completeVerification.evidenceScannedAt),
  }, '2030-01-01'), true)
  assert.equal(hasCompletePharmacyVerification(null), false)
  assert.equal(hasCompletePharmacyVerification({}), false)

  for (const field of [
    'registrationNumber',
    'licenseNumber',
    'authorizedPharmacistName',
    'authorizedPharmacistRegistration',
  ]) {
    assert.equal(
      hasCompletePharmacyVerification({ ...completeVerification, [field]: '   ' }, '2030-01-01'),
      false,
      `${field} must not be blank`,
    )
  }

  assert.equal(hasCompletePharmacyVerification(completeVerification, '2035-01-02'), false)
  assert.equal(hasCompletePharmacyVerification({ ...completeVerification, licenseExpiryDate: '2035-02-30' }), false)
  assert.equal(hasCompletePharmacyVerification({
    ...completeVerification,
    evidenceStorageKey: '2a629a5a-3749-4cc7-9e49-aed91035bcec.bin',
  }), false)
  assert.equal(hasCompletePharmacyVerification({ ...completeVerification, evidenceStorageKey: 'https://example.test/file.pdf' }), false)
  assert.equal(hasCompletePharmacyVerification({ ...completeVerification, evidenceScanStatus: 'pending' }), false)
  assert.equal(hasCompletePharmacyVerification({ ...completeVerification, evidenceMimeType: 'text/html' }), false)
})
