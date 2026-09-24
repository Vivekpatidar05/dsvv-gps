import { frameAround, ringArea, ringSelfCrosses, type LngLat } from './geo'

/**
 * Building outlines: the footprint of a building as a ring of [lng, lat]
 * pairs, first point not repeated — the shape the mobile app raises into
 * the 3D campus and casts shadows from (see buildings.outline in 0007).
 *
 * Pure, and checked by scripts/test-outline.mjs.
 */

export const MIN_OUTLINE_POINTS = 3
/** The database's own limit (buildings_outline_shape). */
export const MAX_OUTLINE_POINTS = 200
/** Smallest footprint worth drawing: a kiosk is about this. */
export const MIN_OUTLINE_SQUARE_METRES = 4
/** Largest a single campus building plausibly covers. */
export const MAX_OUTLINE_SQUARE_METRES = 40_000

/**
 * The outline stored for a building, checked: three or more [lng, lat]
 * pairs of plausible numbers, with a closing repeat of the first point
 * removed. Anything else is treated as no outline at all — the same rule the
 * app applies (mobile-app/src/lib/shade.ts).
 */
export function parseOutline(value: unknown): LngLat[] | null {
  if (!Array.isArray(value)) return null
  const ring: LngLat[] = []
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
  return ring.length >= MIN_OUTLINE_POINTS ? ring : null
}

/** Area of an outline in square metres. */
export function outlineArea(ring: LngLat[]): number {
  if (ring.length < 3) return 0
  const frame = frameAround(ring)
  return Math.abs(ringArea(ring.map(frame.toLocal)))
}

/** What is wrong with an outline, in words, or null when it is fine to save. */
export function outlineProblem(ring: LngLat[]): string | null {
  if (ring.length < MIN_OUTLINE_POINTS) return 'An outline needs at least three corners.'
  if (ring.length > MAX_OUTLINE_POINTS) {
    return `An outline can have at most ${MAX_OUTLINE_POINTS} corners.`
  }
  const frame = frameAround(ring)
  const local = ring.map(frame.toLocal)
  if (ringSelfCrosses(local)) return 'The outline crosses itself. Undo back to where it went wrong.'
  const area = Math.abs(ringArea(local))
  if (area < MIN_OUTLINE_SQUARE_METRES) return 'The outline is too small to be a building.'
  if (area > MAX_OUTLINE_SQUARE_METRES) return 'The outline is far larger than any one building.'
  return null
}

/** Rounded to about a centimetre, which is all the imagery can show. */
export function roundOutline(ring: LngLat[]): LngLat[] {
  return ring.map(([lng, lat]) => [Math.round(lng * 1e7) / 1e7, Math.round(lat * 1e7) / 1e7])
}

/** Storey height assumed when only a floor count is known — the app's rule. */
export const STOREY_METRES = 3.5

/** Height the app will use: the measured one, or an estimate from floors. */
export function estimatedHeight(floorCount: number | null): number {
  return typeof floorCount === 'number' && floorCount >= 1 ? floorCount * STOREY_METRES + 0.5 : 4
}
