import { distance, frameAround, projectOnSegment, type LngLat, type Point } from './geo'
import { buildRuleNetwork, componentsOf, neighboursOf } from './network-rules'

/**
 * Keeping the drawn paths joined up.
 *
 * The mobile app turns the drawn lines into a routing network by its own
 * rules (network-rules.ts): vertices close together merge, and a line
 * ending right beside another joins it. A line that stops a little further
 * off than that joins nothing — routes detour around the gap or fail, and
 * nothing on the map shows it. These helpers find such loose ends, and parts
 * of the network nothing reaches, and write a join into the data — a vertex
 * where the lines meet, on both — so every version of the app routes across.
 *
 * Paths must be given in the order the app reads them: created_at, then id.
 *
 * Pure, and checked by scripts/test-path-network.mjs.
 */

export interface PathLine {
  id: string
  points: LngLat[]
}

export interface LooseEnd {
  /** `${pathId}:start` or `${pathId}:end` */
  key: string
  pathId: string
  at: 'start' | 'end'
  position: LngLat
  /** Where on a line it would join. */
  target: { pathId: string; segment: number; position: LngLat }
  /** How far short it stops. */
  metres: number
}

/** Loose ends further than this from any other line are left alone: most are real dead ends. */
export const LOOSE_END_REACH_METRES = 15
/** Closer than this to a vertex, a join uses the vertex. */
const VERTEX_MARGIN_METRES = 0.5

/** Every path end the app joins to nothing, and the nearest line it could join. */
export function findLooseEnds(paths: PathLine[]): LooseEnd[] {
  const lines = paths.filter((path) => path.points.length >= 2)
  if (lines.length === 0) return []
  const frame = frameAround(lines.flatMap((path) => path.points))
  const network = buildRuleNetwork(
    lines.map((path) => path.points),
    frame,
  )
  const neighbours = neighboursOf(network)
  const local = lines.map((path) => path.points.map(frame.toLocal))

  const loose: LooseEnd[] = []
  lines.forEach((path, pathIndex) => {
    const ids = network.nodeOf[pathIndex]
    for (const at of ['start', 'end'] as const) {
      const vertex = at === 'start' ? 0 : ids.length - 1
      const node = ids[vertex]
      if (neighbours[node].size !== 1) continue
      const [neighbour] = neighbours[node]
      const p = network.nodes[node]

      // Its own line counts too — a loop drawn around a building that stops
      // short of where it began is a loose end — but not the edge it hangs from.
      let best: { pathIndex: number; segment: number; point: Point; metres: number } | null = null
      lines.forEach((_, otherIndex) => {
        const otherIds = network.nodeOf[otherIndex]
        const points = local[otherIndex]
        for (let segment = 0; segment < points.length - 1; segment += 1) {
          const a = otherIds[segment]
          const b = otherIds[segment + 1]
          if (a === b || a === node || b === node || a === neighbour || b === neighbour) continue
          const projection = projectOnSegment(p, points[segment], points[segment + 1])
          if (!best || projection.distance < best.metres) {
            best = { pathIndex: otherIndex, segment, point: projection.point, metres: projection.distance }
          }
        }
      })
      if (!best) continue
      const found = best as { pathIndex: number; segment: number; point: Point; metres: number }
      // Beyond the reach it is taken to be a real dead end.
      if (found.metres > LOOSE_END_REACH_METRES) continue
      loose.push({
        key: `${path.id}:${at}`,
        pathId: path.id,
        at,
        position: path.points[vertex],
        target: {
          pathId: lines[found.pathIndex].id,
          segment: found.segment,
          position: frame.toLngLat(found.point),
        },
        metres: found.metres,
      })
    }
  })
  return loose.sort((a, b) => a.metres - b.metres)
}

/**
 * Adds `position` as a vertex of the line, if it lies on the line and is not
 * a vertex already. Returns the new points, or null when nothing changes.
 */
