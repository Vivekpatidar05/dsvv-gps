/**
 * Small geometry kit for campus-sized work.
 *
 * Everything on a campus fits inside a couple of kilometres, where the earth
 * is flat to within millimetres. So positions are turned into plain metres
 * east (x) and north (y) of a nearby origin, worked on with ordinary
 * geometry, and turned back — the same approach the mobile app takes.
 *
 * Pure: no browser, no Supabase, so the test scripts can load it.
 */

export type LngLat = [number, number]

export interface Point {
  x: number
  y: number
}

const EARTH_RADIUS_M = 6_371_000
const RADIANS = Math.PI / 180

/** Great-circle distance in metres. */
export function haversineMetres(a: LngLat, b: LngLat): number {
  const φ1 = a[1] * RADIANS
  const φ2 = b[1] * RADIANS
  const Δφ = φ2 - φ1
  const Δλ = (b[0] - a[0]) * RADIANS
  const h = Math.sin(Δφ / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)))
}

export interface Frame {
  toLocal: (position: LngLat) => Point
  toLngLat: (point: Point) => LngLat
}

/** A flat frame in metres centred on `origin`. */
export function makeFrame(origin: LngLat): Frame {
  const metresPerDegreeLat = EARTH_RADIUS_M * RADIANS
  const metresPerDegreeLng = metresPerDegreeLat * Math.cos(origin[1] * RADIANS)
  return {
    toLocal: ([lng, lat]) => ({
      x: (lng - origin[0]) * metresPerDegreeLng,
      y: (lat - origin[1]) * metresPerDegreeLat,
    }),
    toLngLat: ({ x, y }) => [origin[0] + x / metresPerDegreeLng, origin[1] + y / metresPerDegreeLat],
  }
}

/** A frame centred on the middle of a set of positions. */
export function frameAround(positions: LngLat[]): Frame {
  if (positions.length === 0) return makeFrame([0, 0])
  let lng = 0
  let lat = 0
  for (const [x, y] of positions) {
    lng += x
    lat += y
  }
  return makeFrame([lng / positions.length, lat / positions.length])
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

/** Compass bearing from a to b in degrees, 0 = north, clockwise. */
export function bearing(a: Point, b: Point): number {
  const degrees = Math.atan2(b.x - a.x, b.y - a.y) / RADIANS
  return (degrees + 360) % 360
}

export interface Projection {
  /** The nearest point on the segment. */
  point: Point
  /** 0 at a, 1 at b. */
  t: number
  distance: number
}

/** The point of segment a–b nearest to p. */
export function projectOnSegment(p: Point, a: Point, b: Point): Projection {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const lengthSquared = dx * dx + dy * dy
  const t =
    lengthSquared === 0
      ? 0
      : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSquared))
  const point = { x: a.x + dx * t, y: a.y + dy * t }
  return { point, t, distance: distance(p, point) }
}

export function lineLength(points: Point[]): number {
  let total = 0
  for (let index = 1; index < points.length; index += 1) {
    total += distance(points[index - 1], points[index])
  }
  return total
}

/**
 * Douglas–Peucker: drops points that lie within `tolerance` metres of the
 * line through their neighbours, keeping the shape and the two ends.
 */
export function simplify(points: Point[], tolerance: number): Point[] {
  if (points.length <= 2) return points.slice()
  const keep = new Uint8Array(points.length)
  keep[0] = 1
  keep[points.length - 1] = 1
  const stack: [number, number][] = [[0, points.length - 1]]
  while (stack.length > 0) {
    const [first, last] = stack.pop()!
    let farthest = -1
    let farthestDistance = tolerance
    for (let index = first + 1; index < last; index += 1) {
      const d = projectOnSegment(points[index], points[first], points[last]).distance
      if (d > farthestDistance) {
        farthest = index
        farthestDistance = d
      }
    }
    if (farthest !== -1) {
      keep[farthest] = 1
      stack.push([first, farthest], [farthest, last])
    }
  }
  return points.filter((_, index) => keep[index] === 1)
}

/**
 * Points every `step` metres along the line, ends included. Comparing two
 * lines is only fair once both are sampled the same way, whatever spacing
 * they were drawn or recorded with.
 */
export function resample(points: Point[], step: number): Point[] {
  if (points.length === 0) return []
  const result: Point[] = [points[0]]
  let carried = 0
  for (let index = 1; index < points.length; index += 1) {
    const a = points[index - 1]
    const b = points[index]
    const length = distance(a, b)
    if (length === 0) continue
    let along = step - carried
    while (along <= length) {
      const t = along / length
      result.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
      along += step
    }
    carried = length - (along - step)
  }
  const last = points[points.length - 1]
  if (distance(result[result.length - 1], last) > step * 0.25) result.push(last)
  return result
}

/** Distance from p to the nearest point of a polyline. */
export function distanceToLine(p: Point, line: Point[]): number {
  if (line.length === 1) return distance(p, line[0])
  let best = Infinity
  for (let index = 1; index < line.length; index += 1) {
    best = Math.min(best, projectOnSegment(p, line[index - 1], line[index]).distance)
  }
  return best
}

/** The signed area of a ring, positive when it runs anticlockwise. */
export function ringArea(ring: Point[]): number {
  let twice = 0
  for (let index = 0; index < ring.length; index += 1) {
    const a = ring[index]
    const b = ring[(index + 1) % ring.length]
    twice += a.x * b.y - b.x * a.y
  }
  return twice / 2
}

/** Whether two segments cross (touching at a shared end does not count). */
export function segmentsCross(p1: Point, p2: Point, q1: Point, q2: Point): boolean {
  const cross = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
  const d1 = cross(q1, q2, p1)
  const d2 = cross(q1, q2, p2)
  const d3 = cross(p1, p2, q1)
  const d4 = cross(p1, p2, q2)
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))
}

/** Whether a closed ring crosses itself anywhere. */
export function ringSelfCrosses(ring: Point[]): boolean {
  const n = ring.length
  for (let i = 0; i < n; i += 1) {
    const a1 = ring[i]
    const a2 = ring[(i + 1) % n]
    for (let j = i + 1; j < n; j += 1) {
      // Neighbouring edges share an end, which is not a crossing.
      if (j === i || (j + 1) % n === i || (i + 1) % n === j) continue
      if (segmentsCross(a1, a2, ring[j], ring[(j + 1) % n])) return true
    }
  }
  return false
}
