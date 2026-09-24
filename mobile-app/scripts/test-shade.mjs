/**
 * Checks the pieces behind the cool route, the 3D campus shadows and the
 * photo spots' best light:
 *
 *   - the sun's position against an independent formula (the Astronomical
 *     Almanac's low-precision one, a different derivation from NOAA's) and
 *     against the textbook noon heights at the solstices;
 *   - building shadows: a hand-worked case, the drawn shadow shape agreeing
 *     with the point test everywhere, and a concave (L-shaped) building;
 *   - the Pareto route search against brute force over every simple path;
 *   - when a shadier or drier route is offered, and when it is not.
 *
 *   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/test-shade.mjs
 */
import assert from 'node:assert/strict'
import './ts-hooks.mjs'

const { sunPosition, goldenHours, photoLight } = await import('../src/lib/sun.ts')
const { isShaded, shadowShapes, sunShare, buildingHeight, parseOutline } = await import(
  '../src/lib/shade.ts'
)
const { paretoRoutes, comfortAlternative, TREE_SUN } = await import('../src/lib/cool-route.ts')
const { buildCampusGraph } = await import('../src/lib/campus-graph.ts')

let checks = 0
function ok(condition, message) {
  checks += 1
  assert.ok(condition, message)
}

function generator(seed) {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 2 ** 32
  }
}

// =============================================================================
// The sun
// =============================================================================

/** The Astronomical Almanac's low-precision solar position, without refraction. */
function almanacSun(date, latitude, longitude) {
  const rad = Math.PI / 180
  const n = date.getTime() / 86_400_000 + 2_440_587.5 - 2_451_545
  const L = (280.46 + 0.9856474 * n) % 360
  const g = ((357.528 + 0.9856003 * n) % 360) * rad
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad
  const epsilon = (23.439 - 0.0000004 * n) * rad
  const ra = Math.atan2(Math.cos(epsilon) * Math.sin(lambda), Math.cos(lambda))
  const dec = Math.asin(Math.sin(epsilon) * Math.sin(lambda))
  const gmst = (18.697374558 + 24.06570982441908 * n) % 24
  const hourAngle = ((gmst + longitude / 15) * 15) * rad - ra
  const phi = latitude * rad
  const elevation = Math.asin(
    Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(hourAngle),
  )
  const azimuth = Math.atan2(
    -Math.sin(hourAngle),
    Math.tan(dec) * Math.cos(phi) - Math.sin(phi) * Math.cos(hourAngle),
  )
  return { elevation: elevation / rad, azimuth: ((azimuth / rad) % 360 + 360) % 360 }
}

console.log('Sun position')
{
  const random = generator(5)
  let compared = 0
  let worstElevation = 0
  let worstAzimuth = 0
  for (let index = 0; index < 4000; index += 1) {
    const latitude = -55 + random() * 110
    const longitude = -180 + random() * 360
    const date = new Date(Date.UTC(2015, 0, 1) + random() * 20 * 365 * 86_400_000)
    const reference = almanacSun(date, latitude, longitude)
    // Well above the horizon, where refraction is under 0.07° and azimuth is
    // well defined.
    if (reference.elevation < 15 || reference.elevation > 75) continue
    const ours = sunPosition(date, latitude, longitude)
    compared += 1
    worstElevation = Math.max(worstElevation, Math.abs(ours.elevation - reference.elevation))
    let difference = Math.abs(ours.azimuth - reference.azimuth)
    if (difference > 180) difference = 360 - difference
    worstAzimuth = Math.max(worstAzimuth, difference)
  }
  console.log(
    `  ${compared} daytime positions: worst difference ${worstElevation.toFixed(3)}° in height, ${worstAzimuth.toFixed(3)}° in direction`,
  )
  ok(compared > 500, 'enough daytime samples')
  ok(worstElevation < 0.25, `elevation off by ${worstElevation}°`)
  ok(worstAzimuth < 0.35, `azimuth off by ${worstAzimuth}°`)

  // Solar noon at DSVV (29.998° N): 90 − 29.998 + 23.44 at the June
  // solstice, 90 − 29.998 − 23.44 at the December one.
  const lat = 29.998
  const lng = 78.192
  let juneNoon = 0
  let decemberNoon = 0
  for (let minute = 0; minute < 24 * 60; minute += 1) {
    juneNoon = Math.max(juneNoon, sunPosition(new Date(Date.UTC(2026, 5, 21, 0, minute)), lat, lng).elevation)
    decemberNoon = Math.max(decemberNoon, sunPosition(new Date(Date.UTC(2026, 11, 21, 0, minute)), lat, lng).elevation)
  }
  console.log(`  DSVV noon: June ${juneNoon.toFixed(2)}°, December ${decemberNoon.toFixed(2)}°`)
  ok(Math.abs(juneNoon - 83.44) < 0.15, `June noon ${juneNoon}`)
  ok(Math.abs(decemberNoon - 36.56) < 0.15, `December noon ${decemberNoon}`)

  // Equinox: the sun rises almost due east and sets almost due west.
  const risen = sunPosition(new Date(Date.UTC(2026, 2, 20, 1, 0)), lat, lng)
  ok(risen.azimuth > 80 && risen.azimuth < 100, `equinox morning sun at ${risen.azimuth}°`)

  // Golden hours: two a day in Haridwar, each well under two hours.
  const hours = goldenHours(new Date(2026, 8, 24, 12), lat, lng)
  ok(hours.length === 2, `${hours.length} golden hours`)
  for (const window of hours) {
    const minutes = (window.end - window.start) / 60000
    ok(minutes > 15 && minutes < 90, `a golden hour of ${minutes} min`)
  }

  // A view facing west has the evening sun in it and the morning sun behind.
  const west = photoLight(new Date(2026, 8, 24, 12), lat, lng, 270)
  ok(west[0].sun === 'behind' && west[1].sun === 'facing', JSON.stringify(west.map((light) => light.sun)))
  const unknown = photoLight(new Date(2026, 8, 24, 12), lat, lng, null)
  ok(unknown.every((light) => light.sun === null), 'no recorded direction, no judgement')
}

