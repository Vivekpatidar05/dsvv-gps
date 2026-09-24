/**
 * Checks the eyes-free guidance: clock-face directions, step counts, the
 * vibration compass's rhythm, the walking direction along a route, and
 * what "what's around me" announces.
 *
 *   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/test-guidance.mjs
 */
import assert from 'node:assert/strict'
import './ts-hooks.mjs'

const {
  clockHour,
  pointedAt,
  placesAround,
  pulseInterval,
  relativeBearing,
  stepsFor,
  turnAt,
  walkingDirection,
  ON_COURSE_DEGREES,
} = await import('../src/lib/guidance.ts')

let checks = 0
function ok(condition, message) {
  checks += 1
  assert.ok(condition, message)
}

// Clock faces
const cases = [
  [0, 12],
  [14, 12],
  [16, 1],
  [30, 1],
  [90, 3],
  [180, 6],
  [-180, 6],
  [-90, 9],
  [-30, 11],
  [-14, 12],
  [359, 12],
  [45, 2],
  [-45, 11],
]
for (const [relative, hour] of cases) {
  ok(clockHour(relative) === hour, `${relative}° should be ${hour} o'clock, got ${clockHour(relative)}`)
}
ok(relativeBearing(10, 350) === 20, 'crossing north to the right is +20')
ok(relativeBearing(350, 10) === -20, 'and to the left is −20')
ok(Math.abs(relativeBearing(180, 0)) === 180, 'directly behind is 180 either way')

// Steps
ok(stepsFor(0.3, 0.7) === 1, 'never less than one step')
ok(stepsFor(7, 0.7) === 10, 'ten steps is said as ten')
ok(stepsFor(14, 0.7) === 20, 'twenty steps')
ok(stepsFor(30, 0.7) === 45, 'forty-three steps is said as forty-five')
ok(stepsFor(7, 5) === 10, 'a nonsense step length falls back to 0.7 m')

// Vibration compass
ok(pulseInterval(0) === null && pulseInterval(ON_COURSE_DEGREES) === null, 'on course: no pulsing')
ok(pulseInterval(180) === 1200, 'facing away: slow pulses')
ok(pulseInterval(-180) === 1200, 'either way round')
let previous = Infinity
for (let error = 179; error > ON_COURSE_DEGREES; error -= 7) {
  const interval = pulseInterval(error)
  ok(interval !== null && interval <= previous, 'pulses quicken as the phone turns towards the way')
  previous = interval
}
ok(previous >= 200, 'but never faster than five a second')

// Walking direction and turns, on a route east then north.
const M_PER_LAT = 111_320
const lat0 = 29.998
const lng0 = 78.192
const M_PER_LNG = M_PER_LAT * Math.cos((lat0 * Math.PI) / 180)
const at = (x, y) => [lng0 + x / M_PER_LNG, lat0 + y / M_PER_LAT]
const here = (x, y) => ({ latitude: lat0 + y / M_PER_LAT, longitude: lng0 + x / M_PER_LNG })
const route = [at(0, 0), at(50, 0), at(50, 50)]
const east = walkingDirection(here(10, 1), route)
ok(east !== null && Math.abs(east - 90) < 8, `walking east near the start, got ${east}`)
// 2 m before the corner, 8 m on along the route is 6 m up the next leg:
// atan2(2, 6) = 18.4° east of north — round the corner, not across it.
const corner = walkingDirection(here(48, 0), route)
ok(corner !== null && Math.abs(corner - 18.43) < 1, `at the corner the way leads round it, got ${corner}`)
const north = walkingDirection(here(50, 20), route)
ok(north !== null && Math.abs(north - 0) < 8, `after the corner, north, got ${north}`)
ok(walkingDirection(here(50, 50), route) === null, 'at the very end there is no way on')
const turn = turnAt(route, at(50, 0))
ok(turn !== null && Math.abs(turn + 90) < 1, `east to north is a left turn of 90°, got ${turn}`)
ok(turnAt([at(0, 0), at(10, 0)], at(10, 0)) === null, 'a line with no corner has no turn')

// What's around me: a temple 40 m north, a hall 100 m east, a gate 400 m west.
const places = [
  { id: 't', name: 'Temple', ...here(0, 40) },
  { id: 'h', name: 'Hall', ...here(100, 0) },
  { id: 'g', name: 'Gate', ...here(-400, 0) },
  { id: 'x', name: 'Here', ...here(2, 2) },
]
const around = placesAround(here(0, 0), 0, places)
ok(around.map((item) => item.id).join() === 'x,t,h', 'within 300 m, nearest first')
ok(around.find((item) => item.id === 't').clock === 12, 'facing north the temple is at 12')
ok(around.find((item) => item.id === 'h').clock === 3, 'and the hall at 3')
ok(pointedAt(around, 0)?.id === 't', 'pointing north picks the temple')
ok(pointedAt(around, 85)?.id === 'h', 'pointing east picks the hall')
ok(pointedAt(around, 200) === null, 'pointing where nothing is picks nothing')
ok(pointedAt(around, 45) === null, 'something between two places is neither')
const facingEast = placesAround(here(0, 0), 90, places)
ok(facingEast.find((item) => item.id === 't').clock === 9, 'facing east the temple is at 9')

console.log(`all ${checks} guidance checks passed`)
