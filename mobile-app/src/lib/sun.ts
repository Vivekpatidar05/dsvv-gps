/**
 * Where the sun is, from the date, the time and the place — no network.
 *
 * The NOAA solar position equations (the ones behind NOAA's own solar
 * calculator), good to a small fraction of a degree for any date this app
 * will see. They drive three things: which side of each building is in
 * shadow for the cool route, the shadows on the 3D campus, and when a photo
 * spot has the sun behind the photographer.
 *
 * Angles are in degrees. Azimuth is clockwise from true north; elevation is
 * above the horizon, corrected for the atmosphere's bending of light near
 * the horizon, so the sun "rises" at elevation 0 when it appears to.
 *
 * Pure, and checked against an independent implementation by
 * scripts/test-shade.mjs.
 */

export interface SunPosition {
  azimuth: number
  elevation: number
}

const RAD = Math.PI / 180
const DEG = 180 / Math.PI

function mod(value: number, by: number): number {
  return ((value % by) + by) % by
}

export function sunPosition(date: Date, latitude: number, longitude: number): SunPosition {
  const julianDay = date.getTime() / 86_400_000 + 2_440_587.5
  const t = (julianDay - 2_451_545) / 36_525

  const meanLongitude = mod(280.46646 + t * (36000.76983 + t * 0.0003032), 360)
  const meanAnomaly = 357.52911 + t * (35999.05029 - 0.0001537 * t)
  const eccentricity = 0.016708634 - t * (0.000042037 + 0.0000001267 * t)
  const centre =
    Math.sin(meanAnomaly * RAD) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    Math.sin(2 * meanAnomaly * RAD) * (0.019993 - 0.000101 * t) +
    Math.sin(3 * meanAnomaly * RAD) * 0.000289
  const trueLongitude = meanLongitude + centre
  const omega = 125.04 - 1934.136 * t
  const apparentLongitude = trueLongitude - 0.00569 - 0.00478 * Math.sin(omega * RAD)
  const meanObliquity =
    23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60
  const obliquity = meanObliquity + 0.00256 * Math.cos(omega * RAD)
  const declination =
    Math.asin(Math.sin(obliquity * RAD) * Math.sin(apparentLongitude * RAD)) * DEG

  const y = Math.tan((obliquity / 2) * RAD) ** 2
  const equationOfTime =
    4 *
    DEG *
    (y * Math.sin(2 * meanLongitude * RAD) -
      2 * eccentricity * Math.sin(meanAnomaly * RAD) +
      4 * eccentricity * y * Math.sin(meanAnomaly * RAD) * Math.cos(2 * meanLongitude * RAD) -
      0.5 * y * y * Math.sin(4 * meanLongitude * RAD) -
      1.25 * eccentricity * eccentricity * Math.sin(2 * meanAnomaly * RAD))

  const minutesUtc =
    date.getUTCHours() * 60 +
    date.getUTCMinutes() +
    date.getUTCSeconds() / 60 +
    date.getUTCMilliseconds() / 60_000
  const trueSolarTime = mod(minutesUtc + equationOfTime + 4 * longitude, 1440)
  const hourAngle = trueSolarTime / 4 < 0 ? trueSolarTime / 4 + 180 : trueSolarTime / 4 - 180

  const cosZenith =
    Math.sin(latitude * RAD) * Math.sin(declination * RAD) +
    Math.cos(latitude * RAD) * Math.cos(declination * RAD) * Math.cos(hourAngle * RAD)
  const zenith = Math.acos(Math.min(1, Math.max(-1, cosZenith))) * DEG

  let azimuth: number
  const denominator = Math.cos(latitude * RAD) * Math.sin(zenith * RAD)
  if (Math.abs(denominator) < 1e-12) {
    azimuth = latitude > 0 ? 180 : 0
  } else {
    const cosAzimuth =
      (Math.sin(latitude * RAD) * Math.cos(zenith * RAD) - Math.sin(declination * RAD)) /
      denominator
    const angle = Math.acos(Math.min(1, Math.max(-1, cosAzimuth))) * DEG
    azimuth = hourAngle > 0 ? mod(angle + 180, 360) : mod(540 - angle, 360)
  }

  const elevation = 90 - zenith
  return { azimuth, elevation: elevation + refraction(elevation) }
}

