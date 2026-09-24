import { nodeDegree, type CampusGraph } from './campus-graph'
import {
  angleBetween,
  bearingOf,
  fromLocal,
  nodePairKey,
  type FilterEstimate,
  type FilterGraph,
  type GraphParticleFilter,
} from './particle-filter'

/**
 * Watches a walker against a campus route using the particle filter's belief
 * rather than a single GPS fix.
 *
 * LEAVING THE ROUTE. The question is not "how far is the last fix from the
 * line" but "how much of the belief is still on the route". Right after a
 * junction the cloud of particles splits between the branches, and within a
 * few steps the heading has taken the weight off every branch the walker did
 * not take. Once less than a quarter of it is on the route, the best estimate
 * is itself off the line, and both stay true for a few metres of walking, the
 * walker has left — typically a few metres past the junction, where the old
 * rule needed 35 m. The few metres are what keep a stride estimated a little
 * long, which can carry the belief past a junction just before the walker
 * reaches it, from counting as a wrong turn.
 *
 * Two more guards against a false alarm, since a false "you have left the
 * route" is worse than a late true one: nothing is decided while the belief
 * is unsure of itself, and a compass that is trusted and points clearly down
 * the route's next branch — the walker turning exactly where the route
 * turns — overrules a belief that ran on ahead of them.
 *
 * JUNCTIONS. A node on the route where three or more paths meet is a choice
 * only if one of the other paths leaves in a genuinely different direction.
 * Hand-traced lines overlap: two drawn along one walkway, or a fork at a few
 * degrees, meet at a "junction" whose branches all run the same way, and no
 * visitor can take the wrong one of those — on DSVV's own network most
 * junctions are of this kind. A real choice is settled exactly once per
 * route: correct once the walker is a few metres past it and still on the
 * route, wrong if they leave the route there. These outcomes are what the
 * dashboard's wayfinding page aggregates into "where visitors take wrong
 * turns".
 *
 * PARALLEL PATHS. An estimate on a path running alongside the route a few
 * metres away is not evidence of a wrong turn — GPS cannot tell two parallel
 * walkways apart, and being on the other one of them is not something to
 * announce. Leaving is declared there only once the estimate is well clear
 * of the route.
 *
 * The walker usually starts a little way off the network — at a door, in a
 * car park — and the first few metres are spent reaching the route. Nothing
 * is judged until the estimate has joined the line, and nothing in the last
 * few metres before the destination, where the path to the door is untraced.
 */

export interface JunctionOutcome {
  latitude: number
  longitude: number
  correct: boolean
}

export interface WatchResult {
  /** The walker has left the route: plan a new one from the estimate. */
  offRoute: boolean
  /** Junctions settled by this update. */
  junctions: JunctionOutcome[]
  /** Where the walker left the route — the junction, when there was one. */
  deviation: { latitude: number; longitude: number } | null
}

/**
 * The estimate must be this close to the line, and this confident, on
 * JOIN_UPDATES updates in a row before anything is judged — so a belief still
 * settling from a bad first fix cannot raise an alarm.
 */
const JOIN_METRES = 4
const JOIN_CONFIDENCE = 0.7
const JOIN_UPDATES = 3
/** A particle this close to the line counts as on it, whichever edge it is on. */
const ON_ROUTE_METRES = 2.5
/** The estimate itself must be at least this far off before leaving is declared. */
const OFF_ESTIMATE_METRES = 3
/** Below this share of the belief on the route, an update counts against it. */
const OFF_MASS = 0.25
/** Above this, the count starts again. */
const ON_MASS = 0.5
/** Consecutive updates against, before the walker is declared off the route. */
const OFF_STRIKES = 2
/** And metres walked while it held. */
const OFF_PERSIST_METRES = 3
/**
 * Where the route turns and the belief says the walker carried straight on,
 * the evidence is weaker: walking straight past a junction looks the same as
 * not having reached it yet, until the walker has gone on long enough that
 * they would have turned. So those need more walking before they count.
 */
const OFF_PERSIST_TURNING_METRES = 5
/**
 * Extra walking required when the compass is not trusted — a phone in a
 * pocket. Without it the cloud splits evenly at every junction and only GPS
 * can tell the branches apart, which takes the best part of twenty metres;
 * deciding sooner would be guessing. Scaled by how little the compass is
 * trusted, so a phone in the hand keeps the quick answer.
 */
