/**
 * What Plan My Visit learns from real visits — the parts the dashboard shows.
 *
 * Copied from the mobile app (mobile-app/src/lib/visit-planner.ts for the
 * hand-set visit times, mobile-app/src/lib/learning.ts for the rest) so the
 * analytics page reports exactly what visitors' planners use.
 * scripts/test-learning.mjs checks the copies agree; change them together.
 *
 * Pure.
 */

// ---------------------------------------------------------------------------
// Hand-set visit times (visit-planner.ts)
// ---------------------------------------------------------------------------

const VISIT_MINUTES: Record<string, number> = {
  temple: 10,
  heritage: 10,
  garden: 10,
  research: 8,
  academic: 5,
  sports: 5,
  facility: 4,
  admin: 3,
  hostel: 3,
}
const PHOTO_SPOT_MINUTES = 5
const DEFAULT_VISIT_MINUTES = 5

export function visitMinutesOf(place: { kind: 'building' | 'spot' | 'photo'; category: string | null }): number {
  if (place.kind === 'photo') return PHOTO_SPOT_MINUTES
  return (place.category && VISIT_MINUTES[place.category]) || DEFAULT_VISIT_MINUTES
}

// ---------------------------------------------------------------------------
// Time at a place (learning.ts)
// ---------------------------------------------------------------------------

export interface PlaceStats {
  views: number
  arrivals: number
  dwellCount: number
  /** Median minutes stayed; null until three stays have been recorded. */
  dwellMedian: number | null
}

/** Stays whose weight equals the hand-set figure's. */
const SHRINK_STAYS = 5
const MIN_STAY = 2
const MAX_STAY = 60

/** Minutes a visit to a place takes: the hand-set figure, moved towards real stays. */
export function learnedStayMinutes(prior: number, stats: PlaceStats | undefined): number {
  if (!stats || stats.dwellMedian === null || stats.dwellCount <= 0) return prior
  const n = stats.dwellCount
  const blended = (n * stats.dwellMedian + SHRINK_STAYS * prior) / (n + SHRINK_STAYS)
  return Math.min(MAX_STAY, Math.max(MIN_STAY, Math.round(blended)))
}

// ---------------------------------------------------------------------------
// Where next (learning.ts)
// ---------------------------------------------------------------------------

export interface Transition {
  from: string
  to: string
  count: number
}

export interface NextPlace {
  id: string
  count: number
  share: number
}

export function nextPlacesFrom(
  transitions: Transition[],
  from: string,
  limit = 3,
  exclude: ReadonlySet<string> = new Set(),
): NextPlace[] {
  const onward = transitions.filter((transition) => transition.from === from && transition.count > 0)
  const total = onward.reduce((sum, transition) => sum + transition.count, 0)
  if (total === 0) return []
  return onward
    .filter((transition) => transition.to !== from && !exclude.has(transition.to))
    .sort((a, b) => b.count - a.count || a.to.localeCompare(b.to))
    .slice(0, limit)
    .map((transition) => ({ id: transition.to, count: transition.count, share: transition.count / total }))
}

export interface Evaluation {
  tested: number
  modelHitRate: number
  baselineHitRate: number
  modelMrr: number
  baselineMrr: number
}

export function evaluateNextPlace(
  training: Transition[],
  testing: { from: string; to: string }[],
  k = 3,
): Evaluation {
  const popularity = new Map<string, number>()
  for (const transition of training) {
    popularity.set(transition.to, (popularity.get(transition.to) ?? 0) + transition.count)
  }
  const baselineRanking = [...popularity.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([id]) => id)

  let modelHits = 0
  let baselineHits = 0
  let modelReciprocal = 0
  let baselineReciprocal = 0

  for (const move of testing) {
    const model = nextPlacesFrom(training, move.from, Number.MAX_SAFE_INTEGER).map((next) => next.id)
    const modelRanking = [
      ...model,
      ...baselineRanking.filter((id) => id !== move.from && !model.includes(id)),
    ]
    const baseline = baselineRanking.filter((id) => id !== move.from)

    const modelRank = modelRanking.indexOf(move.to)
    const baselineRank = baseline.indexOf(move.to)
    if (modelRank !== -1 && modelRank < k) modelHits += 1
    if (baselineRank !== -1 && baselineRank < k) baselineHits += 1
    if (modelRank !== -1) modelReciprocal += 1 / (modelRank + 1)
    if (baselineRank !== -1) baselineReciprocal += 1 / (baselineRank + 1)
  }

  const tested = testing.length
  return {
    tested,
    modelHitRate: tested > 0 ? modelHits / tested : 0,
    baselineHitRate: tested > 0 ? baselineHits / tested : 0,
    modelMrr: tested > 0 ? modelReciprocal / tested : 0,
    baselineMrr: tested > 0 ? baselineReciprocal / tested : 0,
  }
}

// ---------------------------------------------------------------------------
// From raw events to moves — the same rule as next_place_counts() in 0007
// ---------------------------------------------------------------------------

export interface PlaceEventInput {
  id: string
  visit_id: string
  place_id: string
  kind: 'view' | 'arrive' | 'dwell'
  happened_at: string
}

export interface Move {
  from: string
  to: string
  at: number
}

/** Consecutive places within one visit, at most three hours apart. */
const MOVE_GAP_MS = 3 * 3_600_000

function byCodePoint(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

export function movesFrom(events: PlaceEventInput[]): Move[] {
  const byVisit = new Map<string, PlaceEventInput[]>()
  for (const event of events) {
    if (event.kind !== 'view' && event.kind !== 'arrive') continue
    const list = byVisit.get(event.visit_id)
    if (list) list.push(event)
    else byVisit.set(event.visit_id, [event])
  }
  const moves: Move[] = []
  for (const list of byVisit.values()) {
    // Postgres's order, which next_place_counts() uses: by time, then by id
    // byte for byte. A batch the app sent together shares one server time;
    // its ids (time-ordered, see the app's outbox.ts) keep it in order. Plain
    // code-point comparison, not localeCompare: collation ranks "." before
    // "+", which would put 10:00:00.5+00:00 before 10:00:00+00:00.
    list.sort((a, b) => byCodePoint(a.happened_at, b.happened_at) || byCodePoint(a.id, b.id))
    for (let index = 1; index < list.length; index += 1) {
      const from = list[index - 1]
      const to = list[index]
      if (from.place_id === to.place_id) continue
      const at = Date.parse(to.happened_at)
      if (at - Date.parse(from.happened_at) > MOVE_GAP_MS) continue
      moves.push({ from: from.place_id, to: to.place_id, at })
    }
  }
  return moves.sort((a, b) => a.at - b.at)
}

/** Fewer held-out moves than this, and the test says nothing. */
export const MIN_TEST_MOVES = 20

/**
 * Tests "where next" as it would have performed: built from the older 80%
 * of moves, asked to predict the newest 20% — never tested on what it was
 * built from. Null until there are enough moves for the answer to mean
 * something.
 */
export function backtest(moves: Move[]): Evaluation | null {
  const cut = Math.floor(moves.length * 0.8)
  const testing = moves.slice(cut)
  if (testing.length < MIN_TEST_MOVES) return null
  const counts = new Map<string, Transition>()
  for (const move of moves.slice(0, cut)) {
    const key = `${move.from}>${move.to}`
    const existing = counts.get(key)
    if (existing) existing.count += 1
    else counts.set(key, { from: move.from, to: move.to, count: 1 })
  }
  return evaluateNextPlace([...counts.values()], testing)
}