export function withVertexAt(path: PathLine, position: LngLat): LngLat[] | null {
  if (path.points.length < 2) return null
  const frame = frameAround(path.points)
  const p = frame.toLocal(position)
  const local = path.points.map(frame.toLocal)
  if (local.some((vertex) => distance(vertex, p) <= VERTEX_MARGIN_METRES)) return null
  let best = { segment: -1, metres: Infinity }
  for (let segment = 0; segment < local.length - 1; segment += 1) {
    const metres = projectOnSegment(p, local[segment], local[segment + 1]).distance
    if (metres < best.metres) best = { segment, metres }
  }
  if (best.segment === -1 || best.metres > VERTEX_MARGIN_METRES) return null
  return [...path.points.slice(0, best.segment + 1), position, ...path.points.slice(best.segment + 1)]
}

/** The edits that join a loose end: the line carried on to the target, and a vertex there. */
export function joinEdits(paths: PathLine[], end: LooseEnd): PathLine[] {
  const own = paths.find((path) => path.id === end.pathId)
  const target = paths.find((path) => path.id === end.target.pathId)
  if (!own || !target) return []
  const carry = (points: LngLat[]): LngLat[] =>
    end.at === 'start' ? [end.target.position, ...points] : [...points, end.target.position]

  if (own.id === target.id) {
    // Joining a line to itself: one edit, the vertex added first. Adding it
    // cannot move either end, so carrying the end on afterwards is safe.
    return [{ id: own.id, points: carry(withVertexAt(own, end.target.position) ?? own.points) }]
  }
  const edits: PathLine[] = [{ id: own.id, points: carry(own.points) }]
  const split = withVertexAt(target, end.target.position)
  if (split) edits.push({ id: target.id, points: split })
  return edits
}

/**
 * The edits to existing lines so a new line's ends are vertices of the lines
 * they meet — what publishing a suggested path needs, since its ends were
 * placed on the side of a line rather than on one of its vertices.
 */
export function anchorEdits(paths: PathLine[], newLine: LngLat[]): PathLine[] {
  const edits = new Map<string, PathLine>()
  for (const end of [newLine[0], newLine[newLine.length - 1]]) {
    if (!end) continue
    for (const path of paths) {
      const current = edits.get(path.id) ?? path
      const split = withVertexAt(current, end)
      if (split) {
        edits.set(path.id, { id: path.id, points: split })
        break
      }
    }
  }
  return [...edits.values()]
}

export interface Island {
  /** Paths that no route from the main network can reach. */
  pathIds: string[]
  /** How close it comes to the main network, vertex to line. */
  gapMetres: number
}

/**
 * Parts of the drawn network that the app has cut off from the rest —
 * joined up in themselves, perhaps, but with no line to the main network,
 * so no route can reach them. The main network is the part with the most
 * drawn length.
 */
export function findIslands(paths: PathLine[]): Island[] {
  const lines = paths.filter((path) => path.points.length >= 2)
  if (lines.length === 0) return []
  const frame = frameAround(lines.flatMap((path) => path.points))
  const network = buildRuleNetwork(
    lines.map((path) => path.points),
    frame,
  )
  const component = componentsOf(network)

  const lengthByComponent = new Map<number, number>()
  for (const edge of network.edges) {
    const key = component[edge.a]
    lengthByComponent.set(key, (lengthByComponent.get(key) ?? 0) + edge.length)
  }
  if (lengthByComponent.size <= 1) return []
  const main = [...lengthByComponent.entries()].sort((a, b) => b[1] - a[1])[0][0]

  const local = lines.map((path) => path.points.map(frame.toLocal))
  const lineComponent = network.nodeOf.map((ids) => component[ids[0]])
  const mainLines = local.filter((_, index) => lineComponent[index] === main)
  const lineDistance = (p: Point, points: Point[]) => {
    let best = Infinity
    for (let index = 1; index < points.length; index += 1) {
      best = Math.min(best, projectOnSegment(p, points[index - 1], points[index]).distance)
    }
    return best
  }

  const islands = new Map<number, number[]>()
  lineComponent.forEach((key, index) => {
    if (key === main) return
    islands.set(key, [...(islands.get(key) ?? []), index])
  })
  return [...islands.values()].map((members) => {
    let gap = Infinity
    for (const index of members) {
      for (const p of local[index]) for (const other of mainLines) gap = Math.min(gap, lineDistance(p, other))
    }
    return { pathIds: members.map((index) => lines[index].id), gapMetres: gap }
  })
}
