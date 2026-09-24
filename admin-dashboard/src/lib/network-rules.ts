import { distance, projectOnSegment, type Frame, type LngLat, type Point } from './geo'

/**
 * How the mobile app turns drawn lines into its routing network — copied
 * rule for rule from mobile-app/src/lib/campus-graph.ts, so that what the
 * dashboard reports about the network (a loose end, a part nothing reaches,
 * which path a walk was on) is true of the network visitors are routed on.
 *
 *   1. Lines are read in the order they were drawn (created_at, then id).
 *   2. A vertex joins an existing node when it rounds to the same 5-decimal
 *      coordinate, or else when it is within JOIN_METRES of one — the
 *      nearest — and otherwise becomes a new node where it is.
 *   3. Consecutive vertices along a line are joined.
 *   4. A loose end (a node with one neighbour) within JOIN_METRES of another
 *      edge — not its own, nor one from the node it hangs from — is joined
 *      to that edge, splitting it at the nearest point.
 *
 * Pure.
 */

export const JOIN_METRES = 6
/** Closer than this to an edge's end, a loose end joins that vertex rather than splitting the edge. */
const SPLIT_MARGIN_METRES = 0.5

export interface RuleEdge {
  a: number
  b: number
  length: number
  /** Index of the line it was drawn on. */
  line: number
}

export interface RuleNetwork {
  nodes: Point[]
  edges: RuleEdge[]
  /** The node of each vertex of each line. */
  nodeOf: number[][]
}

export function buildRuleNetwork(lines: LngLat[][], frame: Frame): RuleNetwork {
  const nodes: Point[] = []
  const byKey = new Map<string, number>()

  const nodeAt = (position: LngLat): number => {
    const key = `${position[0].toFixed(5)},${position[1].toFixed(5)}`
    const exact = byKey.get(key)
    if (exact !== undefined) return exact
    const p = frame.toLocal(position)
    let nearest = -1
    let nearestMetres = Infinity
    nodes.forEach((node, id) => {
      const metres = distance(node, p)
      if (metres <= JOIN_METRES && metres < nearestMetres) {
        nearest = id
        nearestMetres = metres
      }
    })
    if (nearest !== -1) {
      byKey.set(key, nearest)
      return nearest
    }
    nodes.push(p)
    byKey.set(key, nodes.length - 1)
    return nodes.length - 1
  }

  const nodeOf = lines.map((points) => (points.length >= 2 ? points.map(nodeAt) : []))
  const edges: RuleEdge[] = []
  nodeOf.forEach((ids, line) => {
    for (let index = 1; index < ids.length; index += 1) {
      const a = ids[index - 1]
      const b = ids[index]
      if (a === b) continue
      edges.push({ a, b, length: distance(nodes[a], nodes[b]), line })
    }
  })

  joinLooseEnds(nodes, edges)
  return { nodes, edges, nodeOf }
}

/** Distinct neighbours of every node. */
export function neighboursOf(network: { nodes: Point[]; edges: RuleEdge[] }): Set<number>[] {
  const neighbours = network.nodes.map(() => new Set<number>())
  for (const edge of network.edges) {
    neighbours[edge.a].add(edge.b)
    neighbours[edge.b].add(edge.a)
  }
  return neighbours
}

function joinLooseEnds(nodes: Point[], edges: RuleEdge[]): void {
  const neighbours = () => neighboursOf({ nodes, edges })
  const initial = neighbours()
  const looseEnds = nodes.map((_, id) => id).filter((id) => initial[id].size === 1)

  for (const end of looseEnds) {
    const current = neighbours()
    if (current[end].size !== 1) continue
    const [neighbour] = current[end]
    const own = edges.find((edge) => edge.a === end || edge.b === end)
    if (!own) continue

    let best: { edge: RuleEdge; t: number; metres: number } | null = null
    for (const edge of edges) {
      const { a, b } = edge
      if (a === end || b === end || a === neighbour || b === neighbour) continue
      const projection = projectOnSegment(nodes[end], nodes[a], nodes[b])
      if (projection.distance <= JOIN_METRES && (!best || projection.distance < best.metres)) {
        best = { edge, t: projection.t, metres: projection.distance }
      }
    }
    if (!best) continue

    const { edge, t, metres } = best
    let junction: number
    if (t * edge.length <= SPLIT_MARGIN_METRES) {
      junction = edge.a
    } else if ((1 - t) * edge.length <= SPLIT_MARGIN_METRES) {
      junction = edge.b
    } else {
      const { a, b } = edge
      junction = nodes.length
      nodes.push({ x: nodes[a].x + (nodes[b].x - nodes[a].x) * t, y: nodes[a].y + (nodes[b].y - nodes[a].y) * t })
      // Every edge between a and b now runs through the junction.
      for (let index = edges.length - 1; index >= 0; index -= 1) {
        const candidate = edges[index]
        const sameWay = candidate.a === a && candidate.b === b
        const reversed = candidate.a === b && candidate.b === a
        if (!sameWay && !reversed) continue
        const share = sameWay ? t : 1 - t
        edges.splice(
          index,
          1,
          { a: candidate.a, b: junction, length: candidate.length * share, line: candidate.line },
          { a: junction, b: candidate.b, length: candidate.length * (1 - share), line: candidate.line },
        )
      }
    }
    edges.push({ a: end, b: junction, length: metres, line: own.line })
  }
}

/** Connected parts of a network, as a component number per node. */
export function componentsOf(network: { nodes: Point[]; edges: RuleEdge[] }): number[] {
  const parent = network.nodes.map((_, index) => index)
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]]
      i = parent[i]
    }
    return i
  }
  for (const edge of network.edges) parent[find(edge.a)] = find(edge.b)
  return network.nodes.map((_, index) => find(index))
}
