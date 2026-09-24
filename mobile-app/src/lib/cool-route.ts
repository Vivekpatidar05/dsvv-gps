import type { LatLng } from './geo'
import {
  findCampusRoute,
  type CampusGraph,
  type CampusRoute,
  type GraphEdge,
} from './campus-graph'

/**
 * Routes that trade a little distance for shade, or for staying dry.
 *
 * The shortest walk is rarely the only sensible one. At two in the afternoon
 * in May, a route two minutes longer that keeps to the shade of buildings
 * and trees is the one a visitor would choose if they knew it existed; in
 * the monsoon, so is one that keeps to covered walkways and off unpaved
 * paths. This finds those, and says what they cost.
 *
 * THE METHOD. Two things are measured along every path: metres, and a second
 * cost — metres in direct sun, or metres out in the rain. No single route is
 * best at both, so every route that is not beaten on both at once is found
 * (the Pareto set), by Martins' multi-objective label-setting algorithm: a
 * Dijkstra that keeps, at each junction, every way of arriving that is not
 * worse in both respects than another. From that set the app offers the
 * route with the least sun (or rain) among those at most a third longer and
 * four minutes more walking — and only when it saves enough to be worth
 * mentioning.
 *
 * Checked against brute force over every simple path by
 * scripts/test-shade.mjs.
 */

export interface ParetoRoute {
  metres: number
  secondary: number
  nodes: number[]
}

interface Label {
  node: number
  metres: number
  secondary: number
  parent: number
}

/** A small binary heap of label indices, ordered by metres then secondary. */
class LabelHeap {
  private readonly items: number[] = []
  private readonly labels: Label[]
  constructor(labels: Label[]) {
    this.labels = labels
  }
  get size(): number {
    return this.items.length
  }
  private before(a: number, b: number): boolean {
    const x = this.labels[a]
    const y = this.labels[b]
    return x.metres < y.metres || (x.metres === y.metres && x.secondary < y.secondary)
  }
  push(index: number): void {
    const items = this.items
    items.push(index)
    let at = items.length - 1
    while (at > 0) {
      const parent = (at - 1) >> 1
      if (!this.before(items[at], items[parent])) break
      ;[items[at], items[parent]] = [items[parent], items[at]]
      at = parent
    }
  }
  pop(): number {
    const items = this.items
    const top = items[0]
    const last = items.pop()!
    if (items.length > 0) {
      items[0] = last
      let at = 0
      for (;;) {
        const left = 2 * at + 1
        const right = left + 1
        let smallest = at
        if (left < items.length && this.before(items[left], items[smallest])) smallest = left
        if (right < items.length && this.before(items[right], items[smallest])) smallest = right
        if (smallest === at) break
        ;[items[at], items[smallest]] = [items[smallest], items[at]]
        at = smallest
      }
    }
    return top
  }
}

const EPSILON = 1e-9

function dominates(a: { metres: number; secondary: number }, b: { metres: number; secondary: number }) {
  return a.metres <= b.metres + EPSILON && a.secondary <= b.secondary + EPSILON
}

/**
 * Every route from `start` to `end` not beaten on both metres and the
 * secondary cost, no longer than `maxMetres`. `cost` gives an edge's
 * secondary cost, or null when the edge may not be used.
 */
export function paretoRoutes(
  graph: CampusGraph,
  start: number,
  end: number,
  cost: (from: number, edge: GraphEdge) => number | null,
  maxMetres: number,
): ParetoRoute[] {
  if (start === end) return [{ metres: 0, secondary: 0, nodes: [start] }]
  const labels: Label[] = [{ node: start, metres: 0, secondary: 0, parent: -1 }]
  const permanent: number[][] = graph.nodes.map(() => [])
  const heap = new LabelHeap(labels)
  heap.push(0)

  // Guards against a pathological network: nothing on a campus comes close.
  const LABEL_LIMIT = 200_000

  while (heap.size > 0 && labels.length < LABEL_LIMIT) {
    const index = heap.pop()
    const label = labels[index]
    if (permanent[label.node].some((other) => dominates(labels[other], label))) continue
    if (permanent[end].some((other) => dominates(labels[other], label))) continue
    permanent[label.node].push(index)
    if (label.node === end) continue

    for (const edge of graph.adjacency[label.node]) {
      const secondary = cost(label.node, edge)
      if (secondary === null) continue
      const metres = label.metres + edge.metres
      if (metres > maxMetres) continue
      const next = { node: edge.to, metres, secondary: label.secondary + secondary, parent: index }
      if (permanent[edge.to].some((other) => dominates(labels[other], next))) continue
      if (permanent[end].some((other) => dominates(labels[other], next))) continue
      labels.push(next)
      heap.push(labels.length - 1)
    }
  }

  return permanent[end]
    .map((index) => {
      const nodes: number[] = []
      for (let at = index; at !== -1; at = labels[at].parent) nodes.unshift(labels[at].node)
      return { metres: labels[index].metres, secondary: labels[index].secondary, nodes }
    })
    .sort((a, b) => a.metres - b.metres)
}

// ---------------------------------------------------------------------------
// Comfort choices
// ---------------------------------------------------------------------------

export interface ComfortContext {
  requireAccessible: boolean
  /**
   * Share of the straight stretch between two nodes that is in direct sun
   * now, 0–1, or null when there is no sun to speak of (night, or no
   * building outlines entered yet).
   */
  sunShare: ((from: number, to: number) => number) | null
  raining: boolean
}

/** Trees keep off most of the sun, not all of it. */
export const TREE_SUN = 0.35