// =============================================================================
// Shadows
// =============================================================================

function areaOf(multi) {
  let total = 0
  for (const polygon of multi) {
    polygon.forEach((ring, index) => {
      let sum = 0
      for (let i = 0; i < ring.length - 1; i += 1) {
        sum += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1]
      }
      total += (index === 0 ? 1 : -1) * Math.abs(sum / 2)
    })
  }
  return total
}

function insideMulti(multi, x, y) {
  let inside = false
  for (const polygon of multi) {
    let inPolygon = false
    polygon.forEach((ring, ringIndex) => {
      let crossing = false
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
        const [xi, yi] = ring[i]
        const [xj, yj] = ring[j]
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) crossing = !crossing
      }
      if (ringIndex === 0) inPolygon = crossing
      else if (crossing) inPolygon = false
    })
    if (inPolygon) inside = !inside
  }
  return inside
}

function distanceToMultiEdge(multi, x, y) {
  let best = Infinity
  for (const polygon of multi) {
    for (const ring of polygon) {
      for (let i = 0; i < ring.length - 1; i += 1) {
        const [ax, ay] = ring[i]
        const [bx, by] = ring[i + 1]
        const dx = bx - ax
        const dy = by - ay
        const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)))
        best = Math.min(best, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)))
      }
    }
  }
  return best
}

console.log('\nShadows')
{
  const square = {
    id: 'square',
    ring: [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ],
    height: 10,
  }
  // Sun due south at 45°: a 10 m building throws 10 m of shadow north.
  const sun = { azimuth: 180, elevation: 45 }
  ok(isShaded({ x: 5, y: 15 }, [square], sun), '5 m north of the wall is in shadow')
  ok(!isShaded({ x: 5, y: 25 }, [square], sun), '15 m north is in sun')
  ok(!isShaded({ x: 5, y: -5 }, [square], sun), 'the sunny side is in sun')
  ok(isShaded({ x: 5, y: 5 }, [square], sun), 'inside the building counts as shade')
  ok(isShaded({ x: 5, y: 25 }, [square], { azimuth: 180, elevation: -1 }), 'after sunset everything is shaded')

  const shape = shadowShapes([square], sun)
  const area = areaOf(shape)
  ok(Math.abs(area - 200) < 2, `shadow plus footprint covers 200 m², got ${area.toFixed(1)}`)

  const half = sunShare({ x: 5, y: 5 }, { x: 5, y: 35 }, [square], sun, 0.5)
  ok(Math.abs(half - 1 / 2) < 0.05, `a walk from inside to 25 m out is about half in sun, got ${half}`)

  // The drawn shape and the point test must agree everywhere, including for
  // a concave building whose notch the shadow must not simply fill.
  const lShape = {
    id: 'l',
    ring: [
      { x: 30, y: 0 },
      { x: 50, y: 0 },
      { x: 50, y: 8 },
      { x: 38, y: 8 },
      { x: 38, y: 24 },
      { x: 30, y: 24 },
    ],
    height: 7,
  }
  const random = generator(8)
  const suns = [
    { azimuth: 180, elevation: 45 },
    { azimuth: 250, elevation: 25 },
    { azimuth: 95, elevation: 12 },
    { azimuth: 320, elevation: 60 },
  ]
  let tested = 0
  for (const low of suns) {
    const buildings = [square, lShape]
    const shapes = shadowShapes(buildings, low)
    for (let index = 0; index < 1500; index += 1) {
      const x = -40 + random() * 140
      const y = -40 + random() * 110
      if (distanceToMultiEdge(shapes, x, y) < 0.05) continue
      tested += 1
      const drawn = insideMulti(shapes, x, y)
      const tested_ = isShaded({ x, y }, buildings, low)
      ok(drawn === tested_, `sun ${low.azimuth}/${low.elevation}: disagree at ${x.toFixed(2)},${y.toFixed(2)}`)
    }
  }
  console.log(`  drawn shadows agree with the point test at ${tested} random points`)

  ok(buildingHeight(12, 3) === 12, 'a measured height wins')
  ok(buildingHeight(null, 3) === 11, 'three floors: about 11 m')
  ok(buildingHeight(null, 0) === 4, 'a single storey otherwise')
  ok(buildingHeight(0, null) === 4, 'a nonsense height is ignored')

  ok(parseOutline([[78.19, 29.99], [78.191, 29.99], [78.191, 29.991]]).length === 3, 'a triangle parses')
  ok(
    parseOutline([[78.19, 29.99], [78.191, 29.99], [78.191, 29.991], [78.19, 29.99]]).length === 3,
    'a closing repeat of the first point is dropped',
  )
  ok(parseOutline([[78.19, 29.99], [78.191, 29.99]]) === null, 'two points are not an outline')
  ok(parseOutline('nonsense') === null && parseOutline([[1, 'a'], [2, 3], [4, 5]]) === null, 'junk is refused')
  ok(parseOutline([[500, 29.99], [78.191, 29.99], [78.191, 29.991]]) === null, 'impossible coordinates are refused')
}

