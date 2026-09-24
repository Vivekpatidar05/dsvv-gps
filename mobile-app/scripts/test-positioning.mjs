/**
 * Measures step counting and the path-network particle filter on simulated
 * walks, and compares the filter's wrong-turn detection with the rule it
 * replaces (35 m from the route on three GPS fixes in a row).
 *
 * The walker is simulated the way a phone would see one: steps twice a second
 * with a few missed and a few phantom, a compass that wobbles, and GPS that
 * wanders with a slowly drifting bias and occasionally jumps 25 m while still
 * claiming to be accurate. Every run is seeded, so a failure reproduces.
 *
 * Run, with Node 23.6 or later:
 *
 *   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/test-positioning.mjs
 *   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/test-positioning.mjs --live
 *
 * --live repeats the walks on the real campus path network, read from
 * Supabase with the app's own anon key from .env.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import './ts-hooks.mjs'

const { buildCampusGraph, findCampusRoute, nodeDegree } = await import('../src/lib/campus-graph.ts')
const { CompassTrust, GraphParticleFilter, buildFilterGraph, toLocal, fromLocal, bearingOf, angleBetween } =
  await import('../src/lib/particle-filter.ts')
const { RouteWatcher } = await import('../src/lib/route-watch.ts')
const { StepDetector, GRAVITY, DEFAULT_STEP_K } = await import('../src/lib/step-detector.ts')

let checks = 0
function ok(condition, message) {
  checks += 1
  assert.ok(condition, message)
}

/** Deterministic random numbers, so a failure can be reproduced. */
function generator(seed) {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 2 ** 32
  }
}

function gaussianSource(random) {
  return () => {
    let u = 0
    while (u === 0) u = random()
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random())
  }
}

function percentile(values, p) {
  if (values.length === 0) return NaN
  const sorted = [...values].sort((a, b) => a - b)
  const index = Math.min(sorted.length - 1, Math.max(0, Math.round((p / 100) * (sorted.length - 1))))
  return sorted[index]
}

// =============================================================================
// Step detector
// =============================================================================

function simulateAccelerometer(random, { seconds, frequency, amplitude, noise }) {
  const gaussian = gaussianSource(random)
  const samples = []
  let t = 0
  while (t < seconds * 1000) {
    const s = t / 1000
    // A walking bounce is not a pure sine: a sharp heel strike and a softer
    // push-off, hence the second harmonic.
    const bounce =
      amplitude * Math.sin(2 * Math.PI * frequency * s) +
      0.35 * amplitude * Math.sin(4 * Math.PI * frequency * s + 0.8)
    const z = (GRAVITY + bounce + noise * gaussian()) / GRAVITY
    const x = (0.4 * noise * gaussian()) / GRAVITY
    const y = (0.4 * noise * gaussian()) / GRAVITY
    samples.push([t, x, y, z])
    t += 20 + (random() - 0.5) * 6
  }
  return samples
}

function countSteps(samples, detector = new StepDetector()) {
  const steps = []
  for (const [t, x, y, z] of samples) {
    const step = detector.push(t, x, y, z)
    if (step) steps.push(step)
  }
  return steps
}

