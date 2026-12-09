import assert from 'node:assert/strict'
import test from 'node:test'
import { dateInTimeZone, isValidReminderDate } from './reminder-date.mjs'

test('reminder date validation follows the Asia/Kolkata calendar day across UTC midnight boundaries', () => {
  const beforeIndiaMidnight = new Date('2026-12-09T18:29:59.999Z')
  const atIndiaMidnight = new Date('2026-12-09T18:30:00.000Z')

  assert.equal(dateInTimeZone(beforeIndiaMidnight), '2026-12-09')
  assert.equal(dateInTimeZone(atIndiaMidnight), '2026-12-10')
  assert.equal(isValidReminderDate('2026-12-09', beforeIndiaMidnight), true)
  assert.equal(isValidReminderDate('2026-12-09', atIndiaMidnight), false)
  assert.equal(isValidReminderDate('2026-12-10', atIndiaMidnight), true)
  assert.equal(isValidReminderDate('2026-02-30', beforeIndiaMidnight), false)
})
