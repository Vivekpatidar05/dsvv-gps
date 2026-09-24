import { distance, projectOnSegment, type Frame, type LngLat, type Point } from './geo'
import { buildRuleNetwork } from './network-rules'

/**
 * Which mapped path a recorded walk was on, point by point — or that it was
 * on none of them.
 *
 * GPS on a phone wanders by several metres, so "the nearest path" to each
 * point is a poor answer: at a junction it flickers between branches, and a
 * single bad fix twenty metres out looks like a walk across the lawn. The
 * standard answer is the hidden Markov model of Newson and Krumm (2009):
 *
 *   hidden states   a position on one of the paths near each GPS point;
 *   emission        how likely the fix is from there — a normal curve in the
 *                   distance, GPS error being roughly normal;
 *   transition      how likely the step from one position to the next — high
 *                   when the distance along the paths matches the straight
 *                   distance between the fixes, low when the paths would
 *                   need a long detour to join them;
 *
 * and the Viterbi algorithm picks the single most likely sequence.
 *
 * Added here: one extra state, OFF, for "not on any mapped path". Its
 * emission is flat — as likely at 20 m from the network as at 200 m — and
 * stepping into or out of it carries a penalty, so it takes several fixes
 * in a row well away from every path to switch to it. One stray fix does not.
 * Runs of OFF are what the dashboard offers as paths nobody has mapped yet.
 *
 * Pure, and checked by scripts/test-path-suggestions.mjs.
 */

export interface NetworkEdge {
  a: number
  b: number
  length: number
  /** The campus_paths row this was drawn on. */
  pathId: string
}

export interface Network {
  nodes: Point[]
  edges: NetworkEdge[]
  /** adjacency[node] lists [neighbour, metres]. */
  adjacency: [number, number][][]
}

/**
 * The network the mobile app routes on, built by its own rules (see
 * network-rules.ts) — matching against anything else would disagree with
 * the routes visitors are actually given.
 */
export function buildNetwork(lines: { id: string; points: LngLat[] }[], frame: Frame): Network {
  const rules = buildRuleNetwork(
    lines.map((line) => line.points),
    frame,
  )
  const adjacency: [number, number][][] = rules.nodes.map(() => [])
  const edges = rules.edges.map((edge) => {
    adjacency[edge.a].push([edge.b, edge.length])
    adjacency[edge.b].push([edge.a, edge.length])
    return { a: edge.a, b: edge.b, length: edge.length, pathId: lines[edge.line].id }
  })
  return { nodes: rules.nodes, edges, adjacency }
}

export interface MatchOptions {
  /** Standard deviation of GPS error, metres. */
  sigma: number
  /** Only paths this close to a fix are candidates for it. */
  searchRadius: number
  /** At most this many candidate positions per fix. */
  maxCandidates: number
  /**
   * The flat OFF emission equals the on-path one at this distance: further
   * from every path than this, a fix on its own favours OFF.
   */
  offDistance: number
  /** Scale of the penalty for route distance differing from straight distance. */
  beta: number
  /** Probability of stepping off the network between two fixes. */
  leave: number
  /** Probability of stepping back on. */
  join: number
}

export const DEFAULT_MATCH: MatchOptions = {
  sigma: 8,
  searchRadius: 40,
  maxCandidates: 6,
  offDistance: 18,
  beta: 6,
  leave: 0.02,
  join: 0.1,
}

export type MatchedPoint =
  | { kind: 'on'; edge: number; point: Point; along: number; offset: number }
  | { kind: 'off' }

interface Candidate {
  edge: number
  point: Point
  /** Metres from edge.a along the edge. */
  along: number
  offset: number
}

