export interface LatLng {
  latitude: number
  longitude: number
}

const EARTH_RADIUS_M = 6_371_000

const toRadians = (degrees: number) => (degrees * Math.PI) / 180
const toDegrees = (radians: number) => (radians * 180) / Math.PI

/**
 * Great-circle distance in metres.
 *
 * Haversine rather than a flat approximation: the difference is negligible
 * across a campus, but the formula is the standard one and costs nothing, so
 * there is no reason to ship an approximation that would need explaining.
 */
export function distanceMetres(from: LatLng, to: LatLng): number {
  const φ1 = toRadians(from.latitude)
  const φ2 = toRadians(to.latitude)
  const Δφ = toRadians(to.latitude - from.latitude)
  const Δλ = toRadians(to.longitude - from.longitude)

  const a =
    Math.sin(Δφ / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2

  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(a))
}

/**
 * Initial bearing from one point to another, in degrees clockwise from true
 * north. This is the direction the arrow must point before the device's own
 * heading is subtracted.
 */
export function bearingDegrees(from: LatLng, to: LatLng): number {
  const φ1 = toRadians(from.latitude)
  const φ2 = toRadians(to.latitude)
  const Δλ = toRadians(to.longitude - from.longitude)

  const y = Math.sin(Δλ) * Math.cos(φ2)
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ)

  return (toDegrees(Math.atan2(y, x)) + 360) % 360
}

/**
 * Shortest signed rotation from one angle to another, in (-180, 180].
 *
 * Without this the arrow spins the long way round whenever the heading crosses
 * north — 350° to 10° would animate as a 340° sweep instead of a 20° nudge.
 */
export function shortestRotation(from: number, to: number): number {
  return ((((to - from) % 360) + 540) % 360) - 180
}

/** Distances a person can act on: paces nearby, tenths of a km further out. */
export function formatDistance(metres: number): string {
  if (metres < 1000) return `${Math.round(metres)} m`
  return `${(metres / 1000).toFixed(1)} km`
}

/** Rough walking time at 1.35 m/s, the usual average. */
export function formatWalkingTime(metres: number): string {
  const minutes = Math.round(metres / 1.35 / 60)
  if (minutes < 1) return 'less than a minute'
  return `${minutes} min walk`
}

/** The eight-point compass name for a bearing, for the spoken-style hint. */
export function compassPoint(bearing: number): string {
  const points = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']
  return points[Math.round(bearing / 45) % 8]
}
