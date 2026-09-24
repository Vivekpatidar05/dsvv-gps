/**
 * Checks indoor directions on a made-up three-floor building: routes by
 * stairs and by lift, step-free routes that must use the lift, rooms joined
 * halfway along a corridor, unreachable rooms, and floor counting from air
 * pressure.
 *
 *   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/test-indoor.mjs
 */
import assert from 'node:assert/strict'
import './ts-hooks.mjs'

const { buildIndoorGraph, entranceDistances, findIndoorRoute, floorsOf, FloorTracker } = await import(
  '../src/lib/indoor.ts'
)

let checks = 0
function ok(condition, message) {
  checks += 1
  assert.ok(condition, message)
}

const lat0 = 29.998
const lng0 = 78.192
const M_PER_LAT = 111_320
const M_PER_LNG = M_PER_LAT * Math.cos((lat0 * Math.PI) / 180)
const at = (x, y) => [lng0 + x / M_PER_LNG, lat0 + y / M_PER_LAT]
const point = (x, y) => ({ latitude: lat0 + y / M_PER_LAT, longitude: lng0 + x / M_PER_LNG })

/**
 * A 60 m long building. Every floor has one corridor along y = 0. The
 * entrance is at the west end, stairs at the east end, a lift in the
 * middle; stairs and lift serve floors 0 to 2. Room 204 is on floor 2 near
 * the west end, 3 m off the corridor.
 */
function building({ withLift = true, floor2Corridor = true } = {}) {
  const corridors = [0, 1, 2]
    .filter((floor) => floor !== 2 || floor2Corridor)
    .map((floor) => ({
      id: `corridor-${floor}`,
      buildingId: 'b',
      floor,
      points: [at(0, 0), at(60, 0)],
      isAccessible: true,
    }))
  const places = [
    { id: 'entrance', buildingId: 'b', kind: 'entrance', name: null, nameHi: null, floor: 0, topFloor: null, ...point(-2, 0), isAccessible: true },
    { id: 'stairs', buildingId: 'b', kind: 'stairs', name: null, nameHi: null, floor: 0, topFloor: 2, ...point(60, 1), isAccessible: false },
    { id: 'room-204', buildingId: 'b', kind: 'room', name: 'Room 204', nameHi: null, floor: 2, topFloor: null, ...point(10, 3), isAccessible: true },
    { id: 'room-101', buildingId: 'b', kind: 'room', name: 'Room 101', nameHi: null, floor: 1, topFloor: null, ...point(30, -3), isAccessible: true },
    { id: 'office-001', buildingId: 'b', kind: 'office', name: 'Office', nameHi: null, floor: 0, topFloor: null, ...point(40, 4), isAccessible: true },
  ]
  if (withLift) {
    places.push({ id: 'lift', buildingId: 'b', kind: 'lift', name: null, nameHi: null, floor: 0, topFloor: 2, ...point(30, 2), isAccessible: true })
  }
  return { buildingId: 'b', plans: [], corridors, places }
}

// Floors
ok(floorsOf(building()).join() === '0,1,2', 'floors 0 to 2')

// A room on the same floor, halfway along: the corridor is split next to it.
{
  const indoor = building()
  const graph = buildIndoorGraph(indoor)
  const route = findIndoorRoute(graph, 'entrance', 'office-001')
  ok(route !== null, 'the ground-floor office is reachable')
  ok(route.legs.length === 1 && route.changes.length === 0, 'without changing floor')
  // 2 m to the corridor end, 40 m along it, 4 m to the door.
  ok(Math.abs(route.metres - 46) < 0.5, `about 46 m, got ${route.metres}`)
}

// Floor 2 by the lift or the stairs, whichever is shorter; two floors are one change.
{
  const indoor = building()
  const graph = buildIndoorGraph(indoor)
  const route = findIndoorRoute(graph, 'entrance', 'room-204')
  ok(route !== null, 'room 204 is reachable')
  ok(route.legs.map((leg) => leg.floor).join() === '0,2', `legs on floors 0 and 2, got ${route.legs.map((leg) => leg.floor)}`)
  ok(route.changes.length === 1 && route.changes[0].fromFloor === 0 && route.changes[0].toFloor === 2, 'one change, 0 to 2')
  // By lift: 2 + 30 + 2 (to the lift) + 40 (two floors) + 2 + 20 + 3 = 99.
  // By stairs: 2 + 60 + 1 + 24 + 1 + 50 + 3 = 141. The lift wins.
  ok(route.changes[0].via === 'lift', `via the lift, got ${route.changes[0].via}`)
  ok(Math.abs(route.metres - 99) < 1, `about 99 m, got ${route.metres}`)

  // Without a lift, the stairs.
  const stairsOnly = findIndoorRoute(buildIndoorGraph(building({ withLift: false })), 'entrance', 'room-204')
  ok(stairsOnly && stairsOnly.changes[0].via === 'stairs', 'without a lift, the stairs')
  ok(Math.abs(stairsOnly.metres - 141) < 1, `about 141 m, got ${stairsOnly?.metres}`)

  // Step-free: never the stairs.
  const stepFree = findIndoorRoute(graph, 'entrance', 'room-204', { requireAccessible: true })
  ok(stepFree && stepFree.changes.every((change) => change.via !== 'stairs'), 'step-free uses the lift')
  ok(
    findIndoorRoute(buildIndoorGraph(building({ withLift: false })), 'entrance', 'room-204', { requireAccessible: true }) === null,
    'with stairs only, there is no step-free way up',
  )

  // Legs run where they should: the first ends at the lift, the last ends by the room.
  const first = route.legs[0].line
  const last = route.legs[route.legs.length - 1].line
  const metresTo = (a, b) => Math.hypot((a[0] - b[0]) * M_PER_LNG, (a[1] - b[1]) * M_PER_LAT)
  ok(metresTo(first[first.length - 1], at(30, 2)) < 0.5, 'the ground leg ends at the lift')
  ok(metresTo(last[last.length - 1], at(10, 3)) < 0.5, 'the last leg ends at the room')
}

