import type { Place } from './places'

/**
 * Plan My Visit: which places to see, in what order, in the time a visitor has.
 *
 * THE PROBLEM
 *   A visitor gives a time budget and what interests them. Each place worth
 *   seeing has a value, takes a few minutes to see, and may only be open part
 *   of the day; walking between two places takes time. Choose the places and
 *   the order that collect the most value while finishing inside the budget
 *   and reaching every place while it is open.
 *
 *   This is the orienteering problem with time windows. Unlike the travelling
 *   salesman, it does not have to visit everything — choosing what to leave
 *   out is the point — and like the salesman it is NP-hard, so the method
 *   depends on the size of the input.
 *
 * EXACT, UP TO FOURTEEN PLACES
 *   Dynamic programming over subsets, in the style of Held–Karp. The state is
 *   (the set of places visited, the place visited last), and it stores the
 *   earliest moment that state can be finished. Keeping only the earliest is
 *   safe because arriving earlier never hurts: a visitor who is early can
 *   wait for a door to open, so anything reachable from a later moment is
 *   reachable from an earlier one. The answer is the highest-scoring state
 *   that finishes inside the budget, and it is provably the best plan there
 *   is. The campus lists twelve places today, so every plan is exact.
 *
 *   Cost is 2^n × n states, each tried against n next places: 229,376 states
 *   at fourteen, a few milliseconds on a phone.
 *
 * APPROXIMATE, BEYOND THAT
 *   Past fourteen the subset table grows too fast, so a heuristic takes over:
 *   repeatedly insert the place, at the position, that adds the most value
 *   per extra minute, then shorten the route with 2-opt (reverse any stretch
 *   that makes the walk quicker) before the next insertion. It is not
 *   guaranteed optimal, and the result says which method produced it.
 *
 * Everything here is plain arithmetic on the inputs — no React, no network,
 * no device APIs — so it runs offline and can be tested on its own.
 */

// -----------------------------------------------------------------------------
// The model: what a place is worth and how long it takes
// -----------------------------------------------------------------------------

export type Interest = 'spiritual' | 'learning' | 'nature' | 'photo' | 'campus'

export const INTERESTS: readonly Interest[] = [
  'spiritual',
  'learning',
  'nature',
  'photo',
  'campus',
] as const

/** The interests a first-time visitor starts with: everything but campus life. */
export const DEFAULT_INTERESTS: readonly Interest[] = ['spiritual', 'learning', 'nature', 'photo']

/** Which interest a place answers to, from its category. */
export function interestOf(place: Pick<Place, 'kind' | 'category'>): Interest {
  if (place.kind === 'photo') return 'photo'
  switch (place.category) {
    case 'temple':
    case 'heritage':
      return 'spiritual'
    case 'academic':
    case 'research':
      return 'learning'
    case 'garden':
      return 'nature'
    default:
      // Hostels, the mess, offices, sports grounds: part of campus life, and
      // not what a first-time visitor usually comes to see.
      return 'campus'
  }
}

/**
 * Minutes spent at a place, by what kind of place it is.
 *
 * Estimates, not measurements: long enough to step inside a temple or walk a
 * garden, short enough that an office or a hostel is a look from the door.
 * They live here, in one table, so they can be tuned in one place — and
 * replaced by real dwell times once enough visits have been recorded.
 */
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

export function visitMinutesOf(place: Pick<Place, 'kind' | 'category'>): number {
  if (place.kind === 'photo') return PHOTO_SPOT_MINUTES
  return (place.category && VISIT_MINUTES[place.category]) || DEFAULT_VISIT_MINUTES
}

/**
 * What a place is worth to the plan.
 *
 * Mostly, how much there is to take in there — and the visit-time table above
 * is already the app's estimate of that, so a place is worth its minutes. On
 * top of that, a little for every place, because seeing four places is more
 * than seeing one for the same time; and a little for a photograph, because
 * the university has presented that place, which is enough to break a tie.
 *
 * The first version counted every place the same. On the live campus that
 * made a thirty-minute plan skip Mahakal Mandir for three office buildings,
 * five minutes each: counting places rewards quick stops, not a good visit.
 * The planner still never ranks one temple above another; it has no data to.
 */
