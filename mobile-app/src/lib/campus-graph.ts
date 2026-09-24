import { distanceMetres, type LatLng } from './geo'
import { distanceToSegment, type Position } from './route-progress'

export interface CampusPathSegment {
  /**
   * The campus_paths row this came from. Optional because segments cached on
   * a phone before ids were kept have none; everything keyed on it (which
   * paths a walk used) simply skips those until the next refresh.
   */
  id?: string | null
  points: Position[]
  isAccessible: boolean
  isLit: boolean
  /** paved | unpaved | steps, when someone has recorded it. */
  surface?: string | null
  /** Roofed: keeps off sun and rain. Migration 0007; absent means no. */
  isCovered?: boolean
  /** Shaded by trees for most of the day. Migration 0007; absent means no. */
  isTreeLined?: boolean
}

/**
 * Two path ends this close are treated as the same junction.
 *
 * Someone tracing on satellite imagery cannot click the same pixel twice, so
 * lines that meet at a crossing land a metre or two apart. Without this the
 * graph would be a pile of disconnected sticks and nothing would route.
 */
const JOIN_METRES = 6

/** Rounded coordinate key, used to merge nearby vertices into one node. */
function nodeKey([lng, lat]: Position): string {
  // ~5 decimal places is about a metre here; the join radius does the rest.
  return `${lng.toFixed(5)},${lat.toFixed(5)}`
}

export interface GraphNode {
  id: number
  position: Position
}

export interface GraphEdge {
  to: number
  metres: number
  isAccessible: boolean
  isLit: boolean
  /** Index into CampusGraph.segments of the line this edge was drawn on. */
  segment: number
}

export interface CampusGraph {
  nodes: GraphNode[]
  /** adjacency[i] lists every edge leaving node i. */
  adjacency: GraphEdge[][]
  /** Every drawn segment, kept for snapping and for drawing the route line. */
  segments: CampusPathSegment[]
}

/**
 * Turns the drawn lines into a routable graph.
 *
 * Every vertex of every line becomes a node, vertices within JOIN_METRES of one
 * another are merged, and consecutive vertices become a two-way edge. Junctions
 * therefore form themselves wherever lines were drawn to touch — which is why
 * the admin tool only asks for lines and never for nodes.
 */
export function buildCampusGraph(segments: CampusPathSegment[]): CampusGraph {
  const nodes: GraphNode[] = []
  const adjacency: GraphEdge[][] = []
  const byKey = new Map<string, number>()

  function nodeAt(position: Position): number {
    const key = nodeKey(position)
    const exact = byKey.get(key)
    if (exact !== undefined) return exact

    // Nothing at that exact key — look for an existing node close enough to be
    // the same junction: the nearest, so a vertex between two junctions
    // joins the one it was drawn at rather than whichever was made first.
    const point: LatLng = { latitude: position[1], longitude: position[0] }
    let nearest: { id: number; metres: number } | null = null
    for (const node of nodes) {
      const candidate: LatLng = { latitude: node.position[1], longitude: node.position[0] }
      const metres = distanceMetres(point, candidate)
      if (metres <= JOIN_METRES && (!nearest || metres < nearest.metres)) nearest = { id: node.id, metres }
    }
    if (nearest) {
      byKey.set(key, nearest.id)
      return nearest.id
    }

    const id = nodes.length
    nodes.push({ id, position })
    adjacency.push([])
    byKey.set(key, id)
    return id
  }

  segments.forEach((segment, segmentIndex) => {
    for (let index = 0; index < segment.points.length - 1; index += 1) {
      const from = nodeAt(segment.points[index])
      const to = nodeAt(segment.points[index + 1])
      if (from === to) continue

      const metres = distanceMetres(
        { latitude: segment.points[index][1], longitude: segment.points[index][0] },
        { latitude: segment.points[index + 1][1], longitude: segment.points[index + 1][0] },
      )

      adjacency[from].push({
        to,
        metres,
        isAccessible: segment.isAccessible,
        isLit: segment.isLit,
        segment: segmentIndex,
      })
      adjacency[to].push({
        to: from,
        metres,
        isAccessible: segment.isAccessible,
        isLit: segment.isLit,
        segment: segmentIndex,
      })
    }
  })

  joinLooseEnds(nodes, adjacency)
  return { nodes, adjacency, segments }
}

