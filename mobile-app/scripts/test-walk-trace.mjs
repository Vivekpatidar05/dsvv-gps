/**
 * Checks what "Share my walks" sends: the first and last 100 m are really
 * gone, short walks send nothing, and thinning keeps the shape within 2 m
 * and under 400 points.
 *
 *   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/test-walk-trace.mjs
 */
import assert from 'node:assert/strict'
import './ts-hooks.mjs'

const {
  appendPoint,
  prepareTrace,
  simplify,
  traceLength,
  trimEnds,
  MAX_POINTS,
  MIN_SPACING_METRES,
  TRIM_METRES,
} = await import('../src/lib/trace.ts')

let checks = 0
function ok(condition, message) {
  checks += 1
  assert.ok(condition, message)
}

const LAT0 = 29.998
const LNG0 = 78.192
const M_PER_LAT = 111_320
const M_PER_LNG = M_PER_LAT * Math.cos((LAT0 * Math.PI) / 180)
const at = (x, y) => [LNG0 + x / M_PER_LNG, LAT0 + y / M_PER_LAT]
const metres = (a, b) => Math.hypot((b[0] - a[0]) * M_PER_LNG, (b[1] - a[1]) * M_PER_LAT)

/** A straight walk east, one point every `spacing` metres. */
function straight(length, spacing = 5) {
  const points = []
  for (let d = 0; d <= length; d += spacing) points.push(at(d, 0))
  return points
}

// appendPoint
{
  const trace = []
  ok(appendPoint(trace, at(0, 0)), 'the first point is kept')
  ok(!appendPoint(trace, at(MIN_SPACING_METRES - 1, 0)), 'jitter within the spacing is dropped')
  ok(appendPoint(trace, at(MIN_SPACING_METRES + 0.5, 0)), 'a real step on is kept')
  ok(!appendPoint(trace, [Number.NaN, 29.9]), 'nonsense is refused')
  ok(trace.length === 2, 'two points kept')
}

// trimEnds
{
  const walk = straight(500)
  ok(Math.abs(traceLength(walk) - 500) < 0.5, `a 500 m walk measures ${traceLength(walk)}`)
  const trimmed = trimEnds(walk, TRIM_METRES)
  ok(Math.abs(traceLength(trimmed) - 300) < 0.5, `300 m left, got ${traceLength(trimmed)}`)
  ok(Math.abs(metres(walk[0], trimmed[0]) - 100) < 0.5, 'the kept walk starts 100 m in')
  ok(
    Math.abs(metres(walk[walk.length - 1], trimmed[trimmed.length - 1]) - 100) < 0.5,
    'and ends 100 m short',
  )
  // Cuts inside a segment, not at a vertex: a walk of 3 long segments.
  const coarse = [at(0, 0), at(170, 0), at(340, 0), at(510, 0)]
  const cut = trimEnds(coarse, 100)
  ok(Math.abs(metres(coarse[0], cut[0]) - 100) < 0.5, 'a cut falls inside a long segment')
  ok(trimEnds(straight(150), 100).length === 0, 'a walk shorter than both trims leaves nothing')
}

// simplify
{
  const line = straight(300, 3)
  ok(simplify(line, 2).length === 2, 'a straight walk thins to its two ends')
  const zigzag = [at(0, 0), at(50, 30), at(100, 0), at(150, 30), at(200, 0)]
  ok(simplify(zigzag, 2).length === 5, 'every real corner is kept')
  // A gentle random wander: nothing thinned may stray more than 2 m.
  let seed = 9
  const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
  const wander = []
  let x = 0
  let y = 0
  for (let index = 0; index < 300; index += 1) {
    x += 3
    y += (random() - 0.5) * 2
    wander.push(at(x, y))
  }
  const thinned = simplify(wander, 2)
  ok(thinned.length < wander.length, 'a wander is thinned')
  let worst = 0
  for (const point of wander) {
    let nearest = Infinity
    for (let index = 0; index < thinned.length - 1; index += 1) {
      const a = thinned[index]
      const b = thinned[index + 1]
      const ax = (a[0] - LNG0) * M_PER_LNG
      const ay = (a[1] - LAT0) * M_PER_LAT
      const bx = (b[0] - LNG0) * M_PER_LNG
      const by = (b[1] - LAT0) * M_PER_LAT
      const px = (point[0] - LNG0) * M_PER_LNG
      const py = (point[1] - LAT0) * M_PER_LAT
      const dx = bx - ax
      const dy = by - ay
      const t = Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
      nearest = Math.min(nearest, Math.hypot(px - (ax + t * dx), py - (ay + t * dy)))
    }
    worst = Math.max(worst, nearest)
  }
  ok(worst <= 2.01, `thinning strayed ${worst.toFixed(2)} m from the walk`)
}

// prepareTrace
{
  ok(prepareTrace(straight(250)) === null, 'a walk leaving under 60 m after trimming sends nothing')
  const shared = prepareTrace(straight(300))
  ok(shared !== null, 'a 300 m walk sends its middle 100 m')
  ok(Math.abs(shared.distanceMetres - 100) <= 1, `distance ${shared.distanceMetres}`)
  ok(metres(at(0, 0), shared.points[0]) >= 99.5, 'nothing of the first 100 m is sent')
  ok(metres(at(300, 0), shared.points[shared.points.length - 1]) >= 99.5, 'nor of the last 100 m')
  ok(
    shared.points.every((point) => point.every((value) => Math.round(value * 1e6) / 1e6 === value)),
    'coordinates are rounded to about 10 cm',
  )

  // A very long, very wiggly walk still fits the cap.
  let seed = 4
  const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
  const long = []
  let x = 0
  let y = 0
  for (let index = 0; index < 6000; index += 1) {
    const angle = random() * Math.PI * 2
    x += 4 * Math.cos(angle)
    y += 4 * Math.sin(angle)
    long.push(at(x + index * 0.5, y))
  }
  const capped = prepareTrace(long)
  ok(capped !== null && capped.points.length <= MAX_POINTS, `capped at ${capped?.points.length} points`)
}

console.log(`all ${checks} walk-trace checks passed`)
