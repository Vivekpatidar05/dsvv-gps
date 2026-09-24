/**
 * Preparing a walk for "Share my walks".
 *
 * A shared walk helps the dashboard find paths nobody has mapped (see the
 * Campus paths page). Before one leaves the phone:
 *
 *   1. its first and last 100 m are cut off, so where the walk began and
 *      ended — a hostel room, a home, a car — is never sent;
 *   2. what is left must still be 60 m long, or nothing is sent at all;
 *   3. it is thinned (Douglas–Peucker, 2 m) to the fewest points that keep
 *      its shape, and never more than 400;
 *   4. coordinates are rounded to about 10 cm.
 *
 * No time, speed or anything about the walker travels with it. Pure
 * functions, checked by scripts/test-walk-trace.mjs.
 */

export type LngLat = [number, number]

export const TRIM_METRES = 100
export const MIN_SHARED_METRES = 60
export const MAX_POINTS = 400
/** Points closer together than this are GPS jitter, not walking. */
export const MIN_SPACING_METRES = 4
const SIMPLIFY_METRES = 2

const METRES_PER_DEGREE = 111_320

function metresBetween(a: LngLat, b: LngLat): number {
  const midLat = ((a[1] + b[1]) / 2) * (Math.PI / 180)
  const dx = (b[0] - a[0]) * METRES_PER_DEGREE * Math.cos(midLat)
  const dy = (b[1] - a[1]) * METRES_PER_DEGREE
  return Math.hypot(dx, dy)
}

export function traceLength(points: LngLat[]): number {
  let total = 0
  for (let index = 1; index < points.length; index += 1) {
    total += metresBetween(points[index - 1], points[index])
  }
  return total
}

/**
 * Adds a point to a walk being recorded, unless it is within a few metres of
 * the last one kept. Returns whether it was added.
 */
export function appendPoint(trace: LngLat[], point: LngLat): boolean {
  if (!Number.isFinite(point[0]) || !Number.isFinite(point[1])) return false
  const last = trace[trace.length - 1]
  if (last && metresBetween(last, point) < MIN_SPACING_METRES) return false
  trace.push(point)
  return true
}

function interpolate(a: LngLat, b: LngLat, t: number): LngLat {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
}

/** The walk with `metres` cut off each end, cutting inside segments where needed. */
export function trimEnds(points: LngLat[], metres: number): LngLat[] {
  const total = traceLength(points)
  if (points.length < 2 || total <= 2 * metres) return []

  const from = metres
  const to = total - metres
  const kept: LngLat[] = []
  let walked = 0
  for (let index = 1; index < points.length; index += 1) {
    const a = points[index - 1]
    const b = points[index]
    const length = metresBetween(a, b)
    const start = walked
    const end = walked + length
    if (end > from && start < to && length > 0) {
      const t0 = Math.max(0, (from - start) / length)
      const t1 = Math.min(1, (to - start) / length)
      const first = interpolate(a, b, t0)
      if (kept.length === 0) kept.push(first)
      kept.push(interpolate(a, b, t1))
    }
    walked = end
  }
  return kept
}

/** Perpendicular distance in metres from p to the segment a–b. */
function offsetFrom(p: LngLat, a: LngLat, b: LngLat): number {
  const cos = Math.cos(((a[1] + b[1]) / 2) * (Math.PI / 180))
  const ax = a[0] * METRES_PER_DEGREE * cos
  const ay = a[1] * METRES_PER_DEGREE
  const bx = b[0] * METRES_PER_DEGREE * cos
  const by = b[1] * METRES_PER_DEGREE
  const px = p[0] * METRES_PER_DEGREE * cos
  const py = p[1] * METRES_PER_DEGREE
  const dx = bx - ax
  const dy = by - ay
  const lengthSquared = dx * dx + dy * dy
  const t = lengthSquared === 0 ? 0 : Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / lengthSquared))
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

/** Douglas–Peucker: the fewest points that stay within `tolerance` metres of the walk. */
export function simplify(points: LngLat[], tolerance: number): LngLat[] {
  if (points.length <= 2) return points.slice()
  const keep = new Array<boolean>(points.length).fill(false)
  keep[0] = true
  keep[points.length - 1] = true
  const stack: [number, number][] = [[0, points.length - 1]]
  while (stack.length > 0) {
    const [first, last] = stack.pop()!
    let farthest = -1
    let distance = 0
    for (let index = first + 1; index < last; index += 1) {
      const offset = offsetFrom(points[index], points[first], points[last])
      if (offset > distance) {
        distance = offset
        farthest = index
      }
    }
    if (farthest !== -1 && distance > tolerance) {
      keep[farthest] = true
      stack.push([first, farthest], [farthest, last])
    }
  }
  return points.filter((_, index) => keep[index])
}

function rounded(point: LngLat): LngLat {
  return [Math.round(point[0] * 1e6) / 1e6, Math.round(point[1] * 1e6) / 1e6]
}

/** What "Share my walks" would send for this walk, or null when too little is left. */
export function prepareTrace(
  points: LngLat[],
): { points: LngLat[]; distanceMetres: number } | null {
  const trimmed = trimEnds(points, TRIM_METRES)
  const length = traceLength(trimmed)
  if (trimmed.length < 2 || length < MIN_SHARED_METRES) return null

  let tolerance = SIMPLIFY_METRES
  let thinned = simplify(trimmed, tolerance)
  while (thinned.length > MAX_POINTS) {
    tolerance *= 1.5
    thinned = simplify(trimmed, tolerance)
  }
  return { points: thinned.map(rounded), distanceMetres: Math.round(length) }
}