/** A grid of edges by the cells their bounding box (plus a margin) covers. */
function edgeIndex(network: Network, cell: number) {
  const grid = new Map<string, number[]>()
  network.edges.forEach((edge, index) => {
    const a = network.nodes[edge.a]
    const b = network.nodes[edge.b]
    const x0 = Math.floor(Math.min(a.x, b.x) / cell)
    const x1 = Math.floor(Math.max(a.x, b.x) / cell)
    const y0 = Math.floor(Math.min(a.y, b.y) / cell)
    const y1 = Math.floor(Math.max(a.y, b.y) / cell)
    for (let x = x0; x <= x1; x += 1) {
      for (let y = y0; y <= y1; y += 1) {
        const key = `${x},${y}`
        const bucket = grid.get(key)
        if (bucket) bucket.push(index)
        else grid.set(key, [index])
      }
    }
  })
  return (p: Point): Set<number> => {
    const found = new Set<number>()
    const cx = Math.floor(p.x / cell)
    const cy = Math.floor(p.y / cell)
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        for (const index of grid.get(`${cx + dx},${cy + dy}`) ?? []) found.add(index)
      }
    }
    return found
  }
}

/** Shortest distances along the network from one node, computed on demand. */
function distanceCache(network: Network) {
  const cache = new Map<number, Float64Array>()
  return (source: number): Float64Array => {
    const known = cache.get(source)
    if (known) return known
    const dist = new Float64Array(network.nodes.length).fill(Infinity)
    dist[source] = 0
    // Binary heap of [distance, node].
    const heap: [number, number][] = [[0, source]]
    const push = (item: [number, number]) => {
      heap.push(item)
      let i = heap.length - 1
      while (i > 0) {
        const parent = (i - 1) >> 1
        if (heap[parent][0] <= heap[i][0]) break
        ;[heap[parent], heap[i]] = [heap[i], heap[parent]]
        i = parent
      }
    }
    const pop = (): [number, number] => {
      const top = heap[0]
      const last = heap.pop()!
      if (heap.length > 0) {
        heap[0] = last
        let i = 0
        for (;;) {
          const left = 2 * i + 1
          const right = left + 1
          let smallest = i
          if (left < heap.length && heap[left][0] < heap[smallest][0]) smallest = left
          if (right < heap.length && heap[right][0] < heap[smallest][0]) smallest = right
          if (smallest === i) break
          ;[heap[smallest], heap[i]] = [heap[i], heap[smallest]]
          i = smallest
        }
      }
      return top
    }
    while (heap.length > 0) {
      const [d, node] = pop()
      if (d > dist[node]) continue
      for (const [next, length] of network.adjacency[node]) {
        const candidate = d + length
        if (candidate < dist[next]) {
          dist[next] = candidate
          push([candidate, next])
        }
      }
    }
    cache.set(source, dist)
    return dist
  }
}

/**
 * A matcher for one network. It keeps its spatial index and the distances it
 * has worked out between junctions, so matching many walks against the same
 * paths does that work once.
 *
 * The matcher returns the most likely position on the network — or OFF — for
 * every fix of a walk, in order. Walks are in the same local metres as the
 * network.
 */
export function createMatcher(
  network: Network,
  options: MatchOptions = DEFAULT_MATCH,
): (trace: Point[]) => MatchedPoint[] {
  const nearbyEdges = edgeIndex(network, options.searchRadius)
  const shortest = distanceCache(network)
  return (trace) => matchWith(network, trace, options, nearbyEdges, shortest)
}