// A room on a floor with no corridor drawn is unreachable, not guessed at.
{
  const graph = buildIndoorGraph(building({ floor2Corridor: false }))
  ok(findIndoorRoute(graph, 'entrance', 'room-204') === null, 'no corridor on floor 2, no route')
  ok(findIndoorRoute(graph, 'entrance', 'room-101') !== null, 'floor 1 still works')
  ok(findIndoorRoute(graph, 'entrance', 'nowhere') === null, 'an unknown room has no route')
}

// Entrances ranked by the walk inside.
{
  const indoor = building()
  indoor.places.push({ id: 'east-door', buildingId: 'b', kind: 'entrance', name: null, nameHi: null, floor: 0, topFloor: null, ...point(62, 0), isAccessible: false })
  const graph = buildIndoorGraph(indoor)
  const toOffice = entranceDistances(graph, indoor, 'office-001', false)
  ok(toOffice[0].entrance.id === 'east-door', 'the east door is nearer the office')
  const stepFree = entranceDistances(graph, indoor, 'office-001', true)
  ok(stepFree.every((entry) => entry.entrance.id !== 'east-door'), 'a door with steps is not offered step-free')
}

// Floors from air pressure.
{
  let seed = 3
  const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
  const noise = () => (random() - 0.5) * 0.08
  const pressureAt = (height) => 980 * Math.exp(-height / 8434.5)

  const tracker = new FloorTracker(0)
  let t = 0
  const floorsSeen = new Set()
  // A minute standing on the ground floor: no flicker.
  for (; t < 60_000; t += 200) floorsSeen.add(tracker.push(pressureAt(0) + noise(), t))
  ok(floorsSeen.size === 1 && tracker.floor === 0, 'standing still stays on the ground floor')

  // Up two flights over 30 s, then stand on floor 2.
  for (let climbed = 0; climbed <= 7; climbed += 0.05, t += 200) tracker.push(pressureAt(climbed) + noise(), t)
  for (let stay = 0; stay < 20_000; stay += 200, t += 200) tracker.push(pressureAt(7) + noise(), t)
  ok(tracker.floor === 2, `climbing 7 m reads as floor 2, got ${tracker.floor}`)

  // Weather: 0.2 hPa over five minutes must not look like a floor.
  const still = new FloorTracker(1)
  let drift = 0
  for (let time = 0; time < 300_000; time += 500) {
    drift += 0.2 / 600
    still.push(pressureAt(3.5) - drift + noise(), time)
  }
  ok(still.floor === 1, `a slow weather change is not a floor, got ${still.floor}`)

  // Down to the basement.
  const down = new FloorTracker(0)
  let time = 0
  for (; time < 5000; time += 200) down.push(pressureAt(0) + noise(), time)
  for (let depth = 0; depth <= 3.5; depth += 0.05, time += 200) down.push(pressureAt(-depth) + noise(), time)
  for (let stay = 0; stay < 15_000; stay += 200, time += 200) down.push(pressureAt(-3.5) + noise(), time)
  ok(down.floor === -1, `going down a floor reads -1, got ${down.floor}`)

  ok(down.push(Number.NaN, time + 200) === -1 && down.push(5000, time + 400) === -1, 'nonsense readings are ignored')
  down.reset(3)
  ok(down.floor === 3, 'reset starts counting from the given floor')
}

// Side corridors: drawn from a point on the side of the main one, with no
// vertex there to join — they must join all the same.
{
  const side = {
    buildingId: 's',
    plans: [],
    corridors: [
      { id: 'main', buildingId: 's', floor: 0, points: [at(0, 0), at(40, 0)], isAccessible: true },
      // Starts 0.8 m off the main corridor's line, halfway along it.
      { id: 'side', buildingId: 's', floor: 0, points: [at(20, 0.8), at(20, 15)], isAccessible: true },
      // Starts 4 m off: a separate corridor, not a junction.
      { id: 'apart', buildingId: 's', floor: 0, points: [at(30, 4), at(30, 20)], isAccessible: true },
    ],
    places: [
      { id: 'door', buildingId: 's', kind: 'entrance', name: null, nameHi: null, floor: 0, topFloor: null, ...point(-1, 0), isAccessible: true },
      { id: 'toilet', buildingId: 's', kind: 'toilet', name: null, nameHi: null, floor: 0, topFloor: null, ...point(21, 14), isAccessible: true },
    ],
  }
  const graph = buildIndoorGraph(side)
  const route = findIndoorRoute(graph, 'door', 'toilet')
  ok(route !== null, 'a room off a side corridor is reachable')
  ok(Math.abs(route.metres - (21 + 0.8 + 13.2 + 1.4)) < 1.5, `by the junction, about 36 m (${route?.metres.toFixed(1)})`)
  ok(route.legs.length === 1 && route.changes.length === 0, 'on one floor, in one leg')
  // The corridor starting 4 m off is its own corridor, not a junction: a lab
  // at its far end cannot be reached (the dashboard's map check says so).
  const apart = {
    ...side,
    places: [...side.places, { id: 'lab', buildingId: 's', kind: 'lab', name: 'Lab', nameHi: null, floor: 0, topFloor: null, ...point(30, 20), isAccessible: true }],
  }
  ok(findIndoorRoute(buildIndoorGraph(apart), 'door', 'lab') === null, 'a corridor 4 m short joins nothing')
}

console.log(`all ${checks} indoor checks passed`)
