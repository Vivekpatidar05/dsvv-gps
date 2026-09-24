import * as clipping from 'polygon-clipping'
import type { MultiPolygon, Polygon } from 'polygon-clipping'
import { frameAround, ringArea, simplify, type LngLat } from './geo'
import { MAX_OUTLINE_POINTS, outlineProblem, roundOutline } from './outline'

/**
 * polygon-clipping's type declarations list named exports, but the package
 * itself exports one default object. Vite's interop exposes both; Node's
 * (which the tests run under) exposes only the default. Reading through the
 * default when there is one works in both — as in the mobile app's shade.ts.
 */
type Clipping = { union: (geom: Polygon | MultiPolygon, ...geoms: (Polygon | MultiPolygon)[]) => MultiPolygon }
const clippingModule = clipping as unknown as Partial<Clipping> & { default?: Clipping }
const union = (clippingModule.default?.union ?? clippingModule.union) as Clipping['union']

/**
 * A building's outline copied from the map's own building data.
 *
 * Mapbox's streets tiles carry building footprints (from OpenStreetMap and
 * Mapbox's own mapping) for much of DSVV. A tile holds only the part of a
 * building inside it, so a building across a tile edge arrives in pieces:
 * they are merged back into one shape first. The outer edge of the largest
 * part is kept — a courtyard's inner edge is not something the app can
 * cast a shadow from — and thinned to the corners that matter.
 *
 * Pure, and checked by scripts/test-outline.mjs.
 */

export type FootprintGeometry =
  | { type: 'Polygon'; coordinates: number[][][] }
  | { type: 'MultiPolygon'; coordinates: number[][][][] }

/** Corners closer to a straight line than this are dropped. */
const THIN_METRES = 0.3

function toPolygon(rings: number[][][]): Polygon {
  return rings.map((ring) => ring.map(([lng, lat]) => [lng, lat] as [number, number]))
}

export function footprintFromGeometries(geometries: FootprintGeometry[]): LngLat[] | null {
  const pieces: Polygon[] = []
  for (const geometry of geometries) {
    if (geometry.type === 'Polygon') pieces.push(toPolygon(geometry.coordinates))
    else for (const polygon of geometry.coordinates) pieces.push(toPolygon(polygon))
  }
  const usable = pieces.filter((polygon) => polygon.length > 0 && polygon[0].length >= 4)
  if (usable.length === 0) return null

  let merged: MultiPolygon
  try {
    const [first, ...rest] = usable
    merged = union(first, ...rest)
  } catch {
    // A degenerate piece can trip the clipper; the biggest single piece will do.
    merged = usable.map((polygon) => polygon)
  }

  const frame = frameAround(merged.flatMap((polygon) => polygon[0] ?? []))
  let best: LngLat[] | null = null
  let bestArea = 0
  for (const polygon of merged) {
    const outer = polygon[0]
    if (!outer || outer.length < 4) continue
    const area = Math.abs(ringArea(outer.map((point) => frame.toLocal(point))))
    if (area > bestArea) {
      bestArea = area
      best = outer
    }
  }
  if (!best) return null

  // Closed ring in, open ring out; thinned so a traced curve keeps its shape
  // without a vertex every few centimetres.
  const local = best.slice(0, -1).map((point) => frame.toLocal(point))
  // A closed ring is thinned as two open lines, split at the vertex farthest
  // from the first, so both of those corners are kept.
  let far = 0
  const reach = (index: number) => Math.hypot(local[index].x - local[0].x, local[index].y - local[0].y)
  for (let index = 1; index < local.length; index += 1) if (reach(index) > reach(far)) far = index

  let tolerance = THIN_METRES
  let ring = local
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const firstHalf = simplify(local.slice(0, far + 1), tolerance)
    const secondHalf = simplify([...local.slice(far), local[0]], tolerance)
    ring = [...firstHalf, ...secondHalf.slice(1, -1)]
    if (ring.length <= MAX_OUTLINE_POINTS) break
    tolerance *= 2
  }
  if (ring.length > MAX_OUTLINE_POINTS) return null
  const rounded = roundOutline(ring.map(frame.toLngLat))
  return outlineProblem(rounded) ? null : rounded
}
