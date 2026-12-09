export const DEFAULT_NEARBY_RADIUS_KM = 5
export const EARTH_RADIUS_KM = 6371

export function validCoordinatePair(latitude, longitude) {
  return (latitude === null && longitude === null) ||
    (typeof latitude === 'number' && Number.isFinite(latitude) && latitude >= -90 && latitude <= 90 &&
      typeof longitude === 'number' && Number.isFinite(longitude) && longitude >= -180 && longitude <= 180)
}

export function pharmacyDistanceKm(originLatitude, originLongitude, latitude, longitude) {
  if (
    !validCoordinatePair(originLatitude, originLongitude) ||
    originLatitude === null ||
    !validCoordinatePair(latitude, longitude) ||
    latitude === null
  ) return null

  const radians = (degrees) => degrees * Math.PI / 180
  const latitudeDelta = radians(latitude - originLatitude)
  const longitudeDelta = radians(longitude - originLongitude)
  const haversine = Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(originLatitude)) * Math.cos(radians(latitude)) *
    Math.sin(longitudeDelta / 2) ** 2
  const boundedHaversine = Math.min(1, Math.max(0, haversine))
  return EARTH_RADIUS_KM *
    2 * Math.atan2(Math.sqrt(boundedHaversine), Math.sqrt(1 - boundedHaversine))
}

export function pharmacyDistanceSql(latitudeParameter = '$1', longitudeParameter = '$2') {
  return `6371 * 2 * ASIN(SQRT(LEAST(1, GREATEST(0,
    POWER(SIN(RADIANS(p.latitude - ${latitudeParameter}::float8) / 2), 2) +
    COS(RADIANS(${latitudeParameter}::float8)) * COS(RADIANS(p.latitude)) *
    POWER(SIN(RADIANS(p.longitude - ${longitudeParameter}::float8) / 2), 2)
  ))))`
}
