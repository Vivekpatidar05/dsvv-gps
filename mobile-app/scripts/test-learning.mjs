/**
 * Checks what Plan My Visit learns from visits: the walking-pace average,
 * the shrunk stay times, the popularity bonus, "where next", and that the
 * "where next" evaluation actually tells a model with signal from one
 * without.
 *
 *   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/test-learning.mjs
 */
import assert from 'node:assert/strict'
import './ts-hooks.mjs'

const {
  DEFAULT_PACE,
  MAX_POPULARITY_BONUS,
  NO_PACE_RECORD,
  addWalk,
  evaluateNextPlace,
  learnedStayMinutes,
  nextPlacesFrom,
  paceOf,
  popularityBonus,
} = await import('../src/lib/learning.ts')

let checks = 0
function ok(condition, message) {
  checks += 1
  assert.ok(condition, message)
}
const near = (a, b, tolerance = 1e-9) => Math.abs(a - b) <= tolerance

// ---------------------------------------------------------------- pace
ok(paceOf(NO_PACE_RECORD) === DEFAULT_PACE, 'no walks: the standard pace')
ok(addWalk(NO_PACE_RECORD, 30, 60) === NO_PACE_RECORD, 'a 30 m walk says nothing')
ok(addWalk(NO_PACE_RECORD, 100, 20) === NO_PACE_RECORD, 'a 20 s walk says nothing')
ok(addWalk(NO_PACE_RECORD, 500, 100) === NO_PACE_RECORD, '5 m/s is a vehicle, not a walk')
ok(addWalk(NO_PACE_RECORD, 30, 100) === NO_PACE_RECORD, '0.3 m/s is standing about')
{
  const once = addWalk(NO_PACE_RECORD, 60, 60)
  ok(near(paceOf(once), (1.35 * 300 + 60) / 360), 'one slow minute moves the pace a little')
  let record = NO_PACE_RECORD
  for (let index = 0; index < 60; index += 1) record = addWalk(record, 120, 120)
  ok(near(paceOf(record), 1, 0.03), `a long record of 1 m/s walks gives ~1 m/s, got ${paceOf(record)}`)
  ok(record.seconds <= 3600 + 1e-9, 'older walking is forgotten')
  // Old walking fades rather than vanishing (about 3% a walk here), so it
  // takes a good number of brisk walks to carry the pace up to them.
  let fast = record
  for (let index = 0; index < 30; index += 1) fast = addWalk(fast, 160, 100)
  ok(paceOf(fast) > paceOf(record) + 0.2, 'the pace starts following a visitor who speeds up')
  for (let index = 0; index < 90; index += 1) fast = addWalk(fast, 160, 100)
  ok(paceOf(fast) > 1.5, `and catches up with them, got ${paceOf(fast)}`)
}

// ---------------------------------------------------------------- stays
{
  const prior = 10
  ok(learnedStayMinutes(prior, undefined) === prior, 'no stats: the prior')
  ok(
    learnedStayMinutes(prior, { views: 5, arrivals: 2, dwellCount: 2, dwellMedian: null }) === prior,
    'fewer than three stays report no median: the prior',
  )
  ok(
    learnedStayMinutes(prior, { views: 0, arrivals: 3, dwellCount: 3, dwellMedian: 20 }) === 14,
    'three stays of 20 move a prior of 10 to 14',
  )
  ok(
    learnedStayMinutes(prior, { views: 0, arrivals: 30, dwellCount: 30, dwellMedian: 20 }) === 19,
    'thirty stays of 20 move it to 19',
  )
  ok(
    learnedStayMinutes(prior, { views: 0, arrivals: 500, dwellCount: 500, dwellMedian: 240 }) === 60,
    'stays are capped at an hour',
  )
  ok(
    learnedStayMinutes(5, { views: 0, arrivals: 500, dwellCount: 500, dwellMedian: 0.5 }) === 2,
    'and floored at two minutes',
  )
}

// ---------------------------------------------------------------- popularity
{
  const quiet = { views: 0, arrivals: 0, dwellCount: 0, dwellMedian: null }
  const busy = { views: 100, arrivals: 50, dwellCount: 0, dwellMedian: null }
  const middling = { views: 10, arrivals: 5, dwellCount: 0, dwellMedian: null }
  const busiest = 50 + 0.3 * 100
  ok(popularityBonus(quiet, busiest) === 0, 'an unvisited place gets no bonus')
  ok(near(popularityBonus(busy, busiest), MAX_POPULARITY_BONUS), 'the busiest gets the whole bonus')
  const middle = popularityBonus(middling, busiest)
  ok(middle > 0 && middle < MAX_POPULARITY_BONUS, 'others fall between')
  ok(popularityBonus(busy, 0) === 0, 'with nothing learned there is no bonus')
}