console.log('Step detector')
{
  const random = generator(7)
  const walks = [
    { label: 'ordinary walk', frequency: 1.8, amplitude: 3.0 },
    { label: 'slow walk', frequency: 1.4, amplitude: 1.4 },
    { label: 'brisk walk', frequency: 2.2, amplitude: 4.5 },
  ]
  for (const walk of walks) {
    const samples = simulateAccelerometer(random, { seconds: 60, noise: 0.25, ...walk })
    const steps = countSteps(samples)
    const expected = 60 * walk.frequency
    const error = Math.abs(steps.length - expected) / expected
    const meanLength = steps.reduce((sum, step) => sum + step.length, 0) / Math.max(1, steps.length)
    console.log(
      `  ${walk.label.padEnd(14)} ${steps.length} steps of ${expected} (${(error * 100).toFixed(1)}% off), mean length ${meanLength.toFixed(2)} m`,
    )
    ok(error <= 0.03, `${walk.label}: counted ${steps.length}, expected ${expected}`)
    ok(meanLength >= 0.45 && meanLength <= 0.9, `${walk.label}: implausible step length ${meanLength}`)
  }

  const still = simulateAccelerometer(random, { seconds: 60, frequency: 1, amplitude: 0, noise: 0.2 })
  const phantom = countSteps(still).length
  console.log(`  standing still  ${phantom} steps in 60 s`)
  ok(phantom === 0, `a phone held still counted ${phantom} steps`)

  // One jolt: the phone knocked against a table.
  const jolt = simulateAccelerometer(random, { seconds: 10, frequency: 1, amplitude: 0, noise: 0.1 })
  for (const sample of jolt) {
    if (sample[0] > 5000 && sample[0] < 5060) sample[3] += 2
  }
  const joltSteps = countSteps(jolt).length
  console.log(`  a single jolt   ${joltSteps} step(s)`)
  ok(joltSteps <= 1, `a single jolt counted ${joltSteps} steps`)

  const detector = new StepDetector()
  detector.calibrate(1.2)
  ok(detector.k > DEFAULT_STEP_K, 'calibrating with a longer GPS distance lengthens steps')
  for (let index = 0; index < 50; index += 1) detector.calibrate(10)
  ok(detector.k <= 0.7 + 1e-9, 'calibration is clamped')
  detector.calibrate(Number.NaN)
  ok(Number.isFinite(detector.k), 'a nonsense ratio is ignored')
}

// =============================================================================
// Campuses
// =============================================================================

const LAT0 = 29.998
const LNG0 = 78.192
const M_PER_LAT = 111_320
const M_PER_LNG = M_PER_LAT * Math.cos((LAT0 * Math.PI) / 180)

function toLngLat(x, y) {
  return [LNG0 + x / M_PER_LNG, LAT0 + y / M_PER_LAT]
}

/**
 * A campus of junctions about 70 m apart on a jittered grid, joined by gently
 * curving paths drawn with a vertex every 10 m — the way an admin traces them.
 */
function syntheticCampus(random) {
  const size = 5
  const spacing = 70
  const junctions = []
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      junctions.push([
        column * spacing + (random() - 0.5) * 24,
        row * spacing + (random() - 0.5) * 24,
      ])
    }
  }
  const pairs = []
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const here = row * size + column
      if (column < size - 1 && random() > 0.12) pairs.push([here, here + 1])
      if (row < size - 1 && random() > 0.12) pairs.push([here, here + size])
      if (column < size - 1 && row < size - 1 && random() < 0.12) pairs.push([here, here + size + 1])
    }
  }
  return pairs.map(([a, b], index) => {
    const [ax, ay] = junctions[a]
    const [bx, by] = junctions[b]
    const length = Math.hypot(bx - ax, by - ay)
    const pieces = Math.max(2, Math.round(length / 10))
    const nx = -(by - ay) / length
    const ny = (bx - ax) / length
    const bend = (random() - 0.5) * 5
    const points = []
    for (let piece = 0; piece <= pieces; piece += 1) {
      const t = piece / pieces
      const offset = bend * Math.sin(Math.PI * t)
      points.push(toLngLat(ax + (bx - ax) * t + nx * offset, ay + (by - ay) * t + ny * offset))
    }
    return { id: `path-${index}`, points, isAccessible: true, isLit: true }
  })
}

async function liveCampus() {
  const env = Object.fromEntries(
    readFileSync(new URL('../.env', import.meta.url), 'utf8')
      .split(/\r?\n/)
      .filter((line) => line.includes('=') && !line.trim().startsWith('#'))
      .map((line) => [line.slice(0, line.indexOf('=')).trim(), line.slice(line.indexOf('=') + 1).trim()]),
  )
  const response = await fetch(
    `${env.EXPO_PUBLIC_SUPABASE_URL}/rest/v1/campus_paths?select=id,points,is_accessible,is_lit`,
    {
      headers: {
        apikey: env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
        Authorization: `Bearer ${env.EXPO_PUBLIC_SUPABASE_ANON_KEY}`,
      },
    },
  )
  if (!response.ok) throw new Error(`campus_paths: ${response.status}`)
  const rows = await response.json()
  return rows
    .filter((row) => Array.isArray(row.points) && row.points.length > 1)
    .map((row) => ({ id: row.id, points: row.points, isAccessible: row.is_accessible, isLit: row.is_lit }))
}

// =============================================================================
// Walks
// =============================================================================

