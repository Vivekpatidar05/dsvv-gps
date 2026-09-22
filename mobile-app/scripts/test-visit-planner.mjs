/**
 * Checks the visit planner against brute force.
 *
 * For small inputs every order of every subset of places is tried, which is
 * slow but cannot be wrong, and the planner's exact solver must match its
 * best score on every one. For larger inputs the heuristic is compared with
 * the exact solver, and how often it finds the optimum is reported — that
 * figure is what justifies using it past EXACT_LIMIT.
 *
 * Run, with Node 23.6 or later (it runs the TypeScript module directly):
 *
 *   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/test-visit-planner.mjs
 *
 * The flag only silences Node remarking that it had to guess the module type.
 */
import assert from 'node:assert/strict'
import {
  EXACT_LIMIT,
  formatClock,
  planVisit,
  simulate,
  solveExact,
  solveHeuristic,
  whyLeftOut,
  windowFor,
} from '../src/lib/visit-planner.ts'

/** Deterministic random numbers, so a failure can be reproduced. */
function generator(seed) {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 2 ** 32
  }
}

/**
 * A random campus: places scattered over 800 m, walked at 81 m a minute
 * (1.35 m/s), some with opening windows and some without.
 */
function randomProblem(random, n) {
  const points = Array.from({ length: n + 1 }, () => [random() * 800, random() * 800])
  const minutes = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) / 81
  const startMinutes = 9 * 60 + Math.floor(random() * 6 * 60)
  const candidates = points.slice(1).map(() => {
    const windowed = random() < 0.4
    const opens = 8 * 60 + Math.floor(random() * 8 * 60)
    return {
      score: 10 + (random() < 0.5 ? 3 : 0),
      visitMinutes: 3 + Math.floor(random() * 8),
      window: windowed ? { opens, closes: opens + 30 + Math.floor(random() * 240) } : null,
    }
  })
  return {
    candidates,
    startMinutes,
    budgetMinutes: [30, 60, 120, 240][Math.floor(random() * 4)],
    fromStart: points.slice(1).map((point) => minutes(points[0], point)),
    between: points.slice(1).map((a) => points.slice(1).map((b) => minutes(a, b))),
  }
}

/** Every order of every subset. Exponential, which is the point. */
function bruteForce(problem) {
  const n = problem.candidates.length
  let best = 0
  const used = new Array(n).fill(false)
  const order = []
  function extend() {
    const stops = simulate(problem, order)
    if (!stops) return
    const score = order.reduce((sum, index) => sum + problem.candidates[index].score, 0)
    if (score > best) best = score
    for (let index = 0; index < n; index += 1) {
      if (used[index]) continue
      used[index] = true
      order.push(index)
      extend()
      order.pop()
      used[index] = false
    }
  }
  extend()
  return best
}

const scoreOf = (problem, order) =>
  order.reduce((sum, index) => sum + problem.candidates[index].score, 0)

let checks = 0

// 1. The exact solver matches brute force on every small campus.
{
  const random = generator(20260923)
  for (let trial = 0; trial < 400; trial += 1) {
    const problem = randomProblem(random, 1 + Math.floor(random() * 7))
    const order = solveExact(problem)
    assert.ok(simulate(problem, order), `trial ${trial}: exact plan breaks a window or the budget`)
    assert.equal(scoreOf(problem, order), bruteForce(problem), `trial ${trial}: exact is not optimal`)
    checks += 1
  }
  console.log('exact solver matches brute force on 400 random campuses of 1-7 places')
}

// 2. The heuristic is always feasible, never beats exact, and is usually equal.
{
  const random = generator(7)
  let equal = 0
  let gapTotal = 0
  const trials = 200
  for (let trial = 0; trial < trials; trial += 1) {
    const problem = randomProblem(random, 8 + Math.floor(random() * 5))
    const exact = scoreOf(problem, solveExact(problem))
    const heuristicOrder = solveHeuristic(problem)
    assert.ok(simulate(problem, heuristicOrder), `trial ${trial}: heuristic plan is infeasible`)
    const heuristic = scoreOf(problem, heuristicOrder)
    assert.ok(heuristic <= exact + 1e-9, `trial ${trial}: heuristic beat the exact solver`)
    if (Math.abs(heuristic - exact) < 1e-9) equal += 1
    else gapTotal += (exact - heuristic) / exact
    checks += 1
  }
  console.log(
    `heuristic: optimal on ${equal} of ${trials} campuses of 8-12 places; ` +
      `average shortfall when not ${equal === trials ? 'n/a' : `${((gapTotal / (trials - equal)) * 100).toFixed(1)}%`}`,
  )
}