// =============================================================================
// Pareto routes against brute force
// =============================================================================

/** A small random graph shaped like the campus graph, with a secondary cost per edge. */
function randomGraph(random, count) {
  const nodes = Array.from({ length: count }, (_, id) => ({
    id,
    position: [78.19 + random() * 0.002, 29.99 + random() * 0.002],
  }))
  const adjacency = nodes.map(() => [])
  const secondary = new Map()
  const connect = (a, b) => {
    if (a === b || adjacency[a].some((edge) => edge.to === b)) return
    const metres = 20 + random() * 80
    const cost = random() * metres
    adjacency[a].push({ to: b, metres, isAccessible: true, isLit: true, segment: 0 })
    adjacency[b].push({ to: a, metres, isAccessible: true, isLit: true, segment: 0 })
    secondary.set(`${a}-${b}`, cost)
    secondary.set(`${b}-${a}`, cost)
  }
  for (let index = 1; index < count; index += 1) connect(index, Math.floor(random() * index))
  for (let extra = 0; extra < count; extra += 1) {
    connect(Math.floor(random() * count), Math.floor(random() * count))
  }
  return { graph: { nodes, adjacency, segments: [{ points: [], isAccessible: true, isLit: true }] }, secondary }
}

function bruteForceFront(graph, secondary, start, end) {
  const results = []
  const visited = new Set([start])
  function walk(node, metres, cost) {
    if (node === end) {
      results.push({ metres, secondary: cost })
      return
    }
    for (const edge of graph.adjacency[node]) {
      if (visited.has(edge.to)) continue
      visited.add(edge.to)
      walk(edge.to, metres + edge.metres, cost + secondary.get(`${node}-${edge.to}`))
      visited.delete(edge.to)
    }
  }
  walk(start, 0, 0)
  const front = results.filter(
    (a) =>
      !results.some(
        (b) =>
          b.metres <= a.metres + 1e-9 &&
          b.secondary <= a.secondary + 1e-9 &&
          (b.metres < a.metres - 1e-9 || b.secondary < a.secondary - 1e-9),
      ),
  )
  // Keep one of any exact ties, as the search does.
  const unique = []
  for (const point of front.sort((a, b) => a.metres - b.metres || a.secondary - b.secondary)) {
    if (!unique.some((other) => Math.abs(other.metres - point.metres) < 1e-9 && Math.abs(other.secondary - point.secondary) < 1e-9)) {
      unique.push(point)
    }
  }
  return unique
}