// ---------------------------------------------------------------- where next
{
  const transitions = [
    { from: 'A', to: 'B', count: 6 },
    { from: 'A', to: 'C', count: 3 },
    { from: 'A', to: 'D', count: 1 },
    { from: 'B', to: 'A', count: 2 },
  ]
  const next = nextPlacesFrom(transitions, 'A')
  ok(next.map((entry) => entry.id).join() === 'B,C,D', 'commonest first')
  ok(near(next[0].share, 0.6), 'shares are of all moves on from A')
  ok(nextPlacesFrom(transitions, 'A', 1).length === 1, 'limited')
  ok(
    nextPlacesFrom(transitions, 'A', 3, new Set(['B'])).map((entry) => entry.id).join() === 'C,D',
    'excluded places are skipped',
  )
  ok(nextPlacesFrom(transitions, 'Z').length === 0, 'nowhere learned from Z')
  const tie = nextPlacesFrom([
    { from: 'A', to: 'Y', count: 2 },
    { from: 'A', to: 'X', count: 2 },
  ], 'A')
  ok(tie.map((entry) => entry.id).join() === 'X,Y', 'ties break by id, so results are stable')
}

// ---------------------------------------------------------------- evaluation
{
  // A hand-checked case: X is the most visited place overall, but people at
  // B go on to C.
  const training = [
    { from: 'A', to: 'X', count: 4 },
    { from: 'D', to: 'X', count: 4 },
    { from: 'B', to: 'C', count: 2 },
    { from: 'C', to: 'A', count: 1 },
  ]
  const evaluation = evaluateNextPlace(training, [
    { from: 'B', to: 'C' },
    { from: 'A', to: 'X' },
  ], 1)
  ok(evaluation.tested === 2 && evaluation.modelHitRate === 1, 'the model puts both first')
  ok(near(evaluation.baselineHitRate, 0.5), 'popularity alone puts X before C, so misses B -> C')
  ok(near(evaluation.modelMrr, 1) && near(evaluation.baselineMrr, 0.75), 'reciprocal ranks 1 and 0.75')

  // A campus with structure: after each place, one next place is far likelier.
  let seed = 21
  const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
  const places = Array.from({ length: 10 }, (_, index) => `P${index}`)
  function simulate(visits, structured) {
    const moves = []
    for (let visit = 0; visit < visits; visit += 1) {
      let here = places[Math.floor(random() * places.length)]
      for (let step = 0; step < 4; step += 1) {
        const index = places.indexOf(here)
        const next =
          structured && random() < 0.7
            ? places[(index + 1) % places.length]
            : places[Math.floor(random() * places.length)]
        if (next !== here) moves.push({ from: here, to: next })
        here = next
      }
    }
    return moves
  }
  function counts(moves) {
    const map = new Map()
    for (const move of moves) map.set(`${move.from}>${move.to}`, (map.get(`${move.from}>${move.to}`) ?? 0) + 1)
    return [...map.entries()].map(([key, count]) => {
      const [from, to] = key.split('>')
      return { from, to, count }
    })
  }
  const structured = simulate(400, true)
  const split = Math.floor(structured.length * 0.8)
  const result = evaluateNextPlace(counts(structured.slice(0, split)), structured.slice(split))
  console.log(
    `  structured campus: model hit@3 ${(result.modelHitRate * 100).toFixed(0)}% vs popularity ${(result.baselineHitRate * 100).toFixed(0)}%, MRR ${result.modelMrr.toFixed(2)} vs ${result.baselineMrr.toFixed(2)}`,
  )
  ok(result.modelHitRate > result.baselineHitRate + 0.2, 'with real structure the model must clearly win')
  ok(result.modelMrr > result.baselineMrr, 'on reciprocal rank too')

  const noise = simulate(400, false)
  const cut = Math.floor(noise.length * 0.8)
  const random_ = evaluateNextPlace(counts(noise.slice(0, cut)), noise.slice(cut))
  console.log(
    `  random campus:     model hit@3 ${(random_.modelHitRate * 100).toFixed(0)}% vs popularity ${(random_.baselineHitRate * 100).toFixed(0)}%`,
  )
  ok(
    Math.abs(random_.modelHitRate - random_.baselineHitRate) < 0.12,
    'with no structure the model must not pretend to find any',
  )
  ok(evaluateNextPlace([], []).tested === 0, 'nothing to test is reported as such')
}

console.log(`all ${checks} learning checks passed`)
