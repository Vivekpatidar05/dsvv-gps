import { distanceMetres, type LatLng } from './geo'
import {
  NETWORK_REACH_METRES,
  distanceToNetwork,
  nearestNode,
  networkDistancesFrom,
  type CampusGraph,
} from './campus-graph'

/** 1.35 m/s, the pace navigation assumes everywhere else in the app. */
export const WALKING_METRES_PER_MINUTE = 1.35 * 60

/**
 * Allowance for paths that bend.
 *
 * Where the campus paths have not been traced, a straight line is all there
 * is to measure, and nobody walks one: paths go round buildings, lawns and
 * walls. Adding about a third is the usual rule of thumb for a walk between
 * two points in a built-up area, and it keeps an estimate from promising a
 * visitor time they will not have.
 */
const DETOUR_FACTOR = 1.3

interface Anchor {
  /** Nearest network node, if the point is close enough to the paths to use them. */
  node: number | null
  /** Metres from the point to that node. */
  connector: number
}

function anchorOf(graph: CampusGraph | null, point: LatLng): Anchor {
  if (!graph || distanceToNetwork(graph, point) > NETWORK_REACH_METRES) {
    return { node: null, connector: 0 }
  }
  const nearest = nearestNode(graph, point)
  return nearest ? { node: nearest.id, connector: nearest.metres } : { node: null, connector: 0 }
}

/**
 * Walking distance in metres from each origin to each target.
 *
 * Along the campus paths when both ends are on them — the same rule the
 * navigation screen uses to pick campus routing — and otherwise a straight
 * line with the detour allowance. One Dijkstra run per origin, however many
 * targets there are.
 *
 * With `requireAccessible`, paths with steps are left out; if that leaves no
 * way through, the straight-line estimate stands in, because an estimate is
 * still more useful to a planner than no answer.
 */
export function walkingMetresMatrix(
  graph: CampusGraph | null,
  origins: LatLng[],
  targets: LatLng[],
  options: { requireAccessible?: boolean } = {},
): number[][] {
  const targetAnchors = targets.map((target) => anchorOf(graph, target))

  return origins.map((origin) => {
    const anchor = anchorOf(graph, origin)
    const network =
      graph && anchor.node !== null ? networkDistancesFrom(graph, anchor.node, options) : null

    return targets.map((target, index) => {
      const straight = distanceMetres(origin, target) * DETOUR_FACTOR
      const end = targetAnchors[index]
      if (!network || end.node === null) return straight
      const along = network[end.node]
      return Number.isFinite(along) ? anchor.connector + along + end.connector : straight
    })
  })
}

/** Walking minutes for a distance, at the app's standard pace. */
export function walkingMinutes(metres: number): number {
  return metres / WALKING_METRES_PER_MINUTE
}
