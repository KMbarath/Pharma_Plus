import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  DEFAULT_NEARBY_RADIUS_KM,
  pharmacyDistanceKm,
  validCoordinatePair,
} from './pharmacy-discovery.mjs'

function longitudeAtDistanceKm(latitude, distanceKm) {
  const angularDistance = distanceKm / 6371
  const latitudeRadians = latitude * Math.PI / 180
  const longitudeDelta = 2 * Math.asin(Math.sin(angularDistance / 2) / Math.cos(latitudeRadians))
  return longitudeDelta * 180 / Math.PI
}

test('pharmacy distance preserves precision for inclusive 5 km eligibility', () => {
  const originLatitude = 13
  const originLongitude = 80
  const distanceAt = (distanceKm) => pharmacyDistanceKm(
    originLatitude,
    originLongitude,
    originLatitude,
    originLongitude + longitudeAtDistanceKm(originLatitude, distanceKm),
  )

  assert.equal(DEFAULT_NEARBY_RADIUS_KM, 5)
  assert.equal(pharmacyDistanceKm(0, 0, 0, 0), 0)
  for (const distanceKm of [0.5, 1, 3, 4.99, 5, 5.01, 7, 10]) {
    assert.ok(Math.abs(distanceAt(distanceKm) - distanceKm) < 1e-9)
  }
  assert.ok(distanceAt(4.99) <= DEFAULT_NEARBY_RADIUS_KM)
  assert.ok(distanceAt(5) <= DEFAULT_NEARBY_RADIUS_KM + 1e-9)
  assert.ok(distanceAt(5.01) > DEFAULT_NEARBY_RADIUS_KM + 1e-9)
})

test('coordinate validation rejects incomplete, non-finite, and out-of-range values', () => {
  assert.equal(validCoordinatePair(0, 0), true)
  assert.equal(validCoordinatePair(-90, 180), true)
  assert.equal(validCoordinatePair(90, -180), true)
  assert.equal(validCoordinatePair(null, null), true)
  assert.equal(validCoordinatePair(null, 80), false)
  assert.equal(validCoordinatePair(Number.NaN, 80), false)
  assert.equal(validCoordinatePair(91, 80), false)
  assert.equal(validCoordinatePair(13, 181), false)
  assert.equal(pharmacyDistanceKm(13, 80, 91, 80), null)
  assert.equal(pharmacyDistanceKm(13, 80, null, null), null)
})
