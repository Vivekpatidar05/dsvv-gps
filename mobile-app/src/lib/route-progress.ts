import { distanceMetres, type LatLng } from './geo'

export type Position = [number, number]

/** Metres off the line before we accept the walker has left the route. */
export const OFF_ROUTE_METRES = 35

/** How close to a turn before the instruction advances to the next one. */
export const ADVANCE_METRES = 18

function toLatLng([longitude, latitude]: Position): LatLng {
  return { latitude, longitude }
}

/**
 * Shortest distance from a point to a line segment, in metres.
 *
 * Works in projected metres rather than degrees: a degree of longitude is much
 * shorter than a degree of latitude at 30°N, so treating the pair as a plain
 * cartesian plane would overstate east-west error by about 15% and make the
 * off-route check fire in the wrong direction.
 */
export function distanceToSegment(point: LatLng, start: Position, end: Position): number {
  const metresPerDegreeLat = 111_320
  const metresPerDegreeLng = metresPerDegreeLat * Math.cos((point.latitude * Math.PI) / 180)

  const px = point.longitude * metresPerDegreeLng
  const py = point.latitude * metresPerDegreeLat
  const ax = start[0] * metresPerDegreeLng
  const ay = start[1] * metresPerDegreeLat
  const bx = end[0] * metresPerDegreeLng
  const by = end[1] * metresPerDegreeLat

  const dx = bx - ax
  const dy = by - ay
  const lengthSquared = dx * dx + dy * dy

  if (lengthSquared === 0) return Math.hypot(px - ax, py - ay)

  // How far along the segment the nearest point lies, clamped to its ends.
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared))
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

/** Shortest distance from a point to the whole route line. */
export function distanceToRoute(point: LatLng, line: Position[]): number {
  if (line.length === 0) return Infinity
  if (line.length === 1) return distanceMetres(point, toLatLng(line[0]))

  let closest = Infinity
  for (let index = 0; index < line.length - 1; index += 1) {
    const candidate = distanceToSegment(point, line[index], line[index + 1])
    if (candidate < closest) closest = candidate
  }
  return closest
}

/**
 * Which instruction the walker is currently working on.
 *
 * Steps only ever advance. Without that rule, standing still near a corner
 * where the path doubles back would flip the banner between two instructions
 * every time GPS jitters a few metres.
 */
export function nextStepIndex(
  point: LatLng,
  maneuvers: Position[],
  current: number,
): number {
  for (let index = current; index < maneuvers.length; index += 1) {
    if (distanceMetres(point, toLatLng(maneuvers[index])) > ADVANCE_METRES) {
      return index
    }
  }
  return Math.max(0, maneuvers.length - 1)
}

export function isOffRoute(point: LatLng, line: Position[]): boolean {
  return distanceToRoute(point, line) > OFF_ROUTE_METRES
}

/**
 * The point on a segment nearest to `point`, plus how far away it is.
 *
 * This is what turns raw GPS into a position that sits on the path. A phone
 * reports a position several metres to one side; projecting it onto the
 * walkway removes that error entirely, which is most of why a navigating dot
 * looks steady in Google Maps and jittery without it.
 */
export function projectOntoSegment(
  point: LatLng,
  start: Position,
  end: Position,
): { position: Position; metres: number } {
  const metresPerDegreeLat = 111_320
  const metresPerDegreeLng = metresPerDegreeLat * Math.cos((point.latitude * Math.PI) / 180)

  const px = point.longitude * metresPerDegreeLng
  const py = point.latitude * metresPerDegreeLat
  const ax = start[0] * metresPerDegreeLng
  const ay = start[1] * metresPerDegreeLat
  const bx = end[0] * metresPerDegreeLng
  const by = end[1] * metresPerDegreeLat

  const dx = bx - ax
  const dy = by - ay
  const lengthSquared = dx * dx + dy * dy

  if (lengthSquared === 0) {
    return { position: start, metres: Math.hypot(px - ax, py - ay) }
  }

  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared))
  const cx = ax + t * dx
  const cy = ay + t * dy

  return {
    position: [cx / metresPerDegreeLng, cy / metresPerDegreeLat],
    metres: Math.hypot(px - cx, py - cy),
  }
}

/**
 * Snaps a position onto the nearest point of a route line.
 *
 * Returns null when the walker is further than `maxMetres` from the line —
 * snapping someone who has genuinely wandered off would draw them back onto a
 * path they are not on, which is worse than showing the truth.
 */
export function snapToLine(
  point: LatLng,
  line: Position[],
  maxMetres = 25,
): Position | null {
  if (line.length < 2) return null

  let best: { position: Position; metres: number } | null = null
  for (let index = 0; index < line.length - 1; index += 1) {
    const candidate = projectOntoSegment(point, line[index], line[index + 1])
    if (!best || candidate.metres < best.metres) best = candidate
  }

  if (!best || best.metres > maxMetres) return null
  return best.position
}