function polylineOf(filterGraph, nodes) {
  const xs = nodes.map((node) => filterGraph.nodeX[node])
  const ys = nodes.map((node) => filterGraph.nodeY[node])
  const cumulative = [0]
  for (let index = 1; index < nodes.length; index += 1) {
    cumulative.push(cumulative[index - 1] + Math.hypot(xs[index] - xs[index - 1], ys[index] - ys[index - 1]))
  }
  return { xs, ys, cumulative, total: cumulative[cumulative.length - 1] }
}

function pointAt(line, distance) {
  const d = Math.min(line.total, Math.max(0, distance))
  let index = 1
  while (index < line.cumulative.length - 1 && line.cumulative[index] < d) index += 1
  const start = line.cumulative[index - 1]
  const span = line.cumulative[index] - start || 1
  const t = (d - start) / span
  return {
    x: line.xs[index - 1] + (line.xs[index] - line.xs[index - 1]) * t,
    y: line.ys[index - 1] + (line.ys[index] - line.ys[index - 1]) * t,
    bearing: bearingOf(line.xs[index] - line.xs[index - 1], line.ys[index] - line.ys[index - 1]),
  }
}

function distanceToLine(line, x, y) {
  let best = Infinity
  for (let index = 0; index < line.xs.length - 1; index += 1) {
    const ax = line.xs[index]
    const ay = line.ys[index]
    const dx = line.xs[index + 1] - ax
    const dy = line.ys[index + 1] - ay
    const lengthSquared = dx * dx + dy * dy
    const t = lengthSquared === 0 ? 0 : Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / lengthSquared))
    best = Math.min(best, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)))
  }
  return best
}

/**
 * The branches at `node` that are a real choice for someone arriving from
 * `previous` and meant to go on to `next`: they leave at least 30° away from
 * both. Two traced lines along one walkway meet at a "junction" whose
 * branches run the same way, and nobody can take the wrong one of those.
 */
function realChoices(campus, previous, node, next) {
  const { graph, filterGraph } = campus
  const bearingTo = (other) =>
    bearingOf(filterGraph.nodeX[other] - filterGraph.nodeX[node], filterGraph.nodeY[other] - filterGraph.nodeY[node])
  const leaving = bearingTo(next)
  const back = bearingTo(previous)
  return [...new Set(graph.adjacency[node].map((edge) => edge.to))].filter(
    (other) =>
      other !== previous &&
      other !== next &&
      angleBetween(bearingTo(other), leaving) >= 30 &&
      angleBetween(bearingTo(other), back) >= 30,
  )
}

/** Picks a route, and for a wrong-turn walk the junction and the branch taken instead. */
function planWalk(campus, random, wrongTurn) {
  const { graph, filterGraph } = campus
  const count = graph.nodes.length
  for (let attempt = 0; attempt < 400; attempt += 1) {
    const from = Math.floor(random() * count)
    const to = Math.floor(random() * count)
    if (from === to) continue
    const start = graph.nodes[from].position
    const end = graph.nodes[to].position
    const route = findCampusRoute(
      graph,
      { latitude: start[1], longitude: start[0] },
      { latitude: end[1], longitude: end[0] },
    )
    if (!route || route.metres < 180) continue
    const line = polylineOf(filterGraph, route.nodes)
    if (!wrongTurn) return { route, truthNodes: route.nodes, turnAt: null, junction: null }

    // A junction well inside the route, with a branch that is not the route.
    const candidates = []
    for (let index = 1; index < route.nodes.length - 1; index += 1) {
      const node = route.nodes[index]
      if (nodeDegree(graph, node) < 3) continue
      if (line.cumulative[index] < 25 || line.total - line.cumulative[index] < 45) continue
      const branches = realChoices(campus, route.nodes[index - 1], node, route.nodes[index + 1])
      if (branches.length > 0) candidates.push({ index, node, branches })
    }
    if (candidates.length === 0) continue
    const choice = candidates[Math.floor(random() * candidates.length)]
    const truthNodes = route.nodes.slice(0, choice.index + 1)
    let previous = choice.node
    let current = choice.branches[Math.floor(random() * choice.branches.length)]
    truthNodes.push(current)
    // Keep walking the wrong way for 80 m, never doubling straight back.
    let walked = 0
    while (walked < 80) {
      const options = [...new Set(graph.adjacency[current].map((edge) => edge.to))].filter(
        (next) => next !== previous,
      )
      const next = options.length > 0 ? options[Math.floor(random() * options.length)] : previous
      walked += Math.hypot(
        filterGraph.nodeX[next] - filterGraph.nodeX[current],
        filterGraph.nodeY[next] - filterGraph.nodeY[current],
      )
      previous = current
      current = next
      truthNodes.push(current)
    }
    return {
      route,
      truthNodes,
      turnAt: line.cumulative[choice.index],
      junction: choice.node,
    }
  }
  return null
}

