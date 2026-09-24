/**
 * Checks building outlines: parsing what is stored, judging what is drawn,
 * and copying a footprint from the map's building data.
 *
 *   node scripts/test-outline.mjs
 */
import assert from 'node:assert/strict'
import './ts-hooks.mjs'

const geo = await import('../src/lib/geo.ts')
const { parseOutline, outlineProblem, outlineArea, estimatedHeight, MAX_OUTLINE_POINTS } = await import(
  '../src/lib/outline.ts'
)
const { footprintFromGeometries } = await import('../src/lib/footprint.ts')

let checks = 0
const check = (condition, message) => {
  assert.ok(condition, message)
  checks += 1
}

const frame = geo.makeFrame([78.19317, 29.99862])
const at = (x, y) => frame.toLngLat({ x, y })
const closed = (points) => [...points, points[0]]

// parseOutline
{
  const ring = [at(0, 0), at(20, 0), at(20, 30), at(0, 30)]
  check(parseOutline(ring)?.length === 4, 'an open ring of four corners parses')
  check(parseOutline(closed(ring))?.length === 4, 'a closing repeat is dropped')
  check(parseOutline([at(0, 0), at(1, 1)]) === null, 'two points are not an outline')
  check(parseOutline([[0, 'a'], [1, 1], [2, 2]]) === null, 'non-numbers are rejected')
  check(parseOutline([[0, 95], [1, 1], [2, 2]]) === null, 'impossible latitudes are rejected')
  check(parseOutline(null) === null && parseOutline({}) === null, 'nothing is nothing')
}

// outlineProblem
{
  check(outlineProblem([at(0, 0), at(20, 0), at(20, 30), at(0, 30)]) === null, 'a 20 × 30 m block is fine')
  check(/crosses/.test(outlineProblem([at(0, 0), at(20, 30), at(20, 0), at(0, 30)]) ?? ''), 'a bow-tie is refused')
  check(/small/.test(outlineProblem([at(0, 0), at(1, 0), at(1, 1)]) ?? ''), 'a 0.5 m² sliver is refused')
  check(/larger/.test(outlineProblem([at(0, 0), at(400, 0), at(400, 400), at(0, 400)]) ?? ''), 'sixteen hectares is refused')
  check(Math.abs(outlineArea([at(0, 0), at(20, 0), at(20, 30), at(0, 30)]) - 600) < 0.5, 'area is 600 m²')
  check(estimatedHeight(3) === 11 && estimatedHeight(null) === 4, 'height estimates follow the app')
}

// A building cut in two by a tile edge at x = 12.
{
  const left = { type: 'Polygon', coordinates: [closed([at(0, 0), at(12, 0), at(12, 30), at(0, 30)])] }
  const right = { type: 'Polygon', coordinates: [closed([at(12, 0), at(20, 0), at(20, 30), at(12, 30)])] }
  const ring = footprintFromGeometries([left, right])
  check(ring !== null, 'two tile pieces make an outline')
  check(ring.length === 4, `merged back to four corners (${ring?.length})`)
  check(Math.abs(outlineArea(ring) - 600) < 1, `with the whole area (${outlineArea(ring).toFixed(1)} m²)`)
}

// The largest part of a multipolygon, outer edge only.
{
  const courtyard = {
    type: 'Polygon',
    coordinates: [
      closed([at(0, 0), at(40, 0), at(40, 40), at(0, 40)]),
      closed([at(15, 15), at(25, 15), at(25, 25), at(15, 25)]),
    ],
  }
  const shed = { type: 'Polygon', coordinates: [closed([at(60, 0), at(64, 0), at(64, 3), at(60, 3)])] }
  const ring = footprintFromGeometries([{ type: 'MultiPolygon', coordinates: [courtyard.coordinates, shed.coordinates] }])
  check(ring?.length === 4, 'the courtyard building, not the shed')
  check(Math.abs(outlineArea(ring) - 1600) < 1, 'its outer edge — the courtyard is not cut out')
}

// A round building drawn with 360 vertices is thinned but keeps its shape.
{
  const circle = Array.from({ length: 360 }, (_, i) => {
    const angle = (i / 360) * 2 * Math.PI
    return at(15 * Math.cos(angle), 15 * Math.sin(angle))
  })
  const ring = footprintFromGeometries([{ type: 'Polygon', coordinates: [closed(circle)] }])
  check(ring !== null && ring.length <= MAX_OUTLINE_POINTS, `thinned to ${ring?.length} corners`)
  const area = outlineArea(ring)
  check(Math.abs(area - Math.PI * 225) / (Math.PI * 225) < 0.02, `area within 2% of a circle (${area.toFixed(0)} m²)`)
}

check(footprintFromGeometries([]) === null, 'no pieces, no outline')

console.log(`all ${checks} outline checks passed`)
