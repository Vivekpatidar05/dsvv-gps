import * as clipping from 'polygon-clipping'
import type { MultiPolygon, Polygon } from 'polygon-clipping'
import type { CampusGraph } from './campus-graph'
import { toLocal, type LocalProjection } from './particle-filter'
import type { SunPosition } from './sun'

/**
 * polygon-clipping's type declarations list named exports, but the package
 * itself exports one default object. Metro's interop exposes both; Node's
 * (which the tests run under) exposes only the default. Reading through the
 * default when there is one works in both.
 */
type Clipping = { union: (geom: Polygon | MultiPolygon, ...geoms: (Polygon | MultiPolygon)[]) => MultiPolygon }
const clippingModule = clipping as unknown as Partial<Clipping> & { default?: Clipping }
const union = (clippingModule.default?.union ?? clippingModule.union) as Clipping['union']

/**
 * Building shadows on the campus paths.
 *
 * A building is modelled as what it looks like from above — its outline,
 * drawn or copied on the dashboard — raised to its height: a prism with a
 * flat roof. For a prism the shadow is exact, and cheap:
 *
 *   A point on the ground is in a building's shadow when the line from it
 *   towards the sun passes through the building. That line rises at the
 *   sun's elevation, so it clears a roof of height h once it is h / tan(e)
 *   metres out; the point is in shadow exactly when the stretch of ground
 *   between it and h / tan(e) towards the sun crosses the outline.
 *
 * The shadow as a shape, for drawing, is the outline swept that same
 * distance away from the sun — the union of the outline, the outline moved,
 * and the band each wall sweeps between them.
 *
 * Coordinates here are local metres (see particle-filter.ts). Pure, and
 * checked by scripts/test-shade.mjs.
 */

export interface LocalPoint {
  x: number
  y: number
}

export interface BuildingShape {
  id: string
  /** Outline in local metres, first point not repeated. */
  ring: LocalPoint[]
  /** Metres from the ground to the roof. */
  height: number
}

/** Storey height assumed when only a floor count is known. */
export const STOREY_METRES = 3.5
/** Assumed for a building with no height and no floor count: one storey. */
const DEFAULT_HEIGHT = 4

/**
 * Height to use: the measured one when staff entered it; otherwise an
 * estimate from the number of floors — which the dashboard labels as an
 * estimate. A floor count of 0 is read as a single-storey building.
 */
export function buildingHeight(
  heightMetres: number | null | undefined,
  floorCount: number | null | undefined,
): number {
  if (typeof heightMetres === 'number' && heightMetres >= 1 && heightMetres <= 150) {
    return heightMetres
  }
  if (typeof floorCount === 'number' && floorCount >= 1) {
    return floorCount * STOREY_METRES + 0.5
  }
  return DEFAULT_HEIGHT
}

/**
 * The outline stored for a building, checked: three or more [lng, lat]
 * pairs of plausible numbers, with a closing repeat of the first point
 * removed. Anything else is treated as no outline at all.
 */
export function parseOutline(value: unknown): [number, number][] | null {
  if (!Array.isArray(value)) return null
  const ring: [number, number][] = []
  for (const point of value) {
    if (!Array.isArray(point) || point.length < 2) return null
    const [lng, lat] = point
    if (typeof lng !== 'number' || typeof lat !== 'number') return null
    if (!Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      return null
    }
    ring.push([lng, lat])
  }
  if (ring.length > 3) {
    const first = ring[0]
    const last = ring[ring.length - 1]
    if (first[0] === last[0] && first[1] === last[1]) ring.pop()
  }
  return ring.length >= 3 ? ring : null
}

function pointInRing(point: LocalPoint, ring: LocalPoint[]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const a = ring[i]
    const b = ring[j]
    if (
      a.y > point.y !== b.y > point.y &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x
    ) {
      inside = !inside
    }
  }
  return inside
}

/** Whether segments p1–p2 and q1–q2 cross or touch. */
function segmentsMeet(p1: LocalPoint, p2: LocalPoint, q1: LocalPoint, q2: LocalPoint): boolean {
  const cross = (o: LocalPoint, a: LocalPoint, b: LocalPoint) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
  const d1 = cross(q1, q2, p1)
  const d2 = cross(q1, q2, p2)
  const d3 = cross(p1, p2, q1)
  const d4 = cross(p1, p2, q2)
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
    return true
  }
  const onSegment = (o: LocalPoint, a: LocalPoint, b: LocalPoint) =>
    Math.min(o.x, a.x) - 1e-9 <= b.x &&
    b.x <= Math.max(o.x, a.x) + 1e-9 &&
    Math.min(o.y, a.y) - 1e-9 <= b.y &&
    b.y <= Math.max(o.y, a.y) + 1e-9
  return (
    (d1 === 0 && onSegment(q1, q2, p1)) ||
    (d2 === 0 && onSegment(q1, q2, p2)) ||
    (d3 === 0 && onSegment(p1, p2, q1)) ||
    (d4 === 0 && onSegment(p1, p2, q2))
  )
}

/** Unit vector pointing towards the sun on the ground. */
function towardSun(sun: SunPosition): LocalPoint {
  return { x: Math.sin(sun.azimuth * (Math.PI / 180)), y: Math.cos(sun.azimuth * (Math.PI / 180)) }
}