/**
 * One simulated walk. `compass` is 'hand' (phone held in front), 'pocket'
 * (compass bears no relation to walking) or 'none' (no compass at all).
 */
function simulateWalk(campus, random, { wrongTurn, compass }) {
  const plan = planWalk(campus, random, wrongTurn)
  if (!plan) return null
  const gaussian = gaussianSource(random)
  const { graph, filterGraph } = campus
  const truth = polylineOf(filterGraph, plan.truthNodes)
  const routeLine = polylineOf(filterGraph, plan.route.nodes)

  const filter = new GraphParticleFilter(filterGraph, { particles: 400, random })
  const watcher = new RouteWatcher(filterGraph, graph, plan.route.nodes)
  const judge = new CompassTrust()
  // Held to be looked at: gravity mostly through the screen. In a pocket the
  // phone stands on its edge.
  judge.notePosture(compass === 'pocket' ? 0.05 + 0.1 * random() : 0.75 + 0.2 * random())

  const speed = 1.3
  const cadence = 1.9
  const trueStep = speed / cadence
  const lengthBias = 0.9 + random() * 0.2
  const pocketOffset = random() * 360
  let gpsBiasX = 0
  let gpsBiasY = 0

  const result = {
    /** How far from the route the walker truly got, after the wrong turn. */
    strayed: 0,
    fusedErrors: [],
    rawErrors: [],
    detectedAfter: null,
    baselineAfter: null,
    falseAlarm: false,
    deviationRight: null,
    junctions: [],
  }
  let baselineStrikes = 0
  let nextStep = 0.5 / cadence
  let nextFix = 0.3
  const end = truth.total - 1

  // What the app knows of distance walked: the step lengths it counted.
  let stepSum = 0
  const handle = (estimate) => {
    const outcome = watcher.update(filter, estimate, stepSum)
    result.junctions.push(...outcome.junctions)
    return outcome
  }

  for (let t = 0; t < 1000; ) {
    const stepNext = nextStep <= nextFix
    t = stepNext ? nextStep : nextFix
    const walked = speed * t
    if (walked >= end) break
    const here = pointAt(truth, walked)
    if (plan.turnAt !== null && walked > plan.turnAt) {
      result.strayed = Math.max(result.strayed, distanceToLine(routeLine, here.x, here.y))
    }

    if (stepNext) {
      nextStep += (1 / cadence) * (1 + (random() - 0.5) * 0.1)
      const events = random() < 0.03 ? 0 : random() < 0.02 ? 2 : 1
      let heading = null
      if (compass === 'hand') {
        heading = (here.bearing + 12 * gaussian() + (random() < 0.1 ? 35 * gaussian() : 0) + 360) % 360
      } else if (compass === 'pocket') {
        heading = (pocketOffset + 60 * gaussian() + 360) % 360
      }
      if (heading !== null) judge.noteHeading(heading, t * 1000)
      // The app sets this before every step, exactly so.
      filter.headingTrust = judge.trust
      for (let n = 0; n < events; n += 1) {
        const length = trueStep * lengthBias * (1 + 0.06 * gaussian())
        stepSum += length
        filter.step(length, heading)
      }
      if (events > 0) watcher.noteHeading(heading)
      const estimate = filter.estimate()
      const outcome = handle(estimate)
      if (outcome.offRoute && result.detectedAfter === null && result.falseAlarm === false) {
        if (plan.turnAt === null) result.falseAlarm = true
        else if (walked >= plan.turnAt) {
          result.detectedAfter = walked - plan.turnAt
          const junctionAt = fromLocal(filterGraph.projection, filterGraph.nodeX[plan.junction], filterGraph.nodeY[plan.junction])
          result.deviationRight =
            outcome.deviation !== null &&
            Math.abs(outcome.deviation.latitude - junctionAt.latitude) < 1e-6 &&
            Math.abs(outcome.deviation.longitude - junctionAt.longitude) < 1e-6
        } else result.falseAlarm = true
        if (plan.turnAt !== null) break
      }
    } else {
      nextFix += 1
      gpsBiasX = Math.max(-6, Math.min(6, gpsBiasX + 0.4 * gaussian()))
      gpsBiasY = Math.max(-6, Math.min(6, gpsBiasY + 0.4 * gaussian()))
      let fx = here.x + gpsBiasX + 4 * gaussian()
      let fy = here.y + gpsBiasY + 4 * gaussian()
      if (random() < 0.05) {
        const angle = random() * 2 * Math.PI
        fx += 25 * Math.cos(angle)
        fy += 25 * Math.sin(angle)
      }
      const accuracy = 6 + random() * 6
      judge.noteFix(fx, fy, accuracy, t * 1000)
      filter.fix(fx, fy, accuracy)
      const estimate = filter.estimate()
      if (estimate) {
        result.fusedErrors.push(Math.hypot(estimate.x - here.x, estimate.y - here.y))
        result.rawErrors.push(Math.hypot(fx - here.x, fy - here.y))
      }
      const outcome = handle(estimate)
      if (outcome.offRoute && result.detectedAfter === null && result.falseAlarm === false) {
        if (plan.turnAt === null) result.falseAlarm = true
        else if (walked >= plan.turnAt) {
          result.detectedAfter = walked - plan.turnAt
          const junctionAt = fromLocal(filterGraph.projection, filterGraph.nodeX[plan.junction], filterGraph.nodeY[plan.junction])
          result.deviationRight =
            outcome.deviation !== null &&
            Math.abs(outcome.deviation.latitude - junctionAt.latitude) < 1e-6 &&
            Math.abs(outcome.deviation.longitude - junctionAt.longitude) < 1e-6
        } else result.falseAlarm = true
        if (plan.turnAt !== null) break
      }

      // The rule this replaces: raw fix more than 35 m from the route line on
      // three fixes in a row.
      if (plan.turnAt !== null && result.baselineAfter === null) {
        baselineStrikes = distanceToLine(routeLine, fx, fy) > 35 ? baselineStrikes + 1 : 0
        if (baselineStrikes >= 3 && walked >= plan.turnAt) result.baselineAfter = walked - plan.turnAt
      }
    }
  }

  if (plan.turnAt === null) {
    // Every junction the walker passed with room to spare should be settled
    // correct, and none wrong.
    const routeLineNodes = plan.route.nodes
    let expected = 0
    for (let index = 1; index < routeLineNodes.length - 1; index += 1) {
      if (nodeDegree(graph, routeLineNodes[index]) < 3) continue
      const choices = realChoices(campus, routeLineNodes[index - 1], routeLineNodes[index], routeLineNodes[index + 1])
      if (choices.length === 0) continue
      if (routeLine.cumulative[index] + 8 <= end) expected += 1
    }
    result.expectedJunctions = expected
  }
  return result
}