const PER_PLACE_VALUE = 5
const PHOTOGRAPH_BONUS = 3

export function valueOf(place: Pick<Place, 'kind' | 'category' | 'coverPhoto'>): number {
  return PER_PLACE_VALUE + visitMinutesOf(place) + (place.coverPhoto ? PHOTOGRAPH_BONUS : 0)
}

// -----------------------------------------------------------------------------
// Opening hours
// -----------------------------------------------------------------------------

export interface OpeningHours {
  /** 'HH:MM' or 'HH:MM:SS', as Postgres returns a `time`. */
  opensAt: string | null
  closesAt: string | null
  /** Weekday keys — sun mon tue wed thu fri sat. */
  closedOn: string[]
}

export interface TimeWindow {
  /** Minutes since midnight. `closes` may pass 1440 for a span across midnight. */
  opens: number
  closes: number
}

const WEEKDAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const

export function weekdayKey(date: Date): string {
  return WEEKDAY_KEYS[date.getDay()]
}

/** '09:30:00' → 570. Null for anything unreadable. */
export function minutesOf(time: string | null | undefined): number | null {
  if (!time) return null
  const [hours, minutes] = time.split(':').map(Number)
  if (!Number.isFinite(hours)) return null
  return hours * 60 + (Number.isFinite(minutes) ? minutes : 0)
}

/**
 * When a place can be visited today.
 *
 * `'closed'` when today is one of its closed days; `null` when it has no
 * hours recorded, which the planner treats as open — a garden or a photo spot
 * has no door. Both times are needed for a window: a place that records only
 * an opening time says nothing reliable about when it closes.
 */
export function windowFor(
  hours: OpeningHours | null | undefined,
  today: string,
): TimeWindow | 'closed' | null {
  if (!hours) return null
  if (hours.closedOn.includes(today)) return 'closed'
  const opens = minutesOf(hours.opensAt)
  const closes = minutesOf(hours.closesAt)
  if (opens === null || closes === null) return null
  return { opens, closes: closes > opens ? closes : closes + 24 * 60 }
}

// -----------------------------------------------------------------------------
// The solver
// -----------------------------------------------------------------------------

export interface PlanCandidate {
  score: number
  visitMinutes: number
  window: TimeWindow | null
}

export interface PlanProblem {
  candidates: PlanCandidate[]
  /** Minutes since midnight when the walk begins. */
  startMinutes: number
  budgetMinutes: number
  /** Walking minutes from the starting point to each candidate. */
  fromStart: number[]
  /** Walking minutes between candidates: `between[i][j]`. */
  between: number[][]
}

export interface PlannedStop {
  /** Index into `candidates`. */
  index: number
  /** Walking minutes from the previous stop, or from the start. */
  walkMinutes: number
  arrives: number
  /** Minutes spent waiting for the place to open. */
  waitMinutes: number
  leaves: number
}

export interface Plan {
  stops: PlannedStop[]
  score: number
  /** Minutes since midnight when the last visit ends. */
  finishes: number
  walkMinutes: number
  /** True when the plan is provably the best one; false when the heuristic made it. */
  optimal: boolean
}

/** Largest input solved exactly. 2^14 × 14 states is a few milliseconds. */
export const EXACT_LIMIT = 14

const EPSILON = 1e-9

/** When a visit that reaches a place at `arrival` is over, or Infinity if it cannot happen. */
function leaveTime(candidate: PlanCandidate, arrival: number): number {
  const begins = candidate.window ? Math.max(arrival, candidate.window.opens) : arrival
  const leaves = begins + candidate.visitMinutes
  if (candidate.window && leaves > candidate.window.closes) return Infinity
  return leaves
}

/**
 * Walk a given order and report every stop, or null if the order breaks an
 * opening window or the budget.
 */
