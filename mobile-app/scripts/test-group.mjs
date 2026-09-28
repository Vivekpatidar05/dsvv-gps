/**
 * Checks group mode's pure parts: codes, the fairest meeting point against
 * brute force, step-free meeting, and separation with hysteresis.
 *
 *   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/test-group.mjs
 */
import assert from 'node:assert/strict'
import './ts-hooks.mjs'

const {
  CODE_ALPHABET,
  CODE_LENGTH,
  chooseMeetingPoint,
  formatCode,
  groupLink,
  newGroupCode,
  normaliseCode,
  separatedFrom,
  visibleMembers,
  LOST_MS,
} = await import('../src/lib/group.ts')
const { buildCampusGraph } = await import('../src/lib/campus-graph.ts')
const { walkingMetresMatrix } = await import('../src/lib/walking.ts')

let checks = 0
function ok(condition, message) {
  checks += 1
  assert.ok(condition, message)
}

// Codes
{
  let seed = 1
  const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
  const seen = new Set()
  for (let index = 0; index < 2000; index += 1) {
    const code = newGroupCode(random)
    ok(code.length === CODE_LENGTH && [...code].every((character) => CODE_ALPHABET.includes(character)), `bad code ${code}`)
    seen.add(code)
  }
  ok(seen.size === 2000, 'no repeats in 2000 codes')
  ok(!/[01IO]/.test(CODE_ALPHABET), 'no characters people misread')
  ok(formatCode('ABCDEFGH') === 'ABCD-EFGH', 'shown in two halves')
  ok(normaliseCode(' abcd-efgh ') === 'ABCDEFGH', 'typed in any case, with the hyphen')
  ok(normaliseCode('ab cd ef gh') === 'ABCDEFGH', 'with spaces')
  ok(normaliseCode(groupLink('ABCDEFGH')) === 'ABCDEFGH', 'scanned from the QR link')
  ok(normaliseCode('ABCDEFG') === null, 'too short')
  ok(normaliseCode('ABCDEFG0') === null, 'a zero is not in the alphabet')
  ok(normaliseCode('ABCDEFGHJ') === null, 'too long')
}

// Visible members
{
  const now = 10_000_000
  const members = [
    { id: 'a', name: 'A', latitude: 29.99, longitude: 78.19, accuracy: 5, stepFree: false, at: now - 1000 },
    { id: 'b', name: 'B', latitude: 29.99, longitude: 78.19, accuracy: 5, stepFree: false, at: now - LOST_MS - 1 },
    { id: 'c', name: 'C', latitude: 29.99, longitude: 78.19, accuracy: 5, stepFree: false, at: now - 60_000 },
  ]
  ok(visibleMembers(members, now).map((member) => member.id).join() === 'a,c', 'lost members hidden, newest first')
}

// Meeting points
const lat0 = 29.998
const lng0 = 78.192
const M_PER_LAT = 111_320
const M_PER_LNG = M_PER_LAT * Math.cos((lat0 * Math.PI) / 180)
const at = (x, y) => [lng0 + x / M_PER_LNG, lat0 + y / M_PER_LAT]
const point = (x, y) => ({ latitude: lat0 + y / M_PER_LAT, longitude: lng0 + x / M_PER_LNG })
const member = (id, x, y, stepFree = false) => ({ id, name: id, ...point(x, y), accuracy: 5, stepFree, at: 0 })

{
  // A straight path 400 m long, traced with a vertex every 10 m as staff
  // trace them (walking distances snap to the nearest vertex); people at 0 m
  // and 300 m; places at 0, 150 and 400.
  const graph = buildCampusGraph([
    {
      id: 'p',
      points: Array.from({ length: 41 }, (_, index) => at(index * 10, 0)),
      isAccessible: true,
      isLit: true,
    },
  ])
  const candidates = [
    { id: 'west', name: 'West', ...point(0, 0) },
    { id: 'middle', name: 'Middle', ...point(150, 0) },
    { id: 'east', name: 'East', ...point(400, 0) },
  ]
  const meet = chooseMeetingPoint(graph, [member('a', 0, 0), member('b', 300, 0)], candidates)
  ok(meet.place.id === 'middle', `the middle is fairest, got ${meet.place.id}`)
  ok(Math.abs(meet.longestMetres - 150) < 12, `no one walks more than about 150 m, got ${meet.longestMetres}`)
  ok(meet.walks.length === 2, 'everyone’s walk is reported')
  ok(chooseMeetingPoint(graph, [], candidates) === null, 'no members, no meeting')
  ok(chooseMeetingPoint(graph, [member('a', 0, 0)], []) === null, 'no places, no meeting')
}