function runScenario(label, campus, seed, walks, options) {
  const random = generator(seed)
  const outcomes = []
  let attempts = 0
  while (outcomes.length < walks && attempts < walks * 5) {
    attempts += 1
    const outcome = simulateWalk(campus, random, options)
    if (outcome) outcomes.push(outcome)
  }
  const fused = outcomes.flatMap((outcome) => outcome.fusedErrors)
  const raw = outcomes.flatMap((outcome) => outcome.rawErrors)
  const summary = {
    label,
    walks: outcomes.length,
    fusedMedian: percentile(fused, 50),
    fusedP95: percentile(fused, 95),
    rawMedian: percentile(raw, 50),
    rawP95: percentile(raw, 95),
    falseAlarms: outcomes.filter((outcome) => outcome.falseAlarm).length,
  }
  if (options.wrongTurn) {
    // A wrong turn that loops straight back onto the route is not a wrong
    // turn anyone needs telling about: count only walkers who truly strayed
    // more than 15 m from the route.
    const strayed = outcomes.filter((outcome) => outcome.strayed > 15 || outcome.detectedAfter !== null)
    summary.walks = strayed.length
    summary.rejoined = outcomes.length - strayed.length
    const detected = strayed.filter((outcome) => outcome.detectedAfter !== null)
    const baseline = strayed.filter((outcome) => outcome.baselineAfter !== null)
    summary.detected = detected.length
    summary.detectMedian = percentile(detected.map((outcome) => outcome.detectedAfter), 50)
    summary.detectP90 = percentile(detected.map((outcome) => outcome.detectedAfter), 90)
    summary.baselineDetected = baseline.length
    summary.baselineMedian = percentile(baseline.map((outcome) => outcome.baselineAfter), 50)
    summary.deviationRight = detected.filter((outcome) => outcome.deviationRight).length
  } else {
    let settledRight = 0
    let settledWrong = 0
    let expected = 0
    for (const outcome of outcomes) {
      settledRight += outcome.junctions.filter((junction) => junction.correct).length
      settledWrong += outcome.junctions.filter((junction) => !junction.correct).length
      expected += outcome.expectedJunctions
    }
    summary.junctionsExpected = expected
    summary.junctionsRight = settledRight
    summary.junctionsWrong = settledWrong
  }
  return summary
}

