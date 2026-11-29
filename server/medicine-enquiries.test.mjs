import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  validateMedicineEnquiryImage,
  validateMedicineEnquiryMessage,
} from './medicine-enquiries.mjs'

const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0])
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0])
const webp = Buffer.from('RIFF0000WEBP', 'ascii')

test('accepts supported image types only when their bytes match the MIME type', () => {
  assert.equal(validateMedicineEnquiryImage({ mimetype: 'image/png', buffer: png }), null)
  assert.equal(validateMedicineEnquiryImage({ mimetype: 'image/jpeg', buffer: jpeg }), null)
  assert.equal(validateMedicineEnquiryImage({ mimetype: 'image/webp', buffer: webp }), null)
  assert.match(validateMedicineEnquiryImage({ mimetype: 'image/png', buffer: jpeg }), /valid JPEG, PNG, or WebP/)
  assert.match(validateMedicineEnquiryImage({ mimetype: 'application/pdf', buffer: png }), /valid JPEG, PNG, or WebP/)
})

test('allows text-only enquiries and rejects empty or oversized supplied images', () => {
  assert.equal(validateMedicineEnquiryImage(undefined), null)
  assert.match(validateMedicineEnquiryImage({ mimetype: 'image/png', buffer: Buffer.alloc(0) }), /Choose an image/)
  assert.match(validateMedicineEnquiryImage({ mimetype: 'image/png', buffer: Buffer.alloc(5 * 1024 * 1024 + 1) }), /5 MB or smaller/)
})

test('trims messages and enforces the supported message length', () => {
  assert.equal(validateMedicineEnquiryMessage('  Is this available?  '), 'Is this available?')
  assert.equal(validateMedicineEnquiryMessage(''), null)
  assert.equal(validateMedicineEnquiryMessage(` ${'x'.repeat(2001)} `), null)
  assert.equal(validateMedicineEnquiryMessage('x'.repeat(2000)), 'x'.repeat(2000))
})