/**
 * Whether a point is out of direct sun. With the sun down, everywhere is.
 * A point inside a building's outline counts as shaded: it is under a roof.
 */
export function isShaded(point: LocalPoint, buildings: BuildingShape[], sun: SunPosition): boolean {
  if (sun.elevation <= 0) return true
  const direction = towardSun(sun)
  const tangent = Math.tan(sun.elevation * (Math.PI / 180))
  for (const building of buildings) {
    if (building.ring.length < 3) continue
    const reach = building.height / tangent
    const end = { x: point.x + direction.x * reach, y: point.y + direction.y * reach }
    if (pointInRing(point, building.ring)) return true
    const ring = building.ring
    for (let index = 0; index < ring.length; index += 1) {
      if (segmentsMeet(point, end, ring[index], ring[(index + 1) % ring.length])) return true
    }
  }
  return false
}

/** Share of the straight stretch a–b that is in direct sun, sampled every `step` metres. */
export function sunShare(
  a: LocalPoint,
  b: LocalPoint,
  buildings: BuildingShape[],
  sun: SunPosition,
  step = 2,
): number {
  if (sun.elevation <= 0) return 0
  const length = Math.hypot(b.x - a.x, b.y - a.y)
  const samples = Math.max(1, Math.ceil(length / step))
  let lit = 0
  for (let index = 0; index < samples; index += 1) {
    const t = (index + 0.5) / samples
    const point = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
    if (!isShaded(point, buildings, sun)) lit += 1
  }
  return lit / samples
}

/** Stored outlines ([lng, lat] rings) as shapes in local metres. */
export function shapesFromOutlines(
  outlines: { id: string; ring: [number, number][]; height: number }[],
  projection: LocalProjection,
): BuildingShape[] {
  return outlines.map((outline) => ({
    id: outline.id,
    height: outline.height,
    ring: outline.ring.map(([longitude, latitude]) => toLocal(projection, latitude, longitude)),
  }))
}

/**
 * The share of each path edge in direct sun right now, for the cool route,
 * computed once per edge on first use. With no outlines entered every edge is
 * in full sun — trees and roofs, marked on the paths themselves, still count.
 */
export function sunShareFunction(
  graph: CampusGraph,
  projection: LocalProjection,
  buildings: BuildingShape[],
  sun: SunPosition,
): (from: number, to: number) => number {
  const cache = new Map<string, number>()
  return (from, to) => {
    if (buildings.length === 0) return 1
    const key = from < to ? `${from}-${to}` : `${to}-${from}`
    const known = cache.get(key)
    if (known !== undefined) return known
    const a = graph.nodes[from].position
    const b = graph.nodes[to].position
    const share = sunShare(
      toLocal(projection, a[1], a[0]),
      toLocal(projection, b[1], b[0]),
      buildings,
      sun,
    )
    cache.set(key, share)
    return share
  }
}

/** The sun must be at least this high for shade to be worth a detour. */
export const SHADE_ELEVATION = 15
/** And the air at least this warm, when the temperature is known. */
export const SHADE_TEMPERATURE = 27

/**
 * Whether a shadier route is worth offering at all. On a winter morning the
 * sun is welcome; in a Haridwar afternoon from spring to autumn it is not.
 * With no temperature to go on, April to October counts as warm.
 */
export function shadeMatters(sun: SunPosition, temperature: number | null, now: Date): boolean {
  if (sun.elevation < SHADE_ELEVATION) return false
  if (temperature !== null) return temperature >= SHADE_TEMPERATURE
  const month = now.getMonth()
  return month >= 3 && month <= 9
}

/**
 * The shadows as shapes, in local metres, overlapping ones merged — so a
 * shadow drawn half-transparent does not look darker where two overlap.
 */
export function shadowShapes(buildings: BuildingShape[], sun: SunPosition): MultiPolygon {
  if (sun.elevation <= 0.5) return []
  const direction = towardSun(sun)
  const tangent = Math.tan(sun.elevation * (Math.PI / 180))
  const pieces: Polygon[] = []
  for (const building of buildings) {
    const ring = building.ring
    if (ring.length < 3) continue
    // Very low sun makes shadows run off the map; 400 m is far beyond campus.
    const reach = Math.min(400, building.height / tangent)
    const dx = -direction.x * reach
    const dy = -direction.y * reach
    const close = (points: [number, number][]): [number, number][] => [...points, points[0]]
    pieces.push([close(ring.map((point) => [point.x, point.y]))])
    pieces.push([close(ring.map((point) => [point.x + dx, point.y + dy]))])
    for (let index = 0; index < ring.length; index += 1) {
      const a = ring[index]
      const b = ring[(index + 1) % ring.length]
      pieces.push([
        close([
          [a.x, a.y],
          [b.x, b.y],
          [b.x + dx, b.y + dy],
          [a.x + dx, a.y + dy],
        ]),
      ])
    }
  }
  if (pieces.length === 0) return []
  try {
    const [first, ...rest] = pieces
    return union(first, ...rest)
  } catch {
    // A degenerate outline (a zero-length wall, a self-crossing ring) can
    // trip the clipper; showing no shadow is better than failing the map.
    return []
  }
}
