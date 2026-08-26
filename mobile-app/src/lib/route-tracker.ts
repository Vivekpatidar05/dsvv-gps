import type { LatLng } from './geo'
import { projectOntoSegment, type Position } from './route-progress'

/**
 * Where the walker is *along* a route, rather than how far they are from its
 * end in a straight line.
 *
 * The screen used to show the straight-line distance to the destination, which
 * is wrong in the one way a visitor notices: standing at one end of a curved
 * path it reads 120 m, then barely moves for the first thirty seconds of
 * walking because the curve is taking you sideways. Measuring along the line
 * makes the number fall steadily, which is the whole reason anyone looks at it.
 *
 * Cumulative lengths are computed once per route and reused for every fix. A
 * campus route is a few hundred points and a fix arrives every second, so
 * recomputing would be wasteful for no benefit.
 */
export interface RouteGeometry {
  line: Position[]
  /** Metres from the start of the line to each vertex. */
  cumulative: number[]
  totalMetres: number
}

const METRES_PER_DEGREE_LAT = 111_320

function segmentMetres(a: Position, b: Position): number {
  const midLat = (a[1] + b[1]) / 2
  const metresPerDegreeLng = METRES_PER_DEGREE_LAT * Math.cos((midLat * Math.PI) / 180)
  const dx = (b[0] - a[0]) * metresPerDegreeLng
  const dy = (b[1] - a[1]) * METRES_PER_DEGREE_LAT
  return Math.hypot(dx, dy)
}

export function buildRouteGeometry(line: Position[]): RouteGeometry {
  const cumulative = new Array<number>(line.length).fill(0)
  for (let index = 1; index < line.length; index += 1) {
    cumulative[index] = cumulative[index - 1] + segmentMetres(line[index - 1], line[index])
  }
  return {
    line,
    cumulative,
    totalMetres: cumulative[cumulative.length - 1] ?? 0,
  }
}

export interface RouteFix {
  /** The walker's position snapped onto the line. */
  position: Position
  /** Index of the segment they are on. */
  segmentIndex: number
  /** Metres from the start of the route to that snapped position. */
  travelledMetres: number
  /** Metres still to walk, measured along the line. */
  remainingMetres: number
  /** How far the raw fix sat from the line — the off-route measure. */
  offsetMetres: number
}

/**
 * Finds the walker on the route.
 *
 * Every segment is tested rather than only those near the last known position.
 * A campus route is short enough that the full scan is free, and searching
 * forward-only would strand the walker permanently if a bad fix ever placed
 * them past a bend they had not reached.
 */
export function locateOnRoute(geometry: RouteGeometry, point: LatLng): RouteFix | null {
  const { line, cumulative, totalMetres } = geometry
  if (line.length < 2) return null

  let best: RouteFix | null = null

  for (let index = 0; index < line.length - 1; index += 1) {
    const candidate = projectOntoSegment(point, line[index], line[index + 1])
    if (best !== null && candidate.metres >= best.offsetMetres) continue

    const travelled = cumulative[index] + segmentMetres(line[index], candidate.position)
    best = {
      position: candidate.position,
      segmentIndex: index,
      travelledMetres: travelled,
      remainingMetres: Math.max(0, totalMetres - travelled),
      offsetMetres: candidate.metres,
    }
  }

  return best
}

/**
 * Splits the route at the walker into the part behind and the part ahead.
 *
 * Drawing them as two layers is what makes the line appear to be consumed as
 * you walk — the single most recognisable thing about following a route on a
 * phone, and the detail that tells a visitor at a glance that the app is
 * actually tracking them rather than showing a static picture.
 */
export function splitAtFix(
  geometry: RouteGeometry,
  fix: RouteFix,
): { travelled: Position[]; remaining: Position[] } {
  const { line } = geometry
  const travelled = line.slice(0, fix.segmentIndex + 1)
  travelled.push(fix.position)

  const remaining: Position[] = [fix.position, ...line.slice(fix.segmentIndex + 1)]

  return {
    travelled: travelled.length > 1 ? travelled : [],
    remaining: remaining.length > 1 ? remaining : [],
  }
}

/**
 * Distance along the line from the walker to a manoeuvre.
 *
 * Also measured along the route rather than as the crow flies, so "in 40 m,
 * turn left" is true even when the 40 m curves.
 */
export function metresAlongTo(
  geometry: RouteGeometry,
  fix: RouteFix,
  manoeuvre: Position,
): number {
  const target = locateOnRoute(geometry, {
    latitude: manoeuvre[1],
    longitude: manoeuvre[0],
  })
  if (!target) return 0
  return Math.max(0, target.travelledMetres - fix.travelledMetres)
}

/**
 * The direction the route is heading at the walker's position.
 *
 * Used to point the camera. Taken from the line rather than from the phone's
 * compass because a compass held in a swinging hand reports a heading that
 * changes several times a second, and a map that rotates with it is unusable.
 */
export function courseAtFix(geometry: RouteGeometry, fix: RouteFix): number | null {
  const { line } = geometry
  const from = line[fix.segmentIndex]
  const to = line[fix.segmentIndex + 1]
  if (!from || !to) return null

  const midLat = (from[1] + to[1]) / 2
  const metresPerDegreeLng = METRES_PER_DEGREE_LAT * Math.cos((midLat * Math.PI) / 180)
  const dx = (to[0] - from[0]) * metresPerDegreeLng
  const dy = (to[1] - from[1]) * METRES_PER_DEGREE_LAT

  if (dx === 0 && dy === 0) return null
  return (((Math.atan2(dx, dy) * 180) / Math.PI) + 360) % 360
}

/** Clock time the walker arrives if they keep to the given pace. */
export function arrivalClock(remainingMetres: number, metresPerSecond = 1.35): string {
  const eta = new Date(Date.now() + (remainingMetres / metresPerSecond) * 1000)
  return eta.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}