function report(summary) {
  const line = [
    `  ${summary.label}: ${summary.walks} walks`,
    `    position error  fused median ${summary.fusedMedian.toFixed(1)} m, 95th ${summary.fusedP95.toFixed(1)} m   |   raw GPS median ${summary.rawMedian.toFixed(1)} m, 95th ${summary.rawP95.toFixed(1)} m`,
  ]
  if (summary.detected !== undefined) {
    line.push(
      `    (${summary.rejoined} walks rejoined the route before straying 15 m and are not counted)`,
      `    wrong turn caught ${summary.detected}/${summary.walks}, median ${summary.detectMedian.toFixed(1)} m past the junction, 90th ${summary.detectP90.toFixed(1)} m; blamed on the right junction ${summary.deviationRight}/${summary.detected}`,
      `    old 35 m rule     caught ${summary.baselineDetected}/${summary.walks}, median ${Number.isFinite(summary.baselineMedian) ? summary.baselineMedian.toFixed(1) : '—'} m past the junction`,
    )
  } else {
    line.push(
      `    false alarms ${summary.falseAlarms}; junctions settled correct ${summary.junctionsRight} of ${summary.junctionsExpected} passed, wrong ${summary.junctionsWrong}`,
    )
  }
  console.log(line.join('\n'))
}

function campusFrom(segments) {
  const graph = buildCampusGraph(segments)
  return { graph, filterGraph: buildFilterGraph(graph) }
}

console.log('\nParticle filter on synthetic campuses')
{
  const campus = campusFrom(syntheticCampus(generator(11)))
  const started = Date.now()

  const correct = runScenario('route followed, phone in hand', campus, 101, 120, { wrongTurn: false, compass: 'hand' })
  report(correct)
  ok(correct.fusedMedian < correct.rawMedian, 'the filter must beat raw GPS')
  ok(correct.fusedP95 < correct.rawP95, 'and its bad moments must be less bad')
  ok(correct.falseAlarms <= Math.ceil(correct.walks * 0.02), `${correct.falseAlarms} false alarms on routes walked correctly`)
  ok(correct.junctionsWrong === 0, 'no junction walked correctly may be recorded as wrong')
  ok(correct.junctionsRight >= correct.junctionsExpected * 0.9, 'junctions passed should be recorded as correct')

  const wrong = runScenario('wrong turn, phone in hand', campus, 202, 120, { wrongTurn: true, compass: 'hand' })
  report(wrong)
  ok(wrong.detected >= wrong.walks * 0.95, `wrong turns caught in only ${wrong.detected}/${wrong.walks} walks`)
  ok(wrong.detectMedian <= 10, `median detection ${wrong.detectMedian} m past the junction`)
  ok(wrong.detectP90 <= 20, `90th percentile detection ${wrong.detectP90} m`)
  ok(wrong.deviationRight >= wrong.detected * 0.9, 'the wrong turn must be blamed on the junction where it happened')
  ok(!(wrong.baselineMedian < 35), 'sanity: the old rule cannot fire before 35 m')

  const pocket = runScenario('wrong turn, phone in a pocket', campus, 303, 60, { wrongTurn: true, compass: 'pocket' })
  report(pocket)
  // Without a compass only GPS can separate two branches, which takes tens of
  // metres; the gain here is catching the wrong turn at all, and sooner than
  // the old rule would have.
  ok(pocket.detected >= pocket.walks * 0.9, `pocket: caught ${pocket.detected}/${pocket.walks}`)
  ok(pocket.detectMedian < 35, `pocket: median detection ${pocket.detectMedian} m`)

  const pocketCorrect = runScenario('route followed, phone in a pocket', campus, 404, 60, { wrongTurn: false, compass: 'pocket' })
  report(pocketCorrect)
  ok(pocketCorrect.falseAlarms <= Math.ceil(pocketCorrect.walks * 0.02), 'pocket: too many false alarms')

  const blind = runScenario('wrong turn, no compass', campus, 505, 60, { wrongTurn: true, compass: 'none' })
  report(blind)
  ok(blind.detected >= blind.walks * 0.9, `no compass: caught ${blind.detected}/${blind.walks}`)
  ok(blind.detectMedian < 35, `no compass: median detection ${blind.detectMedian} m`)

  const blindCorrect = runScenario('route followed, no compass', campus, 606, 60, { wrongTurn: false, compass: 'none' })
  report(blindCorrect)
  ok(blindCorrect.falseAlarms <= Math.ceil(blindCorrect.walks * 0.02), 'no compass: too many false alarms')

  console.log(`  (${((Date.now() - started) / 1000).toFixed(1)} s)`)
}

