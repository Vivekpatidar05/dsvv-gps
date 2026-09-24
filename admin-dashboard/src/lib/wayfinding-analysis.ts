import { haversineMetres, type LngLat } from './geo'
import { twoProportionTest, wilson, type Interval } from './stats'

/**
 * Where visitors take wrong turns, and whether a sign put up fixed it.
 *
 * The navigation screen reports each junction a guided walk passes and
 * whether the walker took the right branch (wayfinding_events, migration
 * 0007). Postgres totals them per junction, rounded to about a metre; here
 * nearby totals are merged (a path redrawn a metre over moves its junction),
 * each junction's wrong-turn rate is given an honest interval, and a
 * junction is flagged only when even the low end of that interval is above
 * the campus's usual rate — enough walks that it is not chance.
 *
 * Pure, and checked by scripts/test-stats.mjs.
 */

export interface JunctionTotal {
  latitude: number
  longitude: number
  passes: number
  wrong: number
  top_destination: string | null
}

export interface Junction {
  key: string
  position: LngLat
  passes: number
  wrong: number
  interval: Interval
  /** Where most of the wrong-turners were heading. */
  topDestination: string | null
  /** Clearly worse than the campus as a whole. */
  flagged: boolean
}

/** Junction totals this close together are one junction. */
export const MERGE_METRES = 5
/** Fewer passes than this and no junction is flagged, however it looks. */
export const MIN_PASSES = 10

export function mergeJunctions(rows: JunctionTotal[]): {
  position: LngLat
  passes: number
  wrong: number
  topDestination: string | null
}[] {
  const sorted = [...rows].sort((a, b) => b.passes - a.passes)
  const groups: { members: JunctionTotal[]; anchor: LngLat }[] = []
  for (const row of sorted) {
    const position: LngLat = [row.longitude, row.latitude]
    const group = groups.find((candidate) => haversineMetres(candidate.anchor, position) <= MERGE_METRES)
    if (group) group.members.push(row)
    else groups.push({ members: [row], anchor: position })
  }
  return groups.map(({ members }) => {
    const passes = members.reduce((sum, row) => sum + row.passes, 0)
    const wrong = members.reduce((sum, row) => sum + row.wrong, 0)
    const weight = passes || members.length
    const position: LngLat = [
      members.reduce((sum, row) => sum + row.longitude * (passes ? row.passes : 1), 0) / weight,
      members.reduce((sum, row) => sum + row.latitude * (passes ? row.passes : 1), 0) / weight,
    ]
    const worst = [...members].sort((a, b) => b.wrong - a.wrong).find((row) => row.top_destination)
    return { position, passes, wrong, topDestination: worst?.top_destination ?? null }
  })
}

export interface JunctionReport {
  junctions: Junction[]
  passes: number
  wrong: number
  /** Wrong turns per pass across the whole campus. */
  campusRate: number
}

export function analyseJunctions(rows: JunctionTotal[]): JunctionReport {
  const merged = mergeJunctions(rows)
  const passes = merged.reduce((sum, junction) => sum + junction.passes, 0)
  const wrong = merged.reduce((sum, junction) => sum + junction.wrong, 0)
  const campusRate = passes > 0 ? wrong / passes : 0
  const junctions = merged
    .map((junction) => {
      const interval = wilson(junction.wrong, junction.passes)
      return {
        key: `${junction.position[1].toFixed(5)},${junction.position[0].toFixed(5)}`,
        position: junction.position,
        passes: junction.passes,
        wrong: junction.wrong,
        interval,
        topDestination: junction.topDestination,
        flagged: junction.passes >= MIN_PASSES && junction.wrong > 0 && interval.low > campusRate,
      }
    })
    // Worst first: flagged, then by how bad it could plausibly be.
    .sort((a, b) => Number(b.flagged) - Number(a.flagged) || b.interval.low - a.interval.low || b.passes - a.passes)
  return { junctions, passes, wrong, campusRate }
}

/** A sign's effect needs at least this many walks past it before and after. */
export const MIN_PASSES_EACH_SIDE = 20

export type SignVerdict = 'better' | 'worse' | 'no-change' | 'too-early'

export interface SignEffect {
  before: Interval & { passes: number }
  after: Interval & { passes: number }
  p: number
  verdict: SignVerdict
}

/** Wrong turns at a junction before a sign went up, and after. */
export function signEffect(
  before: { passes: number; wrong: number },
  after: { passes: number; wrong: number },
): SignEffect {
  const beforeInterval = { ...wilson(before.wrong, before.passes), passes: before.passes }
  const afterInterval = { ...wilson(after.wrong, after.passes), passes: after.passes }
  if (before.passes < MIN_PASSES_EACH_SIDE || after.passes < MIN_PASSES_EACH_SIDE) {
    return { before: beforeInterval, after: afterInterval, p: 1, verdict: 'too-early' }
  }
  const { p } = twoProportionTest(before.wrong, before.passes, after.wrong, after.passes)
  const verdict: SignVerdict =
    p >= 0.05 ? 'no-change' : afterInterval.rate < beforeInterval.rate ? 'better' : 'worse'
  return { before: beforeInterval, after: afterInterval, p, verdict }
}

/** Totals of the junction rows within `metres` of a point. */
export function totalsNear(
  rows: JunctionTotal[],
  position: LngLat,
  metres = 8,
): { passes: number; wrong: number } {
  let passes = 0
  let wrong = 0
  for (const row of rows) {
    if (haversineMetres([row.longitude, row.latitude], position) <= metres) {
      passes += row.passes
      wrong += row.wrong
    }
  }
  return { passes, wrong }
}