export function simulate(problem: PlanProblem, order: number[]): PlannedStop[] | null {
  const limit = problem.startMinutes + problem.budgetMinutes
  const stops: PlannedStop[] = []
  let clock = problem.startMinutes
  let previous = -1

  for (const index of order) {
    const candidate = problem.candidates[index]
    const walkMinutes = previous === -1 ? problem.fromStart[index] : problem.between[previous][index]
    const arrives = clock + walkMinutes
    const leaves = leaveTime(candidate, arrives)
    if (leaves > limit + EPSILON) return null
    const begins = leaves - candidate.visitMinutes
    stops.push({ index, walkMinutes, arrives, waitMinutes: begins - arrives, leaves })
    clock = leaves
    previous = index
  }
  return stops
}

function finishOf(problem: PlanProblem, order: number[]): number {
  const stops = simulate(problem, order)
  if (!stops) return Infinity
  return stops.length === 0 ? problem.startMinutes : stops[stops.length - 1].leaves
}

/** Held–Karp over subsets. Exact; see the note at the top of this file. */
export function solveExact(problem: PlanProblem): number[] {
  const n = problem.candidates.length
  if (n === 0) return []
  if (n > EXACT_LIMIT) throw new Error(`solveExact takes at most ${EXACT_LIMIT} places, got ${n}`)

  const size = 1 << n
  const limit = problem.startMinutes + problem.budgetMinutes
  // finish[mask * n + last]: earliest moment the visit to `last` can end,
  // having visited exactly `mask`. parent holds the stop before `last`.
  const finish = new Float64Array(size * n).fill(Infinity)
  const parent = new Int8Array(size * n).fill(-1)
  const score = new Float64Array(size)
  for (let mask = 1; mask < size; mask += 1) {
    const lowest = mask & -mask
    score[mask] = score[mask ^ lowest] + problem.candidates[31 - Math.clz32(lowest)].score
  }

  for (let index = 0; index < n; index += 1) {
    const leaves = leaveTime(problem.candidates[index], problem.startMinutes + problem.fromStart[index])
    if (leaves <= limit + EPSILON) finish[(1 << index) * n + index] = leaves
  }

  let bestMask = 0
  let bestLast = -1
  let bestScore = 0
  let bestFinish = Infinity

  // Every subset is numerically smaller than any of its supersets, so walking
  // masks upward finishes each state before anything extends it.
  for (let mask = 1; mask < size; mask += 1) {
    for (let last = 0; last < n; last += 1) {
      if ((mask & (1 << last)) === 0) continue
      const at = finish[mask * n + last]
      if (at === Infinity) continue

      const value = score[mask]
      if (
        value > bestScore + EPSILON ||
        (Math.abs(value - bestScore) <= EPSILON && at < bestFinish - EPSILON)
      ) {
        bestMask = mask
        bestLast = last
        bestScore = value
        bestFinish = at
      }

      for (let next = 0; next < n; next += 1) {
        if ((mask & (1 << next)) !== 0) continue
        const leaves = leaveTime(problem.candidates[next], at + problem.between[last][next])
        if (leaves > limit + EPSILON) continue
        const slot = (mask | (1 << next)) * n + next
        if (leaves < finish[slot]) {
          finish[slot] = leaves
          parent[slot] = last
        }
      }
    }
  }

  const order: number[] = []
  let mask = bestMask
  let last = bestLast
  while (last !== -1) {
    order.unshift(last)
    const before = parent[mask * n + last]
    mask ^= 1 << last
    last = before
  }
  return order
}

/** Reverse any stretch of the route that makes it finish sooner. */
function twoOpt(problem: PlanProblem, route: number[]): number[] {
  let best = route
  let bestFinish = finishOf(problem, best)
  let improved = true
  while (improved) {
    improved = false
    for (let from = 0; from < best.length - 1; from += 1) {
      for (let to = from + 1; to < best.length; to += 1) {
        const trial = [
          ...best.slice(0, from),
          ...best.slice(from, to + 1).reverse(),
          ...best.slice(to + 1),
        ]
        const trialFinish = finishOf(problem, trial)
        if (trialFinish < bestFinish - EPSILON) {
          best = trial
          bestFinish = trialFinish
          improved = true
        }
      }
    }
  }
  return best
}