// A filter must refuse to start where there is no network near the fix.
{
  const campus = campusFrom(syntheticCampus(generator(3)))
  const filter = new GraphParticleFilter(campus.filterGraph, { random: generator(4) })
  ok(!filter.initialise(5000, 5000, 10), 'a fix far from every path must not start the filter')
  ok(filter.estimate() === null, 'an unstarted filter has no estimate')
  filter.step(0.7, 90)
  ok(filter.estimate() === null, 'steps before a fix are ignored')
  ok(filter.initialise(campus.filterGraph.nodeX[0], campus.filterGraph.nodeY[0], 8), 'a fix on a path starts it')
  const estimate = filter.estimate()
  ok(estimate !== null && Math.hypot(estimate.x - campus.filterGraph.nodeX[0], estimate.y - campus.filterGraph.nodeY[0]) < 12, 'and the estimate starts near the fix')
  const back = toLocal(campus.filterGraph.projection, estimate.latitude, estimate.longitude)
  ok(Math.hypot(back.x - estimate.x, back.y - estimate.y) < 0.01, 'local and geographic coordinates round-trip')
}

if (process.argv.includes('--live')) {
  console.log('\nParticle filter on the real DSVV path network')
  const segments = await liveCampus()
  const campus = campusFrom(segments)
  const junctions = campus.graph.nodes.filter((node) => nodeDegree(campus.graph, node.id) >= 3).length
  console.log(`  ${segments.length} paths, ${campus.graph.nodes.length} nodes, ${junctions} junctions`)
  const correct = runScenario('route followed, phone in hand', campus, 707, 60, { wrongTurn: false, compass: 'hand' })
  report(correct)
  ok(correct.fusedMedian < correct.rawMedian, 'live: the filter must beat raw GPS')
  ok(correct.falseAlarms <= Math.ceil(correct.walks * 0.02), `live: ${correct.falseAlarms} false alarms`)
  ok(correct.junctionsWrong === 0, 'live: no correct junction recorded as wrong')
  if (junctions > 0) {
    const wrong = runScenario('wrong turn, phone in hand', campus, 808, 60, { wrongTurn: true, compass: 'hand' })
    report(wrong)
    if (wrong.walks > 0) {
      // DSVV's paths fork at shallower angles than the synthetic grid, so a
      // walker must go further before they are measurably off the route.
      ok(wrong.detected >= wrong.walks * 0.95, `live: caught ${wrong.detected}/${wrong.walks}`)
      ok(wrong.detectMedian <= 15, `live: median detection ${wrong.detectMedian} m`)
      ok(wrong.detectP90 <= 25, `live: 90th percentile detection ${wrong.detectP90} m`)
      ok(wrong.deviationRight >= wrong.detected * 0.9, 'live: blamed on the wrong junction')
    }
  }
}

console.log(`\nall ${checks} checks passed`)