const OFF_PERSIST_NO_COMPASS_METRES = 15
/** And the share of belief left on the route must be this much lower. */
const OFF_MASS_NO_COMPASS_DROP = 0.1
/** Compass trust at or above which no extra evidence is asked for. */
const TRUSTED = 0.8
/** A route bends this much at a junction to count as turning there. */
const TURNING_DEGREES = 30
/** A branch must leave at least this far from the route's own directions to be a choice. */
const CHOICE_DEGREES = 25
/** Running within this angle of the route counts as alongside it. */
const PARALLEL_DEGREES = 25
/** How far clear of the route an estimate on a parallel path must be. */
const OFF_PARALLEL_METRES = 8
/** A junction counts as passed correctly this far beyond it. */
const PASSED_METRES = 5
/** How much of the belief must be on the route to call a junction correct. */
const PASSED_MASS = 0.6
/** Near the destination nothing is judged. */
const ARRIVAL_ZONE_METRES = 12
/** Below this confidence the estimate is not sure enough to act on. */
const DECIDE_CONFIDENCE = 0.6
/** Compass trust needed before it may overrule the belief. */
const VETO_TRUST = 0.5
/** Within this many degrees of the route's next branch, the compass says "on route". */
const VETO_DEGREES = 35

interface Junction {
  node: number
  along: number
  settled: boolean
  /** Bearing of the route leaving this junction. */
  leaving: number
  /** Whether the route changes direction here. */
  turning: boolean
}

export class RouteWatcher {
  private readonly graph: FilterGraph
  private readonly routeEdges = new Set<number>()
  private readonly lineX: number[] = []
  private readonly lineY: number[] = []
  private readonly cumulative: number[] = []
  private readonly total: number
  private readonly junctions: Junction[] = []
  private joined = false
  private joining = 0
  private strikes = 0
  /** Walked distance when the current run of strikes began. */
  private strikesFrom = 0
  private lastOnProgress = 0
  /** The last few compass readings, as unit vectors, for a steady average. */
  private readonly headings: { x: number; y: number }[] = []
  private latestHeading: number | null = null

  constructor(graph: FilterGraph, campus: CampusGraph, routeNodes: number[]) {
    this.graph = graph

    for (let index = 0; index < routeNodes.length; index += 1) {
      const node = routeNodes[index]
      this.lineX.push(graph.nodeX[node])
      this.lineY.push(graph.nodeY[node])
      this.cumulative.push(
        index === 0
          ? 0
          : this.cumulative[index - 1] +
              Math.hypot(
                graph.nodeX[node] - graph.nodeX[routeNodes[index - 1]],
                graph.nodeY[node] - graph.nodeY[routeNodes[index - 1]],
              ),
      )
      if (index > 0) {
        for (const edge of graph.edgesByNodes.get(nodePairKey(routeNodes[index - 1], node)) ?? []) {
          this.routeEdges.add(edge)
        }
      }
    }
    this.total = this.cumulative[this.cumulative.length - 1] ?? 0

    for (let index = 1; index < routeNodes.length - 1; index += 1) {
      const node = routeNodes[index]
      if (nodeDegree(campus, node) < 3) continue
      const previous = routeNodes[index - 1]
      const next = routeNodes[index + 1]
      const bearingTo = (other: number) =>
        bearingOf(graph.nodeX[other] - graph.nodeX[node], graph.nodeY[other] - graph.nodeY[node])
      const leaving = bearingTo(next)
      const back = bearingTo(previous)
      const choice = [...new Set(campus.adjacency[node].map((edge) => edge.to))].some(
        (other) =>
          other !== previous &&
          other !== next &&
          angleBetween(bearingTo(other), leaving) >= CHOICE_DEGREES &&
          angleBetween(bearingTo(other), back) >= CHOICE_DEGREES,
      )
      if (!choice) continue
      this.junctions.push({
        node,
        along: this.cumulative[index],
        settled: false,
        leaving,
        turning: angleBetween((back + 180) % 360, leaving) >= TURNING_DEGREES,
      })
    }
  }

  /** Bearing of the route line at a point `along` metres from its start. */
  private routeBearingAt(along: number): number {
    let index = 1
    while (index < this.cumulative.length - 1 && this.cumulative[index] < along) index += 1
    return bearingOf(
      this.lineX[index] - this.lineX[index - 1],
      this.lineY[index] - this.lineY[index - 1],
    )
  }

  /** Feeds a compass reading taken with a step. */
  noteHeading(heading: number | null): void {
    if (heading === null || !Number.isFinite(heading)) return
    this.latestHeading = heading
    const radians = (heading * Math.PI) / 180
    this.headings.push({ x: Math.sin(radians), y: Math.cos(radians) })
    if (this.headings.length > 3) this.headings.shift()
  }

  /** Circular mean of the recent compass readings, or null with none. */
  private steadyHeading(): number | null {
    if (this.headings.length === 0) return null
    let x = 0
    let y = 0
    for (const heading of this.headings) {
      x += heading.x
      y += heading.y
    }
    if (Math.hypot(x, y) < 1e-6) return null
    return bearingOf(x, y)
  }

