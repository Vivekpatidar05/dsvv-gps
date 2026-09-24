/**
 * Checks loose-end finding and joining on small drawn networks.
 *
 *   node scripts/test-path-network.mjs
 */
import assert from 'node:assert/strict'
import './ts-hooks.mjs'

const geo = await import('../src/lib/geo.ts')
const { findLooseEnds, joinEdits, anchorEdits, withVertexAt, LOOSE_END_REACH_METRES } = await import(
  '../src/lib/path-network.ts'
)

let checks = 0
const check = (condition, message) => {
  assert.ok(condition, message)
  checks += 1
}

const frame = geo.makeFrame([78.1642, 29.9457])
const at = (x, y) => frame.toLngLat({ x, y })
const local = (p) => frame.toLocal(p)
const line = (id, ...points) => ({ id, points: points.map(([x, y]) => at(x, y)) })

// A bar, a stem stopping 9 m short of it, and a dead end far from anything.
const paths = [
  line('bar', [0, 0], [100, 0]),
  line('stem', [50, 9], [50, 60]),
  line('far', [300, 0], [300, 80]),
]

{
  const loose = findLooseEnds(paths)
  check(loose.length === 1, `one loose end within reach, got ${loose.length}`)
  const [end] = loose
  check(end.pathId === 'stem' && end.at === 'start', 'it is the stem’s start')
  check(Math.abs(end.metres - 9) < 0.01, `9 m short (${end.metres.toFixed(2)})`)
  check(end.target.pathId === 'bar', 'of the bar')
  const target = local(end.target.position)
  check(Math.abs(target.x - 50) < 0.01 && Math.abs(target.y) < 0.01, 'at the point straight below it')

  const edits = joinEdits(paths, end)
  check(edits.length === 2, 'joining edits both lines')
  const stem = edits.find((edit) => edit.id === 'stem')
  const bar = edits.find((edit) => edit.id === 'bar')
  check(stem.points.length === 3, 'the stem gains a first point on the bar')
  check(bar.points.length === 3, 'the bar gains a vertex there')
  const after = paths.map((path) => edits.find((edit) => edit.id === path.id) ?? path)
  check(findLooseEnds(after).length === 0, 'after joining, nothing is loose')
}

{
  // Within the app's own join distance there is nothing to do.
  const near = [line('bar', [0, 0], [100, 0]), line('stem', [50, 4], [50, 60])]
  check(findLooseEnds(near).length === 0, 'an end 4 m away is joined by the app already')
  // Beyond reach it is a dead end, not a mistake.
  const away = [line('bar', [0, 0], [100, 0]), line('stem', [50, LOOSE_END_REACH_METRES + 3], [50, 60])]
  check(findLooseEnds(away).length === 0, 'an end beyond reach is left alone')
}

{
  // Two lines ending 8 m apart, end to end: one join closes the gap.
  const gap = [line('west', [0, 0], [50, 0]), line('east', [58, 0], [120, 0])]
  const loose = findLooseEnds(gap)
  check(loose.length === 2, 'both sides of an 8 m gap are loose')
  const edits = joinEdits(gap, loose[0])
  check(edits.length === 1, 'joining at a vertex adds no vertex to the other line')
  const after = gap.map((path) => edits.find((edit) => edit.id === path.id) ?? path)
  check(findLooseEnds(after).length === 0, 'and closes the gap for both')
}

{
  // A new line placed on the side of existing ones gets vertices there.
  const bar = line('bar', [0, 0], [100, 0])
  const post = line('post', [0, 50], [0, 100])
  const newLine = [at(30, 0), at(0, 75)]
  const edits = anchorEdits([bar, post], newLine)
  check(edits.length === 2, 'both lines it meets gain a vertex')
  const barEdit = edits.find((edit) => edit.id === 'bar')
  check(barEdit.points.length === 3 && Math.abs(local(barEdit.points[1]).x - 30) < 0.01, 'the bar at x = 30')
  check(withVertexAt(bar, at(0, 0)) === null, 'a point on an existing vertex changes nothing')
  check(withVertexAt(bar, at(50, 3)) === null, 'a point off the line changes nothing')
}

{
  // A loop around a building that stops 8 m short of where it began.
  const loop = [line('loop', [0, 0], [60, 0], [60, 40], [0, 40], [0, 8])]
  const loose = findLooseEnds(loop)
  check(loose.length === 2 && loose.every((end) => end.target.pathId === 'loop'), 'both ends of an unclosed loop are loose, on itself')
  const edits = joinEdits(loop, loose[0])
  check(edits.length === 1, 'closing it is one edit to the one line')
  check(findLooseEnds(edits).length === 0, 'after which it is closed')
}

{
  const { findIslands } = await import('../src/lib/path-network.ts')
  const network = [
    line('bar', [0, 0], [100, 0]),
    line('stem', [50, 3], [50, 60]),
    line('island', [200, 0], [260, 0], [260, 50]),
  ]
  const islands = findIslands(network)
  check(islands.length === 1, `one island, got ${islands.length}`)
  check(islands[0].pathIds.join() === 'island', 'the line nothing reaches')
  check(Math.abs(islands[0].gapMetres - 100) < 0.5, `100 m from the rest (${islands[0].gapMetres.toFixed(1)})`)
  check(findIslands(network.slice(0, 2)).length === 0, 'a T joined within 6 m is not an island')
}

console.log(`all ${checks} path-network checks passed`)