console.log('\nPareto routes')
{
  const random = generator(12)
  let graphs = 0
  let frontPoints = 0
  for (let trial = 0; trial < 300; trial += 1) {
    const count = 3 + Math.floor(random() * 7)
    const { graph, secondary } = randomGraph(random, count)
    const start = 0
    const end = count - 1
    const expected = bruteForceFront(graph, secondary, start, end)
    const found = paretoRoutes(graph, start, end, (from, edge) => secondary.get(`${from}-${edge.to}`), Infinity)
    graphs += 1
    frontPoints += expected.length
    ok(found.length === expected.length, `trial ${trial}: ${found.length} routes found, ${expected.length} expected`)
    found.forEach((route, index) => {
      ok(Math.abs(route.metres - expected[index].metres) < 1e-6, `trial ${trial}: metres differ`)
      ok(Math.abs(route.secondary - expected[index].secondary) < 1e-6, `trial ${trial}: secondary differs`)
      ok(route.nodes[0] === start && route.nodes[route.nodes.length - 1] === end, 'routes run start to end')
      // The route's own totals must add up along its nodes.
      let metres = 0
      let cost = 0
      for (let i = 0; i < route.nodes.length - 1; i += 1) {
        const edge = graph.adjacency[route.nodes[i]].find((candidate) => candidate.to === route.nodes[i + 1])
        metres += edge.metres
        cost += secondary.get(`${route.nodes[i]}-${route.nodes[i + 1]}`)
      }
      ok(Math.abs(metres - route.metres) < 1e-6 && Math.abs(cost - route.secondary) < 1e-6, 'route totals add up')
    })
  }
  console.log(`  matched brute force on ${graphs} random graphs (${frontPoints} Pareto-optimal routes)`)

  // A blocked edge is never used; a length cap is respected.
  const { graph, secondary } = randomGraph(generator(99), 8)
  const capped = paretoRoutes(graph, 0, 7, (from, edge) => secondary.get(`${from}-${edge.to}`), 120)
  ok(capped.every((route) => route.metres <= 120), 'the length cap holds')
  const none = paretoRoutes(graph, 0, 7, () => null, Infinity)
  ok(none.length === 0, 'with every edge blocked there is no route')
}

// =============================================================================
// Offering a shadier or drier route
// =============================================================================

console.log('\nComfort routes')
{
  // Two ways from A to B: a direct 100 m path in the open, and a 120 m path
  // lined with trees.
  const A = [78.19, 29.99]
  const B = [78.19 + 100 / (111_320 * Math.cos((29.99 * Math.PI) / 180)), 29.99]
  const bend = [78.19 + 50 / (111_320 * Math.cos((29.99 * Math.PI) / 180)), 29.99 + 33.2 / 111_320]
  function campus({ treeLined = true, directUnpaved = false, sideSteps = false, sideCovered = false }) {
    return buildCampusGraph([
      { id: 'direct', points: [A, B], isAccessible: true, isLit: true, surface: directUnpaved ? 'unpaved' : 'paved' },
      {
        id: 'side',
        points: [A, bend, B],
        isAccessible: !sideSteps,
        isLit: true,
        isTreeLined: treeLined,
        isCovered: sideCovered,
        surface: 'paved',
      },
    ])
  }
  const from = { latitude: A[1], longitude: A[0] }
  const to = { latitude: B[1], longitude: B[0] }
  const allSun = () => 1

  const shade = comfortAlternative(campus({}), from, to, { requireAccessible: false, sunShare: allSun, raining: false })
  ok(shade && shade.kind === 'shade', 'the tree-lined way is offered in full sun')
  ok(Math.abs(shade.extraMetres - 20) < 1.5, `it is about 20 m longer, got ${shade?.extraMetres}`)
  ok(Math.abs(shade.exposed - TREE_SUN) < 0.01 && shade.shortestExposed === 1, 'and says how much sun each gets')

  ok(
    comfortAlternative(campus({}), from, to, { requireAccessible: false, sunShare: null, raining: false }) === null,
    'at night nothing is offered',
  )
  ok(
    comfortAlternative(campus({ treeLined: false }), from, to, { requireAccessible: false, sunShare: allSun, raining: false }) === null,
    'a longer route in the same sun is not offered',
  )
  ok(
    comfortAlternative(campus({ sideSteps: true }), from, to, { requireAccessible: true, sunShare: allSun, raining: false }) === null,
    'a step-free walker is never offered a route with steps',
  )

  const dry = comfortAlternative(campus({ directUnpaved: true }), from, to, { requireAccessible: false, sunShare: allSun, raining: true })
  ok(dry && dry.kind === 'dry' && dry.avoidsUnpaved, 'in rain, the paved way round is offered over the unpaved short cut')
  const covered = comfortAlternative(campus({ sideCovered: true }), from, to, { requireAccessible: false, sunShare: null, raining: true })
  ok(covered && covered.kind === 'dry' && covered.exposed === 0, 'in rain, a covered walkway is offered')
  ok(
    comfortAlternative(campus({}), from, to, { requireAccessible: false, sunShare: allSun, raining: true }) === null,
    'in rain, a longer route just as open is not offered',
  )
}

console.log(`\nall ${checks} shade checks passed`)