  /** Nearest point of the route to local (x, y): how far off it, and how far along. */
  locate(x: number, y: number): { distance: number; along: number } {
    let best = { distance: Infinity, along: 0 }
    for (let index = 0; index < this.lineX.length - 1; index += 1) {
      const ax = this.lineX[index]
      const ay = this.lineY[index]
      const dx = this.lineX[index + 1] - ax
      const dy = this.lineY[index + 1] - ay
      const lengthSquared = dx * dx + dy * dy
      const t =
        lengthSquared === 0
          ? 0
          : Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / lengthSquared))
      const distance = Math.hypot(x - (ax + t * dx), y - (ay + t * dy))
      if (distance < best.distance) {
        best = {
          distance,
          along: this.cumulative[index] + t * Math.sqrt(lengthSquared),
        }
      }
    }
    return best
  }

  /**
   * `walkedMetres` is the distance walked since navigation began, from the
   * step counter — only its differences matter.
   */
  update(
    filter: GraphParticleFilter,
    estimate: FilterEstimate | null,
    walkedMetres: number,
  ): WatchResult {
    const none: WatchResult = { offRoute: false, junctions: [], deviation: null }
    if (!estimate || this.lineX.length < 2) return none

    const here = this.locate(estimate.x, estimate.y)
    if (!this.joined) {
      const settled = here.distance <= JOIN_METRES && estimate.confidence >= JOIN_CONFIDENCE
      this.joining = settled ? this.joining + 1 : 0
      if (this.joining < JOIN_UPDATES) return none
      this.joined = true
    }

    const settled: JunctionOutcome[] = []
    const massOnRoute = filter.massWhere(
      (edge, x, y) => this.routeEdges.has(edge) || this.locate(x, y).distance <= ON_ROUTE_METRES,
    )

    if (here.distance <= OFF_ESTIMATE_METRES) {
      this.lastOnProgress = here.along
      if (massOnRoute >= PASSED_MASS) {
        for (const junction of this.junctions) {
          if (!junction.settled && here.along >= junction.along + PASSED_METRES) {
            junction.settled = true
            settled.push({ ...this.positionOf(junction.node), correct: true })
          }
        }
      }
    }

    // The last junction the walker reached while still on the route is where
    // they would have gone wrong.
    let where: Junction | null = null
    for (const junction of this.junctions) {
      if (junction.along <= this.lastOnProgress + PASSED_METRES) where = junction
    }

    // No doubt at all above TRUSTED; full doubt at no trust.
    const doubt = Math.min(1, Math.max(0, (TRUSTED - filter.headingTrust) / TRUSTED))
    const nearEnd = this.total - here.along <= ARRIVAL_ZONE_METRES
    const edgeBearing = this.graph.edges[estimate.edge].bearing
    const routeBearing = this.routeBearingAt(here.along)
    const parallel =
      Math.min(
        angleBetween(edgeBearing, routeBearing),
        angleBetween((edgeBearing + 180) % 360, routeBearing),
      ) < PARALLEL_DEGREES
    const looksOff =
      !nearEnd &&
      massOnRoute < OFF_MASS - OFF_MASS_NO_COMPASS_DROP * doubt &&
      here.distance >= (parallel ? OFF_PARALLEL_METRES : OFF_ESTIMATE_METRES)
    if (looksOff && this.compassSaysOnRoute(filter, estimate, where)) {
      this.strikes = 0
    } else if (looksOff && estimate.confidence >= DECIDE_CONFIDENCE) {
      if (this.strikes === 0) this.strikesFrom = walkedMetres
      this.strikes += 1
    } else if (massOnRoute > ON_MASS || here.distance < OFF_ESTIMATE_METRES) {
      this.strikes = 0
    }

    const persist =
      (where?.turning ? OFF_PERSIST_TURNING_METRES : OFF_PERSIST_METRES) +
      OFF_PERSIST_NO_COMPASS_METRES * doubt
    if (this.strikes < OFF_STRIKES || walkedMetres - this.strikesFrom < persist) {
      return { offRoute: false, junctions: settled, deviation: null }
    }
    if (where && !where.settled) {
      where.settled = true
      settled.push({ ...this.positionOf(where.node), correct: false })
    }

    return {
      offRoute: true,
      junctions: settled,
      deviation: where
        ? this.positionOf(where.node)
        : { latitude: estimate.latitude, longitude: estimate.longitude },
    }
  }

  /**
   * True when a trusted compass points down the route's branch out of the
   * junction just passed, and not the way the estimate is going: the walker
   * turned where the route turns, and the belief had simply run ahead.
   */
  private compassSaysOnRoute(
    filter: GraphParticleFilter,
    estimate: FilterEstimate,
    junction: Junction | null,
  ): boolean {
    if (!junction || filter.headingTrust < VETO_TRUST) return false
    // The steady average speaks for the last few steps; the latest reading
    // catches the turn itself, the one step where the average still lags.
    for (const heading of [this.steadyHeading(), this.latestHeading]) {
      if (heading === null) continue
      const towardRoute = angleBetween(heading, junction.leaving) <= VETO_DEGREES
      const awayFromEstimate =
        estimate.bearing === null || angleBetween(heading, estimate.bearing) > VETO_DEGREES
      if (towardRoute && awayFromEstimate) return true
    }
    return false
  }

  private positionOf(node: number): { latitude: number; longitude: number } {
    return fromLocal(this.graph.projection, this.graph.nodeX[node], this.graph.nodeY[node])
  }
}
