const requiredVerificationFields = [
  'registrationNumber',
  'licenseNumber',
  'authorizedPharmacistName',
  'authorizedPharmacistRegistration',
]

const supportedEvidenceTypes = new Set(['application/pdf', 'image/jpeg', 'image/png'])

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

export function hasCompletePharmacyVerification(verification, today = new Date().toISOString().slice(0, 10)) {
  if (verification === null || typeof verification !== 'object') return false
  if (!requiredVerificationFields.every((field) =>
    typeof verification[field] === 'string' && verification[field].trim().length > 0,
  )) return false

  const expiry = verification.licenseExpiryDate
  const evidenceSize = verification.evidenceFileSize
  const scannedAt = verification.evidenceScannedAt
  return validDate(today) &&
    validDate(expiry) &&
    expiry >= today &&
    typeof verification.evidenceStorageKey === 'string' &&
  /^pharmacy-verification\/[1-9]\d*\/[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}\.bin$/i.test(verification.evidenceStorageKey) &&
    supportedEvidenceTypes.has(verification.evidenceMimeType) &&
    Number.isInteger(evidenceSize) &&
    evidenceSize > 0 &&
    evidenceSize <= 5 * 1024 * 1024 &&
    typeof verification.evidenceSha256 === 'string' &&
    /^[\da-f]{64}$/i.test(verification.evidenceSha256) &&
    verification.evidenceScanStatus === 'clean' &&
    (scannedAt instanceof Date
      ? Number.isFinite(scannedAt.getTime())
      : typeof scannedAt === 'string' && Number.isFinite(Date.parse(scannedAt)))
}
