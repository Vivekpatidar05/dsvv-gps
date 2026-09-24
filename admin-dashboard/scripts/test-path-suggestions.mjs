/**
 * Checks the walk matcher and the path suggestions on a synthetic campus: a
 * square of mapped paths 200 m a side with an unmapped lawn inside it.
 *
 *   node scripts/test-path-suggestions.mjs
 */
import assert from 'node:assert/strict'
import './ts-hooks.mjs'

const geo = await import('../src/lib/geo.ts')
const { buildNetwork, createMatcher } = await import('../src/lib/map-matching.ts')
const { suggestPaths, prepareWalk, MIN_WALKS } = await import('../src/lib/path-suggestions.ts')

let checks = 0
const check = (condition, message) => {
  assert.ok(condition, message)
  checks += 1
}

// Seeded, so a failure can be reproduced.
function random(seed) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rand = random(Number(process.env.SEED ?? 20260924))
const gaussian = () => {
  const u = Math.max(rand(), 1e-12)
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand())
}

const frame = geo.makeFrame([78.1642, 29.9457])
const lngLat = (x, y) => frame.toLngLat({ x, y })

// ---------------------------------------------------------------------------
// geo
// ---------------------------------------------------------------------------
{
  const line = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 50 },
  ]
  const sampled = geo.resample(line, 5)
  check(Math.abs(sampled.length - 31) <= 1, `resample count ${sampled.length}`)
  for (let i = 1; i < sampled.length - 1; i += 1) {
    const gap = geo.distance(sampled[i - 1], sampled[i])
    check(gap <= 5.0001, `resample gap ${gap}`)
  }
  const noisy = Array.from({ length: 50 }, (_, i) => ({ x: i * 2, y: i % 2 === 0 ? 0.3 : -0.3 }))
  check(geo.simplify(noisy, 1).length === 2, 'simplify drops wiggle below tolerance')
  check(
    geo.ringSelfCrosses([
      { x: 0, y: 0 },
      { x: 10, y: 10 },
      { x: 10, y: 0 },
      { x: 0, y: 10 },
    ]),
    'bow-tie crosses itself',
  )
  check(
    !geo.ringSelfCrosses([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ]),
    'square does not cross itself',
  )
  const a = [78.1642, 29.9457]
  const b = frame.toLngLat({ x: 300, y: 400 })
  check(Math.abs(geo.haversineMetres(a, b) - 500) < 0.5, 'haversine agrees with the flat frame')
}

// ---------------------------------------------------------------------------
// The synthetic campus
// ---------------------------------------------------------------------------
const square = [
  { id: 'south', points: [lngLat(0, 0), lngLat(100, 0), lngLat(200, 0)] },
  { id: 'east', points: [lngLat(200, 0), lngLat(200, 100), lngLat(200, 200)] },
  { id: 'north', points: [lngLat(200, 200), lngLat(100, 200), lngLat(0, 200)] },
  { id: 'west', points: [lngLat(0, 200), lngLat(0, 100), lngLat(0, 0)] },
]

/** A phone's view of walking through the waypoints: a fix every ~8 m with GPS error. */
function walk(waypoints, sigma = 5, spacing = 8) {
  const truth = geo.resample(
    waypoints.map(([x, y]) => ({ x, y })),
    spacing,
  )
  return truth.map((p) => lngLat(p.x + gaussian() * sigma, p.y + gaussian() * sigma))
}

let walkId = 0
const makeWalk = (points) => ({
  id: `w${(walkId += 1)}`,
  points,
  recordedAt: `2026-09-${String(10 + (walkId % 10)).padStart(2, '0')}T10:00:00Z`,
})

// ---------------------------------------------------------------------------
// Matching along mapped paths
// ---------------------------------------------------------------------------
{
  const network = buildNetwork(square, frame)
  check(network.nodes.length === 8, `square network has 8 nodes, got ${network.nodes.length}`)
  const match = createMatcher(network)
  let points = 0
  let correct = 0
  let off = 0
  for (let n = 0; n < 40; n += 1) {
    const trace = walk([
      [20, 0],
      [200, 0],
      [200, 180],
    ]).map(frame.toLocal)
    const matched = match(trace)
    trace.forEach((p, i) => {
      points += 1
      const m = matched[i]
      if (m.kind === 'off') {
        off += 1
        return
      }
      // Truth: along the south side until x≈200, then the east side.
      const onSouth = p.y < 100 && network.edges[m.edge].pathId === 'south'
      const onEast = network.edges[m.edge].pathId === 'east'
      if (onSouth || onEast) correct += 1
    })
  }
  check(off / points < 0.01, `under 1% of an on-path walk's fixes are matched OFF (${off} of ${points})`)
  check(correct / points > 0.95, `matched to the right path ${((100 * correct) / points).toFixed(1)}%`)

  // One wild fix 45 m out is a spike, removed before matching — on its own
  // the matcher rightly calls that fix OFF.
  const trace = walk([
    [20, 0],
    [180, 0],
  ]).map(frame.toLocal)
  trace[10] = { x: trace[10].x, y: 45 }
  check(match(trace)[10].kind === 'off', 'the matcher alone calls a wild fix OFF')
  const cleaned = prepareWalk(trace)
  check(
    cleaned.every((p) => Math.abs(p.y) < 25),
    'prepareWalk removes the spike',
  )
  check(match(cleaned).every((m) => m.kind === 'on'), 'after it, the walk stays on the path')

  // Spacing after preparation is the densify step.
  const gaps = cleaned.slice(1).map((p, i) => geo.distance(cleaned[i], p))
  check(Math.max(...gaps) <= 8.001, `prepared walk is evenly sampled (max gap ${Math.max(...gaps).toFixed(2)})`)
}