/** Best-ratio insertion with 2-opt. Fast and good, not guaranteed optimal. */
export function solveHeuristic(problem: PlanProblem): number[] {
  let route: number[] = []
  let routeFinish = problem.startMinutes
  const left = new Set(problem.candidates.map((_, index) => index))

  for (;;) {
    let choice: { index: number; position: number; ratio: number } | null = null

    for (const index of left) {
      for (let position = 0; position <= route.length; position += 1) {
        const trial = [...route.slice(0, position), index, ...route.slice(position)]
        const trialFinish = finishOf(problem, trial)
        if (trialFinish === Infinity) continue
        // A place that costs no extra time (it was on the way and open) is
        // still weighed, not divided by zero.
        const ratio = problem.candidates[index].score / Math.max(trialFinish - routeFinish, 0.1)
        if (!choice || ratio > choice.ratio + EPSILON) choice = { index, position, ratio }
      }
    }

    if (!choice) break
    route = [...route.slice(0, choice.position), choice.index, ...route.slice(choice.position)]
    left.delete(choice.index)
    route = twoOpt(problem, route)
    routeFinish = finishOf(problem, route)
  }
  return route
}

/**
 * The plan for a problem, by the best method its size allows.
 *
 * A place that cannot be reached and seen within the budget even as the only
 * stop can never be in any plan, so it is dropped before solving. On a big
 * campus with a short budget that removes most places, which keeps the exact
 * solver in use long after the full list has outgrown it.
 */
export function planVisit(problem: PlanProblem): Plan {
  const limit = problem.startMinutes + problem.budgetMinutes
  const kept = problem.candidates
    .map((candidate, index) => ({ candidate, index }))
    .filter(
      ({ candidate, index }) =>
        leaveTime(candidate, problem.startMinutes + problem.fromStart[index]) <= limit + EPSILON,
    )
    .map(({ index }) => index)

  const reduced: PlanProblem = {
    ...problem,
    candidates: kept.map((index) => problem.candidates[index]),
    fromStart: kept.map((index) => problem.fromStart[index]),
    between: kept.map((from) => kept.map((to) => problem.between[from][to])),
  }
  const optimal = reduced.candidates.length <= EXACT_LIMIT
  const order = (optimal ? solveExact(reduced) : solveHeuristic(reduced)).map(
    (index) => kept[index],
  )
  const stops = simulate(problem, order) ?? []
  return {
    stops,
    score: stops.reduce((sum, stop) => sum + problem.candidates[stop.index].score, 0),
    finishes: stops.length > 0 ? stops[stops.length - 1].leaves : problem.startMinutes,
    walkMinutes: stops.reduce((sum, stop) => sum + stop.walkMinutes, 0),
    optimal,
  }
}

/**
 * Why a place the visitor asked for is not in the plan, for the list of what
 * was left out.
 *
 * `'hours'` when the place could fit on its own if it were open, but its
 * opening window rules it out; `'time'` otherwise — it is too far, or the
 * places chosen ahead of it used the budget. The visitor can act on the
 * difference: more time helps the second, and nothing helps the first today.
 */
export function whyLeftOut(
  candidate: PlanCandidate,
  arrival: number,
  startMinutes: number,
  budgetMinutes: number,
): 'hours' | 'time' {
  const limit = startMinutes + budgetMinutes
  const fitsIfAlwaysOpen = arrival + candidate.visitMinutes <= limit + EPSILON
  const fitsAsItIs = leaveTime(candidate, arrival) <= limit + EPSILON
  return fitsIfAlwaysOpen && !fitsAsItIs ? 'hours' : 'time'
}

/** '10:05 am' from minutes since midnight, in the style the app uses elsewhere. */
export function formatClock(minutes: number): string {
  const total = Math.round(minutes)
  const hours = Math.floor(total / 60) % 24
  const mins = total % 60
  const suffix = hours < 12 ? 'am' : 'pm'
  const display = hours % 12 === 0 ? 12 : hours % 12
  return `${display}:${String(mins).padStart(2, '0')} ${suffix}`
}
