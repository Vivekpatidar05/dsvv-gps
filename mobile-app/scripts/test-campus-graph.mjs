/**
 * Checks how drawn paths become the routing graph: vertices merging into
 * junctions, and T-junctions — a path stopping against the side of another —
 * joining even where the other path has no vertex.
 *
 *   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/test-campus-graph.mjs
 */
import assert from 'node:assert/strict'
import './ts-hooks.mjs'

const { buildCampusGraph, findCampusRoute, nodeDegree, networkDistancesFrom } = await import(
  '../src/lib/campus-graph.ts'
)

let checks = 0
const check = (condition, message) => {
  assert.ok(condition, message)
  checks += 1
}

// Local metres east/north of a point near the campus, as [lng, lat].
const LAT0 = 29.9457
const LNG0 = 78.1642
const M_LAT = 111_320
const M_LNG = 111_320 * Math.cos((LAT0 * Math.PI) / 180)
const at = (x, y) => [LNG0 + x / M_LNG, LAT0 + y / M_LAT]
const latLng = (x, y) => {
  const [longitude, latitude] = at(x, y)
  return { latitude, longitude }
}
const segment = (points, extra = {}) => ({
  points: points.map(([x, y]) => at(x, y)),
  isAccessible: true,
  isLit: true,
  ...extra,
})

const connected = (graph) => {
  const distances = networkDistancesFrom(graph, 0)
  return distances.every((value) => Number.isFinite(value))
}

// A bar with no vertex in its middle, and a stem ending 3 m beside it.
{
  const graph = buildCampusGraph([
    segment([
      [0, 0],
      [100, 0],
    ]),
    segment([
      [50, 3],
      [50, 60],
    ]),
  ])
  check(connected(graph), 'a stem ending 3 m beside a bar is joined to it')
  const route = findCampusRoute(graph, latLng(0, 0), latLng(50, 60))
  check(route !== null, 'and a route runs from the bar up the stem')
  check(Math.abs(route.metres - 110) < 1.5, `by the T, about 110 m (${route?.metres.toFixed(1)})`)
  const junction = graph.nodes.findIndex((node) => {
    const [lng, lat] = node.position
    return Math.abs((lng - LNG0) * M_LNG - 50) < 0.5 && Math.abs((lat - LAT0) * M_LAT) < 0.5
  })
  check(junction !== -1, 'a junction node is made on the bar where the stem meets it')
  check(nodeDegree(graph, junction) === 3, 'which counts as a junction of three ways')
  // The split bar keeps its length: 0 → 50 → 100 is still 100 m.
  const along = findCampusRoute(graph, latLng(0, 0), latLng(100, 0))
  check(Math.abs(along.metres - 100) < 0.5, `the bar is still 100 m end to end (${along?.metres.toFixed(2)})`)
}

// Too far: a stem 10 m short of the bar stays unjoined, as before.
{
  const graph = buildCampusGraph([
    segment([
      [0, 0],
      [100, 0],
    ]),
    segment([
      [50, 10],
      [50, 60],
    ]),
  ])
  check(!connected(graph), 'a stem 10 m short of the bar is not joined')
}

// An end beside a vertex joins that vertex rather than splitting beside it.
{
  const graph = buildCampusGraph([
    segment([
      [0, 0],
      [40, 0],
      [100, 0],
    ]),
    segment([
      [40.2, 4],
      [40.2, 60],
    ]),
  ])
  // 4 m from the vertex at 40: the ordinary merge joins it.
  check(connected(graph), 'an end 4 m from a vertex is joined')
  check(graph.nodes.length === 4, `by merging, with no extra node (${graph.nodes.length} nodes)`)
}

// A path's own hairpin is not a T-junction.
{
  const graph = buildCampusGraph([
    segment([
      [0, 0],
      [50, 0],
      [45, 4],
    ]),
  ])
  check(graph.nodes.length === 3, 'a sharp turn inside one path adds no junction')
  check(nodeDegree(graph, 2) === 1, 'its end stays an end')
}

// Flags follow the lines: the stem's step-free flag covers its link to the bar.
{
  const graph = buildCampusGraph([
    segment([
      [0, 0],
      [100, 0],
    ]),
    segment(
      [
        [50, 2],
        [50, 60],
      ],
      { isAccessible: false },
    ),
  ])
  const stepFree = findCampusRoute(graph, latLng(0, 0), latLng(50, 60), { requireAccessible: true })
  check(stepFree === null, 'a stem with steps is not offered step-free, link included')
  const any = findCampusRoute(graph, latLng(0, 0), latLng(50, 60))
  check(any !== null, 'but is walkable')
}

// Two loose ends on the same bar, and a crossing that is not a T.
{
  const graph = buildCampusGraph([
    segment([
      [0, 0],
      [100, 0],
    ]),
    segment([
      [30, -2],
      [30, -50],
    ]),
    segment([
      [70, 1],
      [70, 50],
    ]),
    // Passes 5 m from the bar's end but is not a loose end near it: both its
    // ends are far away.
    segment([
      [105, -40],
      [105, 40],
    ]),
  ])
  const route = findCampusRoute(graph, latLng(30, -50), latLng(70, 50))
  check(route !== null && Math.abs(route.metres - (48 + 40 + 49 + 3)) < 2, 'two stems on one bar both join')
  const far = findCampusRoute(graph, latLng(30, -50), latLng(105, 40))
  check(far !== null, 'the bar end, a loose end 5 m from the crossing line, joins it')
}

console.log(`all ${checks} campus graph checks passed`)