// ---------------------------------------------------------------------------
// Suggestions
// ---------------------------------------------------------------------------
const alongPaths = () =>
  makeWalk(
    walk([
      [100, 0],
      [200, 0],
      [200, 200],
      [100, 200],
    ]),
  )
const diagonal = () =>
  makeWalk(
    walk([
      [100, 0],
      [0, 0],
      [200, 200],
      [200, 100],
    ]),
  )
const middle = () =>
  makeWalk(
    walk([
      [60, 0],
      [100, 0],
      [100, 200],
      [140, 200],
    ]),
  )

{
  const walks = Array.from({ length: 30 }, alongPaths)
  const report = suggestPaths({ paths: square, walks })
  check(report.suggestions.length === 0, 'walks on mapped paths suggest nothing')
  check(report.walksOffNetwork <= 2, `at most a stray walk or two seems to leave the paths (${report.walksOffNetwork})`)
}

{
  const walks = [diagonal(), diagonal(), diagonal(), ...Array.from({ length: 10 }, alongPaths)]
  const report = suggestPaths({ paths: square, walks })
  check(report.suggestions.length === 1, `one suggestion for the lawn diagonal, got ${report.suggestions.length}`)
  const [suggestion] = report.suggestions
  check(suggestion.walks === 3, `three walks behind it, got ${suggestion.walks}`)
  check(suggestion.joinsAtStart && suggestion.joinsAtEnd, 'it meets the mapped paths at both ends')
  const truth = [
    { x: 0, y: 0 },
    { x: 200, y: 200 },
  ]
  const local = suggestion.points.map(frame.toLocal)
  const mean = local.reduce((sum, p) => sum + geo.distanceToLine(p, truth), 0) / local.length
  check(mean < 6, `suggested line follows the diagonal (mean ${mean.toFixed(1)} m)`)
  check(suggestion.metres > 260 && suggestion.metres < 310, `diagonal length ${suggestion.metres.toFixed(0)} m`)
  // Near its ends a shortcut meets the paths wherever walkers cut the corner,
  // a few metres either side of the corner itself; in between it must hold
  // to the line walked.
  const interior = local.filter(
    (p) => geo.distance(p, truth[0]) > 30 && geo.distance(p, truth[1]) > 30,
  )
  const worst = Math.max(...interior.map((p) => geo.distanceToLine(p, truth)))
  check(worst < 12, `and never strays far from it (worst ${worst.toFixed(1)} m)`)
  const [first, last] = [local[0], local[local.length - 1]]
  const ends = [geo.distance(first, truth[0]), geo.distance(last, truth[1])]
  const swapped = [geo.distance(first, truth[1]), geo.distance(last, truth[0])]
  check(
    Math.max(...ends) < 20 || Math.max(...swapped) < 20,
    `its ends are near the corners it joins (${ends.map((d) => d.toFixed(1)).join(', ')})`,
  )

  const dismissedReport = suggestPaths({ paths: square, walks, dismissed: [suggestion.points] })
  check(dismissedReport.suggestions.length === 0, 'a dismissed suggestion is not offered again')

  const published = suggestPaths({
    paths: [...square, { id: 'new', points: suggestion.points }],
    walks,
  })
  check(published.suggestions.length === 0, 'once published, the same walks match it')
}

{
  const report = suggestPaths({ paths: square, walks: [diagonal()] })
  check(MIN_WALKS === 2 && report.suggestions.length === 0, 'one walk alone is not a path')
}

{
  const walks = [diagonal(), diagonal(), middle(), middle(), middle()]
  const report = suggestPaths({ paths: square, walks })
  check(report.suggestions.length === 2, `two crossing shortcuts stay separate, got ${report.suggestions.length}`)
  check(report.suggestions[0].walks === 3, 'the busier way comes first')

  const building = [lngLat(80, 60), lngLat(120, 60), lngLat(120, 140), lngLat(80, 140)]
  const indoors = suggestPaths({ paths: square, walks: [middle(), middle(), middle()], outlines: [building] })
  check(indoors.suggestions.length === 1, 'a way mostly outside a building is still offered')
  const bigBuilding = [lngLat(70, 10), lngLat(130, 10), lngLat(130, 190), lngLat(70, 190)]
  const through = suggestPaths({ paths: square, walks: [middle(), middle()], outlines: [bigBuilding] })
  check(through.suggestions.length === 0, 'a walk through a building is not a path')
}

{
  // The phone thins a walk to the points that keep its shape: a straight
  // crossing arrives as its two ends, both on mapped paths.
  const thinned = () =>
    makeWalk([lngLat(100, 0), lngLat(0, 0), lngLat(200, 200), lngLat(200, 100)])
  const report = suggestPaths({ paths: square, walks: [thinned(), thinned()] })
  check(report.suggestions.length === 1, 'a thinned straight crossing is still found')
}

{
  // No paths mapped at all: the busiest ways are offered from scratch.
  const walks = [diagonal(), diagonal()]
  const report = suggestPaths({ paths: [], walks })
  check(report.suggestions.length === 1, 'with no paths, repeated walks become one suggestion')
  check(!report.suggestions[0].joinsAtStart, 'and it cannot meet a path that does not exist')
}

console.log(`all ${checks} path-suggestion checks passed`)