// 3. Waiting for a door to open is allowed, and counted.
{
  const problem = {
    candidates: [{ score: 10, visitMinutes: 10, window: { opens: 10 * 60, closes: 17 * 60 } }],
    startMinutes: 9 * 60 + 50,
    budgetMinutes: 60,
    fromStart: [5],
    between: [[0]],
  }
  const plan = planVisit(problem)
  assert.equal(plan.stops.length, 1)
  assert.equal(plan.stops[0].waitMinutes, 5)
  assert.equal(plan.finishes, 10 * 60 + 10)
  checks += 1
}

// 4. A place that shuts before the visit could end is left out.
{
  const problem = {
    candidates: [{ score: 10, visitMinutes: 10, window: { opens: 9 * 60, closes: 17 * 60 } }],
    startMinutes: 16 * 60 + 55,
    budgetMinutes: 60,
    fromStart: [2],
    between: [[0]],
  }
  assert.equal(planVisit(problem).stops.length, 0)
  checks += 1
}

// 4b. The reason given for leaving a place out is the one the visitor can act on.
{
  const shut = { score: 10, visitMinutes: 10, window: { opens: 9 * 60, closes: 17 * 60 } }
  assert.equal(whyLeftOut(shut, 17 * 60, 16 * 60 + 55, 60), 'hours') // arrives as it shuts
  assert.equal(whyLeftOut(shut, 11 * 60 + 55, 11 * 60, 60), 'time') // open, but too far
  const open = { score: 10, visitMinutes: 10, window: null }
  assert.equal(whyLeftOut(open, 11 * 60 + 55, 11 * 60, 60), 'time')
  checks += 3
}

// 5. Nothing to plan, and no time to plan it in.
{
  assert.deepEqual(solveExact({ candidates: [], startMinutes: 600, budgetMinutes: 60, fromStart: [], between: [] }), [])
  const tight = randomProblem(generator(3), 5)
  tight.budgetMinutes = 0
  assert.equal(planVisit(tight).stops.length, 0)
  checks += 2
}

// 6. Opening hours: closed days, missing times, and a span across midnight.
{
  const hours = { opensAt: '09:00:00', closesAt: '17:30:00', closedOn: ['sun'] }
  assert.equal(windowFor(hours, 'sun'), 'closed')
  assert.deepEqual(windowFor(hours, 'mon'), { opens: 540, closes: 1050 })
  assert.equal(windowFor({ opensAt: '09:00', closesAt: null, closedOn: [] }, 'mon'), null)
  assert.deepEqual(windowFor({ opensAt: '20:00', closesAt: '02:00', closedOn: [] }, 'mon'), {
    opens: 1200,
    closes: 1560,
  })
  assert.equal(formatClock(570), '9:30 am')
  assert.equal(formatClock(12 * 60), '12:00 pm')
  assert.equal(formatClock(0), '12:00 am')
  checks += 7
}

// 7. planVisit, which prunes unreachable places first, agrees with the solver
//    it hands off to, and maps its answer back to the caller's indices.
{
  const random = generator(99)
  for (let trial = 0; trial < 200; trial += 1) {
    const problem = randomProblem(random, 1 + Math.floor(random() * 10))
    const plan = planVisit(problem)
    const order = plan.stops.map((stop) => stop.index)
    assert.ok(simulate(problem, order), `trial ${trial}: planVisit returned an infeasible plan`)
    assert.equal(plan.score, scoreOf(problem, solveExact(problem)), `trial ${trial}: pruning lost value`)
    checks += 1
  }
  // Twenty places, but only five within reach of the budget: still exact.
  const wide = randomProblem(generator(5), 20)
  wide.budgetMinutes = 60
  wide.fromStart = wide.fromStart.map((minutes, index) => (index < 5 ? minutes : 90))
  assert.ok(planVisit(wide).optimal, 'pruning should keep a short walk on the exact solver')
  checks += 1
  console.log('planVisit agrees with the exact solver on 200 campuses, and prunes a 20-place one')
}

// 8. The exact solver stays fast at its limit.
{
  const problem = randomProblem(generator(11), EXACT_LIMIT)
  problem.budgetMinutes = 240
  const started = performance.now()
  const plan = planVisit(problem)
  const took = performance.now() - started
  assert.ok(plan.optimal)
  console.log(`exact solver at ${EXACT_LIMIT} places: ${took.toFixed(0)} ms on this machine`)
  checks += 1
}

console.log(`all ${checks} checks passed`)