{
  // Against brute force on random campuses: the answer's longest walk must
  // be the least possible, and a tie must go to the least total.
  let seed = 7
  const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
  for (let trial = 0; trial < 200; trial += 1) {
    const segments = []
    for (let line = 0; line < 6; line += 1) {
      const x0 = random() * 300
      const y0 = random() * 300
      segments.push({
        id: `s${line}`,
        points: [at(x0, y0), at(x0 + (random() - 0.5) * 200, y0 + (random() - 0.5) * 200)],
        isAccessible: random() > 0.3,
        isLit: true,
      })
    }
    const graph = buildCampusGraph(segments)
    const members = Array.from({ length: 2 + Math.floor(random() * 4) }, (_, index) =>
      member(`m${index}`, random() * 300, random() * 300, random() < 0.2),
    )
    const candidates = Array.from({ length: 3 + Math.floor(random() * 6) }, (_, index) => ({
      id: `c${index}`,
      name: `c${index}`,
      ...point(random() * 300, random() * 300),
    }))
    const meet = chooseMeetingPoint(graph, members, candidates)
    const matrix = walkingMetresMatrix(graph, members, candidates, {
      requireAccessible: members.some((entry) => entry.stepFree),
    })
    let bestLongest = Infinity
    for (let column = 0; column < candidates.length; column += 1) {
      bestLongest = Math.min(bestLongest, Math.max(...members.map((_, row) => matrix[row][column])))
    }
    ok(Math.abs(meet.longestMetres - bestLongest) < 1e-6, `trial ${trial}: not the fairest place`)
    const chosen = candidates.indexOf(meet.place)
    const chosenTotal = members.reduce((sum, _, row) => sum + matrix[row][chosen], 0)
    for (let column = 0; column < candidates.length; column += 1) {
      const longest = Math.max(...members.map((_, row) => matrix[row][column]))
      if (Math.abs(longest - bestLongest) < 1e-6) {
        const total = members.reduce((sum, _, row) => sum + matrix[row][column], 0)
        ok(chosenTotal <= total + 1e-6, `trial ${trial}: a tie went to more walking`)
      }
    }
  }
}

// Separation with hysteresis
{
  const me = point(0, 0)
  const far = member('far', 320, 0)
  const drifting = member('drift', 270, 0)
  let apart = separatedFrom(me, [far, drifting], new Set())
  ok(apart.has('far') && !apart.has('drift'), '320 m is apart, 270 m is not yet')
  apart = separatedFrom(me, [member('far', 270, 0)], apart)
  ok(apart.has('far'), 'someone reported apart stays apart at 270 m')
  apart = separatedFrom(me, [member('far', 240, 0)], apart)
  ok(!apart.has('far'), 'and is together again inside 250 m')
}

// Links from outside the app: a group's QR code scanned with the phone's
// camera must reach the group screen, not a route that does not exist.
{
  const { redirectSystemPath } = await import('../src/app/+native-intent.ts')
  const { parseScannedCode } = await import('../src/lib/deeplink.ts')
  const open = (path) => redirectSystemPath({ path, initial: true })
  ok(open(groupLink('ABCD2345')) === '/group?code=ABCD2345', 'a group link opens the group screen with its code')
  ok(open('dsvvgps://group/abcd-2345') === '/group?code=ABCD2345', 'in any case, with the hyphen')
  ok(open('dsvvgps://group/ABCD0000') === 'dsvvgps://group/ABCD0000', 'an impossible code is left alone')
  ok(open('dsvvgps://record') === '/record-path', 'the path recorder’s code opens the recorder')
  for (const untouched of ['dsvvgps://building/main-library', 'dsvvgps://spot/ganga-ghat', 'dsvvgps://checkin', 'https://www.dsvv.ac.in', '']) {
    ok(open(untouched) === untouched, `${untouched || 'an empty link'} passes through`)
  }
  ok(parseScannedCode(groupLink('ABCD2345'))?.kind === 'group', 'the in-app scanner reads the same link')
}

console.log(`all ${checks} group checks passed`)