/** Where on the segment start–end a point is nearest: 0 at start, 1 at end, and how far. */
function projectOntoSegment(
  point: Position,
  start: Position,
  end: Position,
): { t: number; metres: number } {
  const metresPerDegreeLat = 111_320
  const metresPerDegreeLng = metresPerDegreeLat * Math.cos((point[1] * Math.PI) / 180)
  const px = point[0] * metresPerDegreeLng
  const py = point[1] * metresPerDegreeLat
  const ax = start[0] * metresPerDegreeLng
  const ay = start[1] * metresPerDegreeLat
  const dx = end[0] * metresPerDegreeLng - ax
  const dy = end[1] * metresPerDegreeLat - ay
  const lengthSquared = dx * dx + dy * dy
  const t =
    lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared))
  return { t, metres: Math.hypot(px - (ax + t * dx), py - (ay + t * dy)) }
}

/** Closer than this to an edge's end, a loose end joins that vertex rather than splitting the edge. */
const SPLIT_MARGIN_METRES = 0.5

/**
 * Joins T-junctions.
 *
 * A path drawn to stop against the side of another ends beside that path's
 * line — usually nowhere near one of its vertices, which is all the merge
 * above can join. Left like that, routes detour or fail, and the walking
 * filter (particle-filter.ts) cannot pass from one path to the other. So each
 * loose end — a node on one path only — within JOIN_METRES of another path's
 * line is joined to it, splitting that edge at the nearest point.
 *
 * Only loose ends, and only other lines: two paths that merely pass close by
 * are left alone, and so is the far side of a path's own sharp turn.
 */
function joinLooseEnds(nodes: GraphNode[], adjacency: GraphEdge[][]): void {
  const neighboursOf = (id: number) => new Set(adjacency[id].map((edge) => edge.to))
  const looseEnds = nodes.filter((node) => neighboursOf(node.id).size === 1).map((node) => node.id)

  for (const end of looseEnds) {
    // An earlier join may have attached something here already.
    const neighbours = neighboursOf(end)
    if (neighbours.size !== 1) continue
    const [neighbour] = neighbours
    const own = adjacency[end][0]
    const position = nodes[end].position

    let best: { a: number; b: number; t: number; metres: number } | null = null
    for (let a = 0; a < adjacency.length; a += 1) {
      if (a === end || a === neighbour) continue
      for (const edge of adjacency[a]) {
        const b = edge.to
        if (b <= a || b === end || b === neighbour) continue
        const { t, metres } = projectOntoSegment(position, nodes[a].position, nodes[b].position)
        if (metres <= JOIN_METRES && (!best || metres < best.metres)) best = { a, b, t, metres }
      }
    }
    if (!best) continue
    const { a, b, t, metres } = best

    const edgeMetres = adjacency[a].find((edge) => edge.to === b)?.metres ?? 0
    let junction: number
    if (t * edgeMetres <= SPLIT_MARGIN_METRES) {
      junction = a
    } else if ((1 - t) * edgeMetres <= SPLIT_MARGIN_METRES) {
      junction = b
    } else {
      junction = nodes.length
      const [lngA, latA] = nodes[a].position
      const [lngB, latB] = nodes[b].position
      nodes.push({ id: junction, position: [lngA + (lngB - lngA) * t, latA + (latB - latA) * t] })
      adjacency.push([])
      // Every edge between a and b (overlapping lines give more than one)
      // now runs through the junction, keeping its own flags and line.
      for (const [from, to, share] of [
        [a, b, t],
        [b, a, 1 - t],
      ] as const) {
        adjacency[from] = adjacency[from].map((edge) => {
          if (edge.to !== to) return edge
          adjacency[junction].push({ ...edge, to: from, metres: edge.metres * share })
          return { ...edge, to: junction, metres: edge.metres * share }
        })
      }
    }

    adjacency[end].push({ ...own, to: junction, metres })
    adjacency[junction].push({ ...own, to: end, metres })
  }
}

/**
 * How many different nodes a node connects to. Three or more is a junction —
 * a place where a walker has a choice to make, which is where wrong turns
 * happen and where the dashboard counts them.
 */
export function nodeDegree(graph: CampusGraph, id: number): number {
  const neighbours = new Set<number>()
  for (const edge of graph.adjacency[id] ?? []) neighbours.add(edge.to)
  return neighbours.size
}

