/**
 * What the app learns from real visits, and how it uses it.
 *
 * Plan My Visit began with numbers set by hand: how long a visit to a temple
 * or a hostel takes, what each place is worth, and a walking pace of
 * 1.35 m/s for everyone. Each is replaced here by what visitors actually do,
 * in a way that is careful about small numbers:
 *
 *   WALKING PACE    each visitor's own, measured on their phone during
 *                   guided walks and never sent anywhere. A Bayesian average
 *                   with the standard 1.35 m/s as its prior, worth five
 *                   minutes of walking — so one hurried walk moves it a
 *                   little and an afternoon of walks moves it a lot.
 *
 *   TIME AT A PLACE the typical stay, from anonymous arrive-and-leave times
 *                   (see migration 0007). Shrunk towards the hand-set figure
 *                   in proportion to how few stays stand behind it: with 3
 *                   stays the prior still carries most of the weight, with
 *                   30 the evidence does.
 *
 *   WORTH           how often a place is actually visited, as a small bonus
 *                   on top of the hand-set worth — enough to break ties
 *                   towards the places people go to, never enough to make an
 *                   empty hall outrank the temple.
 *
 *   WHERE NEXT      "people who saw this went next to…": the commonest
 *                   next places within a visit, as a share of all moves
 *                   onward from here — a first-order Markov chain.
 *
 * Pure functions, no React Native, checked by scripts/test-learning.mjs.
 */

// ---------------------------------------------------------------------------
// Walking pace
// ---------------------------------------------------------------------------

/** The usual average walking pace, m/s, used until a visitor's own is known. */
export const DEFAULT_PACE = 1.35
/** The prior is worth this many seconds of observed walking. */
const PRIOR_SECONDS = 300
/** Older walking is forgotten proportionally past this, so pace can change. */
const MEMORY_SECONDS = 3600
const MIN_PACE = 0.6
const MAX_PACE = 2.0

export interface PaceRecord {
  /** Metres walked in guided walks, and seconds spent walking them. */
  metres: number
  seconds: number
}

export const NO_PACE_RECORD: PaceRecord = { metres: 0, seconds: 0 }

/** The visitor's pace: the prior, moved towards what they have walked. */
export function paceOf(record: PaceRecord): number {
  const pace =
    (DEFAULT_PACE * PRIOR_SECONDS + Math.max(0, record.metres)) /
    (PRIOR_SECONDS + Math.max(0, record.seconds))
  return Math.min(MAX_PACE, Math.max(MIN_PACE, pace))
}

/**
 * Adds one guided walk. Walks too short to say anything, or at speeds no
 * one walks (the phone was in a vehicle, or the count went wrong), are
 * ignored and the record returned unchanged.
 */
export function addWalk(record: PaceRecord, metres: number, seconds: number): PaceRecord {
  if (!(seconds >= 45) || !(metres >= 40)) return record
  const speed = metres / seconds
  if (speed < 0.4 || speed > 2.2) return record
  let next = { metres: record.metres + metres, seconds: record.seconds + seconds }
  if (next.seconds > MEMORY_SECONDS) {
    const keep = MEMORY_SECONDS / next.seconds
    next = { metres: next.metres * keep, seconds: MEMORY_SECONDS }
  }
  return next
}

// ---------------------------------------------------------------------------
// Places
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

/** How much a place is visited: arrivals count fully, a look at its page a little. */
export function popularityOf(stats: PlaceStats | undefined): number {
  if (!stats) return 0
  return stats.arrivals + 0.3 * stats.views
}

/** Largest bonus popularity can add to a place's worth. */
export const MAX_POPULARITY_BONUS = 4

/** A bonus from 0 to MAX_POPULARITY_BONUS, on a log scale against the busiest place. */
export function popularityBonus(stats: PlaceStats | undefined, busiest: number): number {
  const popularity = popularityOf(stats)
  if (popularity <= 0 || busiest <= 0) return 0
  return (MAX_POPULARITY_BONUS * Math.log1p(popularity)) / Math.log1p(busiest)
}

// ---------------------------------------------------------------------------
// Where next
// ---------------------------------------------------------------------------

export interface Transition {
  from: string
  to: string
  count: number
}

export interface NextPlace {
  id: string
  count: number
  /** Share of all recorded moves on from the place, 0–1. */
  share: number
}

/** Places people went to next from `from`, commonest first. */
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

// ---------------------------------------------------------------------------
// Measuring it
// ---------------------------------------------------------------------------

/**
 * How well "where next" predicts, on moves it was not built from.
 *
 * For each held-out move from A to B, the model ranks every place by how
 * often it followed A in the training moves; the baseline ranks them by how
 * often they were visited at all. Hit rate at 3 is the share of moves where
 * B was in the top three; mean reciprocal rank rewards putting it first.
 * A model that does not beat the baseline is not worth showing.
 */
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
    // Places the model has no evidence for follow in popularity order, so
    // the model is never worse off than the baseline merely for silence.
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