export interface ComfortRoute {
  kind: 'shade' | 'dry'
  route: CampusRoute
  /** Metres further than the shortest route. */
  extraMetres: number
  /** Share of each route walked in the sun — or in the open, for 'dry'. */
  shortestExposed: number
  exposed: number
  /** For 'dry': whether the shortest route uses an unpaved path and this does not. */
  avoidsUnpaved: boolean
}

/** No more than this much longer, as a share of the shortest route… */
const MAX_DETOUR_SHARE = 0.35
/** …and no more than this many metres (about four minutes) longer. */
const MAX_DETOUR_METRES = 320
/** Worth mentioning only if it saves this much exposure, in metres… */
const MIN_SAVING_METRES = 25
/** …and this share of the shortest route's exposure. */
const MIN_SAVING_SHARE = 0.2

function routeOf(graph: CampusGraph, nodes: number[], metres: number): CampusRoute {
  return { coordinates: nodes.map((node) => graph.nodes[node].position), metres, nodes }
}

function exposedMetres(
  graph: CampusGraph,
  nodes: number[],
  secondary: (from: number, edge: GraphEdge) => number | null,
): number {
  let total = 0
  for (let index = 0; index < nodes.length - 1; index += 1) {
    const edge = cheapestEdge(graph, nodes[index], nodes[index + 1])
    if (!edge) continue
    total += secondary(nodes[index], edge) ?? edge.metres
  }
  return total
}

function cheapestEdge(graph: CampusGraph, from: number, to: number): GraphEdge | null {
  let best: GraphEdge | null = null
  for (const edge of graph.adjacency[from]) {
    if (edge.to === to && (!best || edge.metres < best.metres)) best = edge
  }
  return best
}

/**
 * A shadier or drier alternative to the shortest campus route, when there is
 * one worth offering. Returns null for none.
 */
export function comfortAlternative(
  graph: CampusGraph,
  from: LatLng,
  to: LatLng,
  context: ComfortContext,
): ComfortRoute | null {
  const shortest = findCampusRoute(graph, from, to, { requireAccessible: context.requireAccessible })
  if (!shortest || shortest.nodes.length < 2) return null
  const start = shortest.nodes[0]
  const end = shortest.nodes[shortest.nodes.length - 1]
  const maxMetres = Math.min(
    shortest.metres * (1 + MAX_DETOUR_SHARE),
    shortest.metres + MAX_DETOUR_METRES,
  )
  const usable = (edge: GraphEdge) => !context.requireAccessible || edge.isAccessible
  const segmentOf = (edge: GraphEdge) => graph.segments[edge.segment]

  if (context.raining) {
    const wet = (edge: GraphEdge) => (segmentOf(edge)?.isCovered ? 0 : edge.metres)
    const unpaved = (edge: GraphEdge) => segmentOf(edge)?.surface === 'unpaved'
    const shortestUnpaved = pathUses(graph, shortest.nodes, unpaved)
    // Off unpaved paths if possible; if that leaves no way at all, allow them.
    let options = paretoRoutes(
      graph,
      start,
      end,
      (_, edge) => (usable(edge) && !unpaved(edge) ? wet(edge) : null),
      maxMetres,
    )
    if (options.length === 0) {
      options = paretoRoutes(graph, start, end, (_, edge) => (usable(edge) ? wet(edge) : null), maxMetres)
    }
    const best = options.reduce<ParetoRoute | null>(
      (chosen, option) => (!chosen || option.secondary < chosen.secondary ? option : chosen),
      null,
    )
    if (!best) return null
    const shortestWet = exposedMetres(graph, shortest.nodes, (_, edge) => wet(edge))
    const avoidsUnpaved = shortestUnpaved && !pathUses(graph, best.nodes, unpaved)
    const saving = shortestWet - best.secondary
    if (!avoidsUnpaved && (saving < MIN_SAVING_METRES || saving < MIN_SAVING_SHARE * shortestWet)) {
      return null
    }
    return {
      kind: 'dry',
      route: routeOf(graph, best.nodes, best.metres),
      extraMetres: best.metres - shortest.metres,
      shortestExposed: shortest.metres > 0 ? shortestWet / shortest.metres : 0,
      exposed: best.metres > 0 ? best.secondary / best.metres : 0,
      avoidsUnpaved,
    }
  }

  const sunShare = context.sunShare
  if (!sunShare) return null
  const sunny = (from: number, edge: GraphEdge) => {
    const segment = segmentOf(edge)
    if (segment?.isCovered) return 0
    const lit = edge.metres * sunShare(from, edge.to)
    return segment?.isTreeLined ? lit * TREE_SUN : lit
  }
  const options = paretoRoutes(
    graph,
    start,
    end,
    (from, edge) => (usable(edge) ? sunny(from, edge) : null),
    maxMetres,
  )
  const best = options.reduce<ParetoRoute | null>(
    (chosen, option) => (!chosen || option.secondary < chosen.secondary ? option : chosen),
    null,
  )
  if (!best) return null
  const shortestSun = exposedMetres(graph, shortest.nodes, sunny)
  const saving = shortestSun - best.secondary
  if (saving < MIN_SAVING_METRES || saving < MIN_SAVING_SHARE * shortestSun) return null
  return {
    kind: 'shade',
    route: routeOf(graph, best.nodes, best.metres),
    extraMetres: best.metres - shortest.metres,
    shortestExposed: shortest.metres > 0 ? shortestSun / shortest.metres : 0,
    exposed: best.metres > 0 ? best.secondary / best.metres : 0,
    avoidsUnpaved: false,
  }
}

function pathUses(graph: CampusGraph, nodes: number[], test: (edge: GraphEdge) => boolean): boolean {
  for (let index = 0; index < nodes.length - 1; index += 1) {
    const edge = cheapestEdge(graph, nodes[index], nodes[index + 1])
    if (edge && test(edge)) return true
  }
  return false
}
