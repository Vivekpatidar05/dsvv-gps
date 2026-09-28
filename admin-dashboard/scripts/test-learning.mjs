/**
 * The analytics page reports what Plan My Visit learns with copies of the
 * mobile app's rules. This checks the copies still agree, and that moves are
 * read from raw events by the same rule as next_place_counts().
 *
 *   node scripts/test-learning.mjs
 */
import assert from 'node:assert/strict'
import './ts-hooks.mjs'

const dashboard = await import('../src/lib/learning.ts')
const appLearning = await import('../../mobile-app/src/lib/learning.ts')
const appPlanner = await import('../../mobile-app/src/lib/visit-planner.ts')

let checks = 0
const check = (condition, message) => {
  assert.ok(condition, message)
  checks += 1
}

let seed = 5
const random = () => {
  seed = (seed * 1103515245 + 12345) % 2147483648
  return seed / 2147483648
}

// Hand-set visit times.
for (const kind of ['building', 'spot', 'photo']) {
  for (const category of [null, 'temple', 'heritage', 'garden', 'research', 'academic', 'sports', 'facility', 'admin', 'hostel', 'unknown']) {
    check(
      dashboard.visitMinutesOf({ kind, category }) === appPlanner.visitMinutesOf({ kind, category }),
      `same visit time for ${kind}/${category}`,
    )
  }
}

// Learned stays.
for (let n = 0; n < 300; n += 1) {
  const prior = 1 + Math.floor(random() * 15)
  const dwellCount = Math.floor(random() * 40)
  const stats = {
    views: Math.floor(random() * 100),
    arrivals: Math.floor(random() * 50),
    dwellCount,
    dwellMedian: dwellCount >= 3 ? Math.round(random() * 900) / 10 : null,
  }
  check(
    dashboard.learnedStayMinutes(prior, stats) === appLearning.learnedStayMinutes(prior, stats),
    `same learned stay for ${JSON.stringify(stats)}`,
  )
}

// Where next, and its evaluation.
const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g']
for (let n = 0; n < 60; n += 1) {
  const training = []
  for (let t = 0; t < 25; t += 1) {
    training.push({ from: ids[Math.floor(random() * 7)], to: ids[Math.floor(random() * 7)], count: 1 + Math.floor(random() * 9) })
  }
  const testing = Array.from({ length: 30 }, () => ({ from: ids[Math.floor(random() * 7)], to: ids[Math.floor(random() * 7)] }))
  for (const from of ids) {
    check(
      JSON.stringify(dashboard.nextPlacesFrom(training, from)) === JSON.stringify(appLearning.nextPlacesFrom(training, from)),
      'same next places',
    )
  }
  check(
    JSON.stringify(dashboard.evaluateNextPlace(training, testing)) ===
      JSON.stringify(appLearning.evaluateNextPlace(training, testing)),
    'same evaluation',
  )
}

// Moves from raw events: one visit's views in order, gaps over three hours
// and repeats of the same place left out, dwell events ignored.
{
  const at = (minutes) => new Date(Date.UTC(2026, 8, 1, 10, 0) + minutes * 60_000).toISOString()
  const events = [
    { id: '1', visit_id: 'v1', place_id: 'gate', kind: 'view', happened_at: at(0) },
    { id: '2', visit_id: 'v1', place_id: 'temple', kind: 'arrive', happened_at: at(10) },
    { id: '3', visit_id: 'v1', place_id: 'temple', kind: 'dwell', happened_at: at(20) },
    { id: '4', visit_id: 'v1', place_id: 'temple', kind: 'view', happened_at: at(21) },
    { id: '5', visit_id: 'v1', place_id: 'library', kind: 'view', happened_at: at(30) },
    { id: '6', visit_id: 'v1', place_id: 'hostel', kind: 'view', happened_at: at(30 + 200) },
    { id: '7', visit_id: 'v2', place_id: 'library', kind: 'view', happened_at: at(5) },
    { id: '8', visit_id: 'v2', place_id: 'temple', kind: 'view', happened_at: at(6) },
  ]
  const moves = dashboard.movesFrom(events)
  const pairs = moves.map((move) => `${move.from}>${move.to}`)
  check(pairs.join(' ') === 'library>temple gate>temple temple>library', `moves: ${pairs.join(' ')}`)
  check(dashboard.backtest(moves) === null, 'three moves are too few to test')

  // A visit sent in one batch: one server time for every row, and the app's
  // time-ordered ids to say which came first — listed here out of order.
  const batch = '2026-09-01T10:00:00.123456+00:00'
  const batched = [
    { id: '0191f3a0-0000-7002-8000-000000000000', visit_id: 'v3', place_id: 'garden', kind: 'view', happened_at: batch },
    { id: '0191f3a0-0000-7000-8000-000000000000', visit_id: 'v3', place_id: 'gate', kind: 'view', happened_at: batch },
    { id: '0191f3a0-0000-7001-b000-000000000000', visit_id: 'v3', place_id: 'temple', kind: 'view', happened_at: batch },
  ]
  const batchPairs = dashboard.movesFrom(batched).map((move) => `${move.from}>${move.to}`)
  check(batchPairs.join(' ') === 'gate>temple temple>garden', `one batch reads in id order: ${batchPairs.join(' ')}`)

  // PostgREST trims trailing zeros from the fraction; a whole second has none.
  const seconds = [
    { id: 'b', visit_id: 'v4', place_id: 'later', kind: 'view', happened_at: '2026-09-01T10:00:00.5+00:00' },
    { id: 'a', visit_id: 'v4', place_id: 'first', kind: 'view', happened_at: '2026-09-01T10:00:00+00:00' },
  ]
  const secondPairs = dashboard.movesFrom(seconds).map((move) => `${move.from}>${move.to}`)
  check(secondPairs.join(' ') === 'first>later', `a whole second sorts before half past it: ${secondPairs.join(' ')}`)

  // A structured campus: from each place most visitors go on to one other.
  const places = ['gate', 'temple', 'library', 'garden', 'hall', 'hostel']
  const favourite = { gate: 'temple', temple: 'library', library: 'garden', garden: 'hall', hall: 'hostel', hostel: 'gate' }
  const many = []
  let clock = 0
  for (let visit = 0; visit < 200; visit += 1) {
    let place = places[Math.floor(random() * places.length)]
    for (let step = 0; step < 4; step += 1) {
      clock += 5
      many.push({ id: `${visit}-${step}`, visit_id: `v${visit}`, place_id: place, kind: 'view', happened_at: at(clock) })
      place = random() < 0.7 ? favourite[place] : places[Math.floor(random() * places.length)]
    }
  }
  const evaluation = dashboard.backtest(dashboard.movesFrom(many))
  check(evaluation !== null && evaluation.tested >= 20, 'enough moves to test')
  check(evaluation.modelHitRate > evaluation.baselineHitRate, `model beats popularity (${evaluation.modelHitRate.toFixed(2)} vs ${evaluation.baselineHitRate.toFixed(2)})`)
}

console.log(`all ${checks} learning checks passed`)