function matchWith(
  network: Network,
  trace: Point[],
  options: MatchOptions,
  nearbyEdges: (p: Point) => Set<number>,
  shortest: (source: number) => Float64Array,
): MatchedPoint[] {
  if (trace.length === 0) return []
  const { sigma, searchRadius, maxCandidates, offDistance, beta, leave, join } = options

  const emission = (offset: number) => -0.5 * (offset / sigma) ** 2
  const offEmission = emission(offDistance)
  const stayOn = Math.log(1 - leave)
  const stepOff = Math.log(leave)
  const stepOn = Math.log(join)
  const stayOff = Math.log(1 - join)

  const candidatesOf = (p: Point): Candidate[] => {
    const found: Candidate[] = []
    for (const index of nearbyEdges(p)) {
      const edge = network.edges[index]
      const a = network.nodes[edge.a]
      const b = network.nodes[edge.b]
      const projection = projectOnSegment(p, a, b)
      if (projection.distance > searchRadius) continue
      found.push({
        edge: index,
        point: projection.point,
        along: projection.t * edge.length,
        offset: projection.distance,
      })
    }
    found.sort((x, y) => x.offset - y.offset)
    return found.slice(0, maxCandidates)
  }

  const routeDistance = (from: Candidate, to: Candidate): number => {
    const e1 = network.edges[from.edge]
    const e2 = network.edges[to.edge]
    if (from.edge === to.edge) return Math.abs(to.along - from.along)
    let best = Infinity
    const starts: [number, number][] = [
      [e1.a, from.along],
      [e1.b, e1.length - from.along],
    ]
    const ends: [number, number][] = [
      [e2.a, to.along],
      [e2.b, e2.length - to.along],
    ]
    for (const [u, du] of starts) {
      const dist = shortest(u)
      for (const [v, dv] of ends) best = Math.min(best, du + dist[v] + dv)
    }
    return best
  }

  // Viterbi. Column t holds, for each candidate and then OFF, the best log
  // probability of any state sequence ending there, and where it came from.
  const columns: Candidate[][] = []
  const scores: Float64Array[] = []
  const back: Int32Array[] = []

  for (let t = 0; t < trace.length; t += 1) {
    const candidates = candidatesOf(trace[t])
    columns.push(candidates)
    const count = candidates.length + 1 // + OFF, always last
    const score = new Float64Array(count).fill(-Infinity)
    const from = new Int32Array(count).fill(-1)

    if (t === 0) {
      candidates.forEach((candidate, i) => {
        score[i] = emission(candidate.offset)
      })
      score[count - 1] = offEmission + stepOff
    } else {
      const previous = columns[t - 1]
      const previousScore = scores[t - 1]
      const straight = distance(trace[t - 1], trace[t])
      const previousOff = previous.length

      candidates.forEach((candidate, i) => {
        let best = -Infinity
        let bestFrom = -1
        previous.forEach((before, j) => {
          if (previousScore[j] === -Infinity) return
          const route = routeDistance(before, candidate)
          if (!Number.isFinite(route)) return
          const value = previousScore[j] + stayOn - Math.abs(straight - route) / beta
          if (value > best) {
            best = value
            bestFrom = j
          }
        })
        const fromOff = previousScore[previousOff] + stepOn
        if (fromOff > best) {
          best = fromOff
          bestFrom = previousOff
        }
        score[i] = best + emission(candidate.offset)
        from[i] = bestFrom
      })

      let bestOff = previousScore[previousOff] + stayOff
      let bestOffFrom = previousOff
      previous.forEach((_, j) => {
        const value = previousScore[j] + stepOff
        if (value > bestOff) {
          bestOff = value
          bestOffFrom = j
        }
      })
      score[count - 1] = bestOff + offEmission
      from[count - 1] = bestOffFrom
    }
    scores.push(score)
    back.push(from)
  }

  // Walk back from the best final state.
  const last = scores.length - 1
  let state = 0
  for (let i = 1; i < scores[last].length; i += 1) {
    if (scores[last][i] > scores[last][state]) state = i
  }
  const result: MatchedPoint[] = new Array(trace.length)
  for (let t = last; t >= 0; t -= 1) {
    const candidates = columns[t]
    if (state >= candidates.length) {
      result[t] = { kind: 'off' }
    } else {
      const candidate = candidates[state]
      result[t] = {
        kind: 'on',
        edge: candidate.edge,
        point: candidate.point,
        along: candidate.along,
        offset: candidate.offset,
      }
    }
    state = back[t][state]
    // The OFF index differs between columns; translate "OFF" into this one.
    if (t > 0 && state === -1) state = columns[t - 1].length
  }
  return result
}
