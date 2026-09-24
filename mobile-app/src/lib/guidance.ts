import { bearingDegrees, distanceMetres, shortestRotation, type LatLng } from './geo'
import type { Position } from './route-progress'

/**
 * Guidance that needs no eyes: clock-face directions, distances in steps,
 * a compass felt as vibration, and the places around you by direction.
 *
 * Clock-face directions are how blind people are taught to take directions
 * — "the door is at your two o'clock" — because they are relative to the
 * body, not the map, and need no idea of north. Twelve o'clock is straight
 * ahead, three is right, six behind, nine left.
 *
 * Pure functions, checked by scripts/test-guidance.mjs.
 */

/** Signed angle from `heading` round to `target`, −180 (left) to 180 (right). */
export function relativeBearing(target: number, heading: number): number {
  return shortestRotation(heading, target)
}

/** The clock hour, 1–12, of a direction relative to straight ahead. 12 is ahead. */
export function clockHour(relative: number): number {
  const hour = Math.round((((relative % 360) + 360) % 360) / 30) % 12
  return hour === 0 ? 12 : hour
}

/**
 * A distance as a number of steps, rounded the way it would be said: to the
 * nearest five past twenty, never below one.
 */
export function stepsFor(metres: number, stepLength: number): number {
  const length = stepLength > 0.2 && stepLength < 1.2 ? stepLength : 0.7
  const steps = metres / length
  if (steps <= 1) return 1
  if (steps < 20) return Math.round(steps)
  return Math.round(steps / 5) * 5
}

/** Within this many degrees of the right way, the vibration compass says "on course". */
export const ON_COURSE_DEGREES = 12

/**
 * How long between vibration pulses for a heading this far off the right
 * way: slow (1.2 s) facing away, quickening to 0.2 s as the phone comes
 * round, and null once on course — where one distinct "found it" pulse is
 * given instead of more of the same.
 */
export function pulseInterval(errorDegrees: number): number | null {
  const error = Math.abs(errorDegrees)
  if (error <= ON_COURSE_DEGREES) return null
  const t = Math.min(1, (error - ON_COURSE_DEGREES) / (180 - ON_COURSE_DEGREES))
  return Math.round(200 + 1000 * t)
}

/**
 * The direction to walk in now: towards a point `lookAhead` metres further
 * along the route from the walker's position on it. Pointing at the next
 * turn instead would send someone across a lawn to reach it.
 */
export function walkingDirection(
  here: LatLng,
  line: Position[],
  lookAhead = 8,
): number | null {
  if (line.length < 2) return null
  // The nearest point of the line to the walker, then lookAhead beyond it.
  // Degrees of longitude shrink with latitude; scaling them by its cosine
  // makes the grid square enough for a nearest-point search on a campus.
  const cos = Math.cos((here.latitude * Math.PI) / 180)
  let best = { index: 0, t: 0, distance: Infinity }
  for (let index = 0; index < line.length - 1; index += 1) {
    const ax = line[index][0] * cos
    const ay = line[index][1]
    const bx = line[index + 1][0] * cos
    const by = line[index + 1][1]
    const px = here.longitude * cos
    const py = here.latitude
    const dx = bx - ax
    const dy = by - ay
    const lengthSquared = dx * dx + dy * dy
    const t = lengthSquared === 0 ? 0 : Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / lengthSquared))
    const nearest = { latitude: ay + t * dy, longitude: (ax + t * dx) / cos }
    const distance = distanceMetres(here, nearest)
    if (distance < best.distance) best = { index, t, distance }
  }

  let remaining = lookAhead
  let index = best.index
  let t = best.t
  for (;;) {
    const a = line[index]
    const b = line[index + 1]
    const length = distanceMetres({ latitude: a[1], longitude: a[0] }, { latitude: b[1], longitude: b[0] })
    const left = length * (1 - t)
    if (left >= remaining || index === line.length - 2) {
      const reach = length === 0 ? 1 : Math.min(1, t + remaining / length)
      const target = { latitude: a[1] + (b[1] - a[1]) * reach, longitude: a[0] + (b[0] - a[0]) * reach }
      if (distanceMetres(here, target) < 0.5) return null
      return bearingDegrees(here, target)
    }
    remaining -= left
    index += 1
    t = 0
  }
}

/** Turn at a route vertex, in degrees: negative left, positive right. */
export function turnAt(line: Position[], location: Position): number | null {
  let at = -1
  let nearest = Infinity
  for (let index = 1; index < line.length - 1; index += 1) {
    const distance = Math.hypot(line[index][0] - location[0], line[index][1] - location[1])
    if (distance < nearest) {
      nearest = distance
      at = index
    }
  }
  if (at === -1) return null
  const toLatLng = (point: Position) => ({ latitude: point[1], longitude: point[0] })
  const incoming = bearingDegrees(toLatLng(line[at - 1]), toLatLng(line[at]))
  const outgoing = bearingDegrees(toLatLng(line[at]), toLatLng(line[at + 1]))
  return shortestRotation(incoming, outgoing)
}

// ---------------------------------------------------------------------------
// What's around me
// ---------------------------------------------------------------------------

export interface AroundPlace {
  id: string
  name: string
  latitude: number
  longitude: number
}

export interface AroundItem {
  id: string
  name: string
  metres: number
  /** Compass bearing from the visitor. */
  bearing: number
  /** Clock hour relative to where the phone points. */
  clock: number
}

/** Places within `radius` metres, each with its distance and clock direction, nearest first. */
export function placesAround(
  here: LatLng,
  heading: number,
  places: AroundPlace[],
  radius = 300,
): AroundItem[] {
  return places
    .map((place) => {
      const metres = distanceMetres(here, place)
      const bearing = bearingDegrees(here, place)
      return {
        id: place.id,
        name: place.name,
        metres,
        bearing,
        clock: clockHour(relativeBearing(bearing, heading)),
      }
    })
    .filter((item) => item.metres <= radius)
    .sort((a, b) => a.metres - b.metres)
}

/** Half-width of the beam the phone "points" when swept around. */
export const POINTING_DEGREES = 20

/**
 * The place the phone is pointing at: within the beam, the nearest. Places
 * closer than 8 m are "here", not "that way", and are left out.
 */
export function pointedAt(items: AroundItem[], heading: number): AroundItem | null {
  let best: AroundItem | null = null
  for (const item of items) {
    if (item.metres < 8) continue
    if (Math.abs(relativeBearing(item.bearing, heading)) > POINTING_DEGREES) continue
    if (!best || item.metres < best.metres) best = item
  }
  return best
}