/** The graph node nearest a coordinate, and how far away it is. */
export function nearestNode(
  graph: CampusGraph,
  point: LatLng,
): { id: number; metres: number } | null {
  let best: { id: number; metres: number } | null = null

  for (const node of graph.nodes) {
    const metres = distanceMetres(point, {
      latitude: node.position[1],
      longitude: node.position[0],
    })
    if (!best || metres < best.metres) best = { id: node.id, metres }
  }

  return best
}

/** How far a coordinate is from the network at all, via any segment. */
export function distanceToNetwork(graph: CampusGraph, point: LatLng): number {
  let closest = Infinity
  for (const segment of graph.segments) {
    for (let index = 0; index < segment.points.length - 1; index += 1) {
      const metres = distanceToSegment(point, segment.points[index], segment.points[index + 1])
      if (metres < closest) closest = metres
    }
  }
  return closest
}

/**
 * How close both ends must be to a mapped path for campus routing to apply.
 *
 * Beyond this the walker is somewhere the network does not cover — off campus,
 * or in a corner nobody has traced yet — and Mapbox's roads, imperfect as they
 * are, beat refusing to route at all. Shared by navigation and by the walking
 * estimates, so a planned walk and the directions for it agree on when the
 * campus paths are used.
 */
export const NETWORK_REACH_METRES = 60

/**
 * Walking distance from one node to every other node on the network.
 *
 * The same Dijkstra as findCampusRoute below, without stopping at a target:
 * one run answers "how far is everything from here", which is what the visit
 * planner and the nearest-help list need, at the cost of one route each.
 * Unreachable nodes stay at Infinity.
 */
export function networkDistancesFrom(
  graph: CampusGraph,
  startId: number,
  options: { requireAccessible?: boolean } = {},
): number[] {
  const count = graph.nodes.length
  const best = new Array<number>(count).fill(Infinity)
  const settled = new Array<boolean>(count).fill(false)
  best[startId] = 0

  for (let step = 0; step < count; step += 1) {
    let current = -1
    let currentCost = Infinity
    for (let index = 0; index < count; index += 1) {
      if (!settled[index] && best[index] < currentCost) {
        current = index
        currentCost = best[index]
      }
    }
    if (current === -1) break
    settled[current] = true

    for (const edge of graph.adjacency[current]) {
      if (options.requireAccessible && !edge.isAccessible) continue
      const candidate = currentCost + edge.metres
      if (candidate < best[edge.to]) best[edge.to] = candidate
    }
  }
  return best
}

export interface CampusRoute {
  coordinates: Position[]
  metres: number
  /** Graph node ids along the route, one per coordinate. */
  nodes: number[]
}

/**
 * Shortest walk between two points on the network.
 *
 * Plain Dijkstra with a linear scan for the next node. A campus is a few
 * hundred nodes, where that costs microseconds — a priority queue would be
 * faster in theory and more code to get wrong in practice.
 *
 * `requireAccessible` drops any segment marked as having steps, which is what
 * turns the step-free flag on each path into a wheelchair route.
 */
export function findCampusRoute(
  graph: CampusGraph,
  from: LatLng,
  to: LatLng,
  options: { requireAccessible?: boolean } = {},
): CampusRoute | null {
  const start = nearestNode(graph, from)
  const end = nearestNode(graph, to)
  if (!start || !end || start.id === end.id) return null

  const count = graph.nodes.length
  const best = new Array<number>(count).fill(Infinity)
  const previous = new Array<number>(count).fill(-1)
  const settled = new Array<boolean>(count).fill(false)

  best[start.id] = 0

  for (let step = 0; step < count; step += 1) {
    let current = -1
    let currentCost = Infinity
    for (let index = 0; index < count; index += 1) {
      if (!settled[index] && best[index] < currentCost) {
        current = index
        currentCost = best[index]
      }
    }

    if (current === -1) break
    if (current === end.id) break
    settled[current] = true

    for (const edge of graph.adjacency[current]) {
      if (options.requireAccessible && !edge.isAccessible) continue
      const candidate = currentCost + edge.metres
      if (candidate < best[edge.to]) {
        best[edge.to] = candidate
        previous[edge.to] = current
      }
    }
  }

  if (best[end.id] === Infinity) return null

  const coordinates: Position[] = []
  const nodes: number[] = []
  for (let at = end.id; at !== -1; at = previous[at]) {
    coordinates.unshift(graph.nodes[at].position)
    nodes.unshift(at)
  }

  return { coordinates, metres: best[end.id], nodes }
}
