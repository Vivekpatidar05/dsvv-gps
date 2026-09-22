import { distanceMetres, type LatLng } from './geo'
import { distanceToSegment, type Position } from './route-progress'

export interface CampusPathSegment {
  points: Position[]
  isAccessible: boolean
  isLit: boolean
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
    // the same junction.
    const point: LatLng = { latitude: position[1], longitude: position[0] }
    for (const node of nodes) {
      const candidate: LatLng = { latitude: node.position[1], longitude: node.position[0] }
      if (distanceMetres(point, candidate) <= JOIN_METRES) {
        byKey.set(key, node.id)
        return node.id
      }
    }

    const id = nodes.length
    nodes.push({ id, position })
    adjacency.push([])
    byKey.set(key, id)
    return id
  }

  for (const segment of segments) {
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
      })
      adjacency[to].push({
        to: from,
        metres,
        isAccessible: segment.isAccessible,
        isLit: segment.isLit,
      })
    }
  }

  return { nodes, adjacency, segments }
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
  for (let at = end.id; at !== -1; at = previous[at]) {
    coordinates.unshift(graph.nodes[at].position)
  }

  return { coordinates, metres: best[end.id] }
}