/** NOAA's approximation of atmospheric refraction, in degrees. */
function refraction(elevation: number): number {
  if (elevation > 85) return 0
  const tangent = Math.tan(elevation * RAD)
  let arcseconds: number
  if (elevation > 5) {
    arcseconds = 58.1 / tangent - 0.07 / tangent ** 3 + 0.000086 / tangent ** 5
  } else if (elevation > -0.575) {
    arcseconds =
      1735 + elevation * (-518.2 + elevation * (103.4 + elevation * (-12.79 + elevation * 0.711)))
  } else {
    arcseconds = -20.772 / tangent
  }
  return arcseconds / 3600
}

// ---------------------------------------------------------------------------
// Windows of the day
// ---------------------------------------------------------------------------

export interface TimeWindow {
  start: Date
  end: Date
}

/**
 * Stretches of `day` (the local calendar day containing it) during which
 * `test` holds, found by stepping through the day `stepMinutes` at a time.
 * Two minutes is finer than anyone plans a photograph.
 */
export function windowsWhere(
  day: Date,
  latitude: number,
  longitude: number,
  test: (position: SunPosition) => boolean,
  stepMinutes = 2,
): TimeWindow[] {
  const start = new Date(day)
  start.setHours(0, 0, 0, 0)
  const windows: TimeWindow[] = []
  let open: Date | null = null
  const steps = Math.ceil((24 * 60) / stepMinutes)
  for (let index = 0; index <= steps; index += 1) {
    const at = new Date(start.getTime() + index * stepMinutes * 60_000)
    const inside = index < steps && test(sunPosition(at, latitude, longitude))
    if (inside && !open) open = at
    if (!inside && open) {
      windows.push({ start: open, end: at })
      open = null
    }
  }
  return windows
}

/** Golden hour: the sun low, from just below the horizon to 6° above it. */
export const GOLDEN_LOW = -4
export const GOLDEN_HIGH = 6

export function goldenHours(day: Date, latitude: number, longitude: number): TimeWindow[] {
  return windowsWhere(
    day,
    latitude,
    longitude,
    (sun) => sun.elevation >= GOLDEN_LOW && sun.elevation <= GOLDEN_HIGH,
  )
}

export interface PhotoLight {
  window: TimeWindow
  /**
   * 'behind'  the sun is at the photographer's back: the view is lit.
   * 'facing'  the sun is in the view: silhouettes, not detail.
   * 'side'    across the view: long shadows, texture.
   * null      the spot has no recorded direction to judge by.
   */
  sun: 'behind' | 'facing' | 'side' | null
}

/** Smallest angle between two bearings, 0–180. */
function angleBetween(a: number, b: number): number {
  const difference = mod(a - b, 360)
  return difference > 180 ? 360 - difference : difference
}

/**
 * The photo spot's golden hours today, each with where the sun stands
 * relative to the view. `facing` is the direction the camera points.
 */
export function photoLight(
  day: Date,
  latitude: number,
  longitude: number,
  facing: number | null,
): PhotoLight[] {
  return goldenHours(day, latitude, longitude).map((window) => {
    if (facing === null || !Number.isFinite(facing)) return { window, sun: null }
    const middle = new Date((window.start.getTime() + window.end.getTime()) / 2)
    const { azimuth } = sunPosition(middle, latitude, longitude)
    const offView = angleBetween(azimuth, facing)
    return {
      window,
      sun: offView >= 120 ? 'behind' : offView <= 60 ? 'facing' : 'side',
    }
  })
}
