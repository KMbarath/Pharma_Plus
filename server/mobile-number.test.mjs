import test from 'node:test'
import assert from 'node:assert/strict'
import { isValidIndianMobileNumber } from './mobile-number.mjs'

test('accepts 10-digit Indian mobile numbers', () => {
  assert.equal(isValidIndianMobileNumber('9876543210'), true)
  assert.equal(isValidIndianMobileNumber('6123456789'), true)
})

test('rejects numbers with invalid length, prefix, or characters', () => {
  for (const phone of ['', '987654321', '98765432101', '+919876543210', '5123456789', '98 76543210']) {
    assert.equal(isValidIndianMobileNumber(phone), false, phone)
  }
})
