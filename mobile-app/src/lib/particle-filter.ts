import type { CampusGraph } from './campus-graph'

/**
 * Where on the campus paths the walker is, from steps, heading and GPS
 * together.
 *
 * WHY. Raw GPS under trees wanders ten or twenty metres and arrives once a
 * second, so the navigation screen could only notice a wrong turn once a
 * walker was 35 m from the route, three fixes running. Steps and heading
 * arrive twice a second and do not wander; GPS does not drift the way counted
 * steps do. A particle filter uses each for what it is good at.
 *
 * HOW. The belief about where the walker is, is a cloud of a few hundred
 * guesses ("particles"), each a point on a path, heading one way along it.
 *
 *   A step        moves every particle forward by the step's length, plus a
 *                 little noise. At a junction each particle picks a branch
 *                 at random — so the cloud splits across every branch.
 *                 Each particle also carries its own guess at how far off
 *                 the step-length estimate is; GPS keeps the particles whose
 *                 guess is right, so a stride estimated 10% long stops
 *                 carrying the belief past junctions the walker has not
 *                 reached yet.
 *   The heading   reweights them: particles travelling the way the phone is
 *                 pointing gain weight, the rest lose it. Within a few steps
 *                 of a junction the branch the walker did not take has
 *                 almost no weight left.
 *   A GPS fix     reweights them by distance from the fix, and a few fresh
 *                 particles are dropped near it, so a belief that has gone
 *                 wrong is always able to recover. A fix that lands far
 *                 from a confident belief is treated as the jump it usually
 *                 is under trees — heard, but not allowed to drag the whole
 *                 cloud onto another path — unless the next fixes agree.
 *
 * Weights are then resampled: heavy particles are copied, light ones
 * dropped. What comes out is the densest part of the cloud, snapped onto the
 * path it lies on.
 *
 * Because particles live only on the path network, the estimate can never be
 * inside a building or across a hedge — and because the cloud can hold more
 * than one hypothesis at once, a junction does not have to be guessed at: the
 * evidence decides.
 *
 * Everything here is plain arithmetic in local metres, with no React Native
 * imports, so scripts/test-positioning.mjs runs it in Node against simulated
 * walks and measures it.
 */

// ---------------------------------------------------------------------------
// Local coordinates
// ---------------------------------------------------------------------------

/** A flat metre grid centred on the campus. Across a kilometre the error is millimetres. */
export interface LocalProjection {
  lat0: number
  lng0: number
  metresPerLat: number
  metresPerLng: number
}

export function makeProjection(latitude: number, longitude: number): LocalProjection {
  const metresPerLat = 111_320
  return {
    lat0: latitude,
    lng0: longitude,
    metresPerLat,
    metresPerLng: metresPerLat * Math.cos((latitude * Math.PI) / 180),
  }
}

export function toLocal(
  projection: LocalProjection,
  latitude: number,
  longitude: number,
): { x: number; y: number } {
  return {
    x: (longitude - projection.lng0) * projection.metresPerLng,
    y: (latitude - projection.lat0) * projection.metresPerLat,
  }
}

export function fromLocal(
  projection: LocalProjection,
  x: number,
  y: number,
): { latitude: number; longitude: number } {
  return {
    latitude: projection.lat0 + y / projection.metresPerLat,
    longitude: projection.lng0 + x / projection.metresPerLng,
  }
}

/** Bearing of a local vector, degrees clockwise from north. */
export function bearingOf(dx: number, dy: number): number {
  return ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360
}

/** Smallest angle between two bearings, 0–180. */
export function angleBetween(a: number, b: number): number {
  const difference = Math.abs(((a - b) % 360) + 360) % 360
  return difference > 180 ? 360 - difference : difference
}

// ---------------------------------------------------------------------------
// The graph as the filter sees it
// ---------------------------------------------------------------------------

export interface FilterEdge {
  a: number
  b: number
  length: number
  /** Unit vector from a to b. */
  ux: number
  uy: number
  /** Bearing from a to b. */
  bearing: number
  /** Index into CampusGraph.segments — which drawn path this belongs to. */
  segment: number
}

export interface FilterGraph {
  projection: LocalProjection
  nodeX: Float64Array
  nodeY: Float64Array
  edges: FilterEdge[]
  /** Every edge id touching each node. */
  nodeEdges: number[][]
  /** `${min}-${max}` of two node ids -> the edges joining them. */
  edgesByNodes: Map<string, number[]>
}

export function nodePairKey(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`
}

/** Turns the routing graph into undirected edges in local metres. */
export function buildFilterGraph(graph: CampusGraph): FilterGraph {
  const count = graph.nodes.length
  let latSum = 0
  let lngSum = 0
  for (const node of graph.nodes) {
    lngSum += node.position[0]
    latSum += node.position[1]
  }
  const projection = makeProjection(
    count > 0 ? latSum / count : 0,
    count > 0 ? lngSum / count : 0,
  )

  const nodeX = new Float64Array(count)
  const nodeY = new Float64Array(count)
  graph.nodes.forEach((node, index) => {
    const local = toLocal(projection, node.position[1], node.position[0])
    nodeX[index] = local.x
    nodeY[index] = local.y
  })

  const edges: FilterEdge[] = []
  const nodeEdges: number[][] = Array.from({ length: count }, () => [])
  const edgesByNodes = new Map<string, number[]>()

  graph.adjacency.forEach((list, a) => {
    for (const entry of list) {
      // Each undirected edge is listed from both ends; keep one copy.
      if (entry.to <= a) continue
      const b = entry.to
      const dx = nodeX[b] - nodeX[a]
      const dy = nodeY[b] - nodeY[a]
      const length = Math.hypot(dx, dy)
      if (length < 0.01) continue

      const id = edges.length
      edges.push({
        a,
        b,
        length,
        ux: dx / length,
        uy: dy / length,
        bearing: bearingOf(dx, dy),
        segment: entry.segment,
      })
      nodeEdges[a].push(id)
      nodeEdges[b].push(id)
      const key = nodePairKey(a, b)
      const existing = edgesByNodes.get(key)
      if (existing) existing.push(id)
      else edgesByNodes.set(key, [id])
    }
  })

  return { projection, nodeX, nodeY, edges, nodeEdges, edgesByNodes }
}

/** Shortest distance from a local point to an edge, and where along it. */
export function projectOntoEdge(
  graph: FilterGraph,
  edgeId: number,
  x: number,
  y: number,
): { along: number; distance: number } {
  const edge = graph.edges[edgeId]
  const ax = graph.nodeX[edge.a]
  const ay = graph.nodeY[edge.a]
  const t = Math.min(edge.length, Math.max(0, (x - ax) * edge.ux + (y - ay) * edge.uy))
  const px = ax + edge.ux * t
  const py = ay + edge.uy * t
  return { along: t, distance: Math.hypot(x - px, y - py) }
}

// ---------------------------------------------------------------------------
// The filter
// ---------------------------------------------------------------------------

export interface FilterEstimate {
  x: number
  y: number
  latitude: number
  longitude: number
  /** The edge the estimate lies on, and metres from its node `a`. */
  edge: number
  along: number
  /** Direction of travel, degrees from north, once the cloud agrees on one. */
  bearing: number | null
  /** Share of the belief within CONFIDENCE_METRES of the estimate, 0–1. */
  confidence: number
}

export interface ParticleFilterOptions {
  particles?: number
  /** A source of uniform [0, 1) numbers — seeded in tests. */
  random?: () => number
}

/** Step lengths vary; so does the estimate of them. */
const STEP_NOISE = 0.12
/** Spread of the particles' guesses at the stride-length error, and its limits. */
const SCALE_SPREAD = 0.1
const SCALE_MIN = 0.75
const SCALE_MAX = 1.3
/** How far a particle's stride guess drifts each step, so the cloud keeps options. */
const SCALE_DRIFT = 0.004
/**
 * A fix further than this from a confident estimate — and further than
 * JUMP_SIGMAS of its own claimed accuracy — is probably a jump. It is used,
 * but with its accuracy widened to the distance, until JUMP_PATIENCE such
 * fixes in a row say the walker really is over there.
 */
const JUMP_METRES = 20
const JUMP_SIGMAS = 2.5
const JUMP_PATIENCE = 3
/** Per step, the chance a particle assumes the walker turned round. */
const TURN_BACK = 0.01
/** GPS never fully rules a particle out: fixes can be wildly wrong under trees. */
const GPS_FLOOR = 0.03
/** Best and worst GPS error we believe, in metres. */
const GPS_SIGMA_MIN = 5
const GPS_SIGMA_MAX = 50
/**
 * GPS error is not fresh each second: a fix that is 6 m east is usually
 * followed by another 6 m east, because the error comes from the same
 * satellites and the same reflections. Treating each fix as independent
 * evidence makes the cloud far surer of itself than it has any right to be —
 * sure the walker is 6 m further along than they are. Widening each fix by
 * this factor is the standard allowance for that correlation.
 */
const GPS_CORRELATION = 1.4
/** Fresh particles near each usable fix, as a share of the cloud. */
const INJECT_SHARE = 0.04
/** Fixes worse than this neither inject particles nor start the filter. */
const USABLE_ACCURACY = 30
/** How far from a fix the network may be and still be where the walker is. */
const START_RADIUS_MAX = 60
/** The least area a new cloud covers — wider than a typical GPS jump. */
const START_RADIUS_MIN = 30
/** Grid cell for finding the densest part of the cloud. */
const MODE_CELL = 5
const CONFIDENCE_METRES = 8
/** Three good fixes in a row this far from every particle means the belief is lost. */
const LOST_METRES = 30

export class GraphParticleFilter {
  readonly count: number
  readonly graph: FilterGraph
  /**
   * How far the compass can be trusted to show the direction of walking,
   * 0–1. A phone held in front of the walker points where they are going; one
   * in a pocket does not. Set by the caller from a CompassTrust, which judges
   * the compass against GPS rather than against this filter — judging it
   * against the filter's own direction would let a misleading compass vouch
   * for itself.
   */
  headingTrust = 0.5

  private readonly random: () => number
  private readonly edge: Int32Array
  private readonly along: Float64Array
  private readonly dir: Int8Array
  /** Each particle's guess at how much the step lengths are off by. */
  private readonly scale: Float64Array
  private readonly weight: Float64Array
  private readonly px: Float64Array
  private readonly py: Float64Array
  private ready = false
  private lostFixes = 0
  private jumps = 0
  private spareGaussian: number | null = null

  constructor(graph: FilterGraph, options: ParticleFilterOptions = {}) {
    this.graph = graph
    this.count = Math.max(50, options.particles ?? 400)
    this.random = options.random ?? Math.random
    this.edge = new Int32Array(this.count)
    this.along = new Float64Array(this.count)
    this.dir = new Int8Array(this.count)
    this.scale = new Float64Array(this.count)
    this.weight = new Float64Array(this.count)
    this.px = new Float64Array(this.count)
    this.py = new Float64Array(this.count)
  }

  get initialised(): boolean {
    return this.ready
  }

  reset(): void {
    this.ready = false
    this.lostFixes = 0
    this.jumps = 0
  }

  /**
   * Spreads the cloud over the paths near a fix. Returns false when no path
   * is near enough — the walker is off the mapped network, and the caller
   * should fall back to GPS alone.
   */
  initialise(x: number, y: number, accuracy: number): boolean {
    const sigma = gpsSigma(accuracy)
    // Wide on purpose: the first fix may itself be one of the jumps, and the
    // particles that will turn out to be right must exist to be found. The
    // weights, not the spread, carry what this fix says, and they are not
    // resampled away until more fixes have had their say.
    let radius = Math.min(START_RADIUS_MAX, Math.max(START_RADIUS_MIN, 2 * sigma))
    let pool = this.edgesWithin(x, y, radius)
    if (pool.total === 0 && radius < START_RADIUS_MAX) {
      radius = START_RADIUS_MAX
      pool = this.edgesWithin(x, y, radius)
    }
    if (pool.total === 0) return false

    for (let index = 0; index < this.count; index += 1) {
      this.place(index, pool)
      this.dir[index] = this.random() < 0.5 ? 1 : -1
      this.scale[index] = this.freshScale()
    }
    this.ready = true
    this.lostFixes = 0
    this.jumps = 0
    this.reweightByFix(x, y, sigma)
    return true
  }

  /**
   * One step of `length` metres. `heading` is the compass bearing the phone
   * reports, or null when there is none.
   */
  step(length: number, heading: number | null): void {
    if (!this.ready || !(length > 0)) return

    for (let index = 0; index < this.count; index += 1) {
      if (this.random() < TURN_BACK) this.dir[index] = -this.dir[index]
      this.scale[index] = Math.min(
        SCALE_MAX,
        Math.max(SCALE_MIN, this.scale[index] + SCALE_DRIFT * this.gaussian()),
      )
      const moved = Math.max(0, length * this.scale[index] * (1 + STEP_NOISE * this.gaussian()))
      this.move(index, moved)
    }

    if (heading !== null && Number.isFinite(heading) && this.headingTrust > 0) {
      const trust = Math.min(1, this.headingTrust)
      // Trusted: sharp, and a disagreeing particle keeps little weight.
      // Distrusted: broad, and nobody is punished much for disagreeing. At
      // no trust at all the compass is not consulted.
      const kappa = 5 * trust
      const floor = 0.1 + 0.3 * (1 - trust)
      for (let index = 0; index < this.count; index += 1) {
        const edge = this.graph.edges[this.edge[index]]
        const travel = this.dir[index] > 0 ? edge.bearing : (edge.bearing + 180) % 360
        const delta = (angleBetween(travel, heading) * Math.PI) / 180
        this.weight[index] *= floor + (1 - floor) * Math.exp(kappa * (Math.cos(delta) - 1))
      }
    }

    this.normalise()
    if (this.effectiveSize() < this.count / 2) this.resample()
  }

  /** A GPS fix at local (x, y) with the accuracy the phone reported. */
  fix(x: number, y: number, accuracy: number): void {
    if (!this.ready) {
      if (accuracy <= USABLE_ACCURACY) this.initialise(x, y, accuracy)
      return
    }

    let sigma = gpsSigma(accuracy)

    // A belief that has lost the walker entirely — every particle far from
    // several good fixes in a row — starts again from the fix.
    if (accuracy <= 20) {
      let nearest = Infinity
      this.positions()
      for (let index = 0; index < this.count; index += 1) {
        const distance = Math.hypot(this.px[index] - x, this.py[index] - y)
        if (distance < nearest) nearest = distance
      }
      this.lostFixes = nearest > Math.max(LOST_METRES, 3 * sigma) ? this.lostFixes + 1 : 0
      if (this.lostFixes >= 3) {
        this.initialise(x, y, accuracy)
        return
      }
    }

    // A fix far from a confident belief is probably a jump: widen it to the
    // distance, so it counts for little, and drop no particles near it. If
    // the next fixes land over there too, it was not a jump, and they are
    // believed in full.
    let jump = false
    const current = this.estimate()
    if (current && current.confidence >= 0.5) {
      const distance = Math.hypot(current.x - x, current.y - y)
      if (distance > Math.max(JUMP_METRES, JUMP_SIGMAS * sigma)) {
        this.jumps += 1
        if (this.jumps < JUMP_PATIENCE) {
          jump = true
          sigma = Math.max(sigma, distance)
        }
      } else {
        this.jumps = 0
      }
    }

    this.reweightByFix(x, y, sigma)

    // Resampling only once the weights have degenerated keeps the cloud's
    // spread: particles a little behind and a little ahead of the best guess
    // survive, which is exactly what is needed at the next junction if the
    // stride estimate has been running long or short. Fresh particles are
    // dropped only at a resample, when every weight is equal again.
    if (this.effectiveSize() >= this.count / 2) return
    this.resample()

    if (!jump && accuracy <= USABLE_ACCURACY) {
      const pool = this.edgesWithin(x, y, Math.max(10, 2 * sigma))
      if (pool.total > 0) {
        const fresh = Math.max(1, Math.round(this.count * INJECT_SHARE))
        for (let n = 0; n < fresh; n += 1) {
          const index = Math.floor(this.random() * this.count)
          this.place(index, pool)
          this.dir[index] = this.random() < 0.5 ? 1 : -1
          this.scale[index] = this.freshScale()
        }
      }
    }
  }

  /** The densest part of the cloud, snapped onto the path it lies on. */
  estimate(): FilterEstimate | null {
    if (!this.ready) return null
    this.positions()

    // Densest 3x3 block of grid cells.
    const cells = new Map<number, number>()
    const cellOf = (x: number, y: number) =>
      (Math.floor(x / MODE_CELL) + 50_000) * 100_000 + (Math.floor(y / MODE_CELL) + 50_000)
    for (let index = 0; index < this.count; index += 1) {
      const key = cellOf(this.px[index], this.py[index])
      cells.set(key, (cells.get(key) ?? 0) + this.weight[index])
    }
    let bestKey = 0
    let bestMass = -1
    for (const key of cells.keys()) {
      let mass = 0
      for (let dx = -1; dx <= 1; dx += 1) {
        for (let dy = -1; dy <= 1; dy += 1) {
          mass += cells.get(key + dx * 100_000 + dy) ?? 0
        }
      }
      if (mass > bestMass) {
        bestMass = mass
        bestKey = key
      }
    }
    const cellX = Math.floor(bestKey / 100_000) - 50_000
    const cellY = (bestKey % 100_000) - 50_000

    // Weighted mean of the particles in that block, and the path most of
    // them are on.
    let sumW = 0
    let sumX = 0
    let sumY = 0
    const edgeMass = new Map<number, number>()
    for (let index = 0; index < this.count; index += 1) {
      const cx = Math.floor(this.px[index] / MODE_CELL)
      const cy = Math.floor(this.py[index] / MODE_CELL)
      if (Math.abs(cx - cellX) > 1 || Math.abs(cy - cellY) > 1) continue
      const w = this.weight[index]
      sumW += w
      sumX += w * this.px[index]
      sumY += w * this.py[index]
      edgeMass.set(this.edge[index], (edgeMass.get(this.edge[index]) ?? 0) + w)
    }
    if (sumW <= 0) return null
    const meanX = sumX / sumW
    const meanY = sumY / sumW

    let chosenEdge = this.edge[0]
    let chosenMass = -1
    for (const [edgeId, mass] of edgeMass) {
      if (mass > chosenMass) {
        chosenMass = mass
        chosenEdge = edgeId
      }
    }
    const snapped = projectOntoEdge(this.graph, chosenEdge, meanX, meanY)
    const edge = this.graph.edges[chosenEdge]
    const x = this.graph.nodeX[edge.a] + edge.ux * snapped.along
    const y = this.graph.nodeY[edge.a] + edge.uy * snapped.along

    // Confidence, and whether the particles on this edge agree on a direction.
    let near = 0
    let forward = 0
    let onEdge = 0
    for (let index = 0; index < this.count; index += 1) {
      const w = this.weight[index]
      if (Math.hypot(this.px[index] - x, this.py[index] - y) <= CONFIDENCE_METRES) near += w
      if (this.edge[index] === chosenEdge) {
        onEdge += w
        if (this.dir[index] > 0) forward += w
      }
    }
    let bearing: number | null = null
    if (onEdge > 0) {
      const share = forward / onEdge
      if (share >= 0.65) bearing = edge.bearing
      else if (share <= 0.35) bearing = (edge.bearing + 180) % 360
    }

    const geographic = fromLocal(this.graph.projection, x, y)
    return {
      x,
      y,
      latitude: geographic.latitude,
      longitude: geographic.longitude,
      edge: chosenEdge,
      along: snapped.along,
      bearing,
      confidence: Math.min(1, near),
    }
  }

  /**
   * Total weight of the particles for which `test` holds — "how much of the
   * belief is on the route", for instance.
   */
  massWhere(test: (edge: number, x: number, y: number) => boolean): number {
    if (!this.ready) return 0
    this.positions()
    let mass = 0
    for (let index = 0; index < this.count; index += 1) {
      if (test(this.edge[index], this.px[index], this.py[index])) mass += this.weight[index]
    }
    return mass
  }

  // ------------------------------------------------------------------ inner

  private freshScale(): number {
    return Math.min(SCALE_MAX, Math.max(SCALE_MIN, 1 + SCALE_SPREAD * this.gaussian()))
  }

  private gaussian(): number {
    if (this.spareGaussian !== null) {
      const value = this.spareGaussian
      this.spareGaussian = null
      return value
    }
    let u = 0
    while (u === 0) u = this.random()
    const v = this.random()
    const radius = Math.sqrt(-2 * Math.log(u))
    this.spareGaussian = radius * Math.sin(2 * Math.PI * v)
    return radius * Math.cos(2 * Math.PI * v)
  }

  /** Moves particle `index` `distance` metres along the network. */
  private move(index: number, distance: number): void {
    let edgeId = this.edge[index]
    let along = this.along[index]
    let dir = this.dir[index]
    let left = distance

    for (let guard = 0; guard < 64; guard += 1) {
      const edge = this.graph.edges[edgeId]
      const target = along + dir * left
      if (target >= 0 && target <= edge.length) {
        along = target
        break
      }

      // Reached a node: carry the remainder onto another edge.
      const node = dir > 0 ? edge.b : edge.a
      left = dir > 0 ? target - edge.length : -target
      const options = this.graph.nodeEdges[node]
      const choices = options.length - 1
      if (choices <= 0) {
        // A dead end: turn round.
        dir = -dir
        along = dir > 0 ? 0 : edge.length
        continue
      }
      let pick = Math.floor(this.random() * choices)
      let next = options[pick]
      if (next === edgeId) next = options[choices]
      if (next === edgeId) {
        // Duplicate listing of the same edge; take any other.
        pick = options.findIndex((candidate) => candidate !== edgeId)
        next = options[pick]
      }
      edgeId = next
      const nextEdge = this.graph.edges[edgeId]
      dir = nextEdge.a === node ? 1 : -1
      along = dir > 0 ? 0 : nextEdge.length
    }

    this.edge[index] = edgeId
    this.along[index] = Math.min(this.graph.edges[edgeId].length, Math.max(0, along))
    this.dir[index] = dir
  }

  private reweightByFix(x: number, y: number, sigma: number): void {
    this.positions()
    const widened = sigma * GPS_CORRELATION
    const twoSigmaSquared = 2 * widened * widened
    for (let index = 0; index < this.count; index += 1) {
      const dx = this.px[index] - x
      const dy = this.py[index] - y
      this.weight[index] *=
        GPS_FLOOR + (1 - GPS_FLOOR) * Math.exp(-(dx * dx + dy * dy) / twoSigmaSquared)
    }
    this.normalise()
  }

  private positions(): void {
    const { edges, nodeX, nodeY } = this.graph
    for (let index = 0; index < this.count; index += 1) {
      const edge = edges[this.edge[index]]
      this.px[index] = nodeX[edge.a] + edge.ux * this.along[index]
      this.py[index] = nodeY[edge.a] + edge.uy * this.along[index]
    }
  }

  private normalise(): void {
    let total = 0
    for (let index = 0; index < this.count; index += 1) total += this.weight[index]
    if (!(total > 0) || !Number.isFinite(total)) {
      this.weight.fill(1 / this.count)
      return
    }
    for (let index = 0; index < this.count; index += 1) this.weight[index] /= total
  }

  private effectiveSize(): number {
    let sumSquares = 0
    for (let index = 0; index < this.count; index += 1) {
      sumSquares += this.weight[index] * this.weight[index]
    }
    return sumSquares > 0 ? 1 / sumSquares : 0
  }

  /** Systematic resampling: one random offset, evenly spaced picks. */
  private resample(): void {
    const n = this.count
    const edges = new Int32Array(n)
    const alongs = new Float64Array(n)
    const dirs = new Int8Array(n)
    const scales = new Float64Array(n)
    const step = 1 / n
    let target = this.random() * step
    let cumulative = this.weight[0]
    let source = 0
    for (let index = 0; index < n; index += 1) {
      while (target > cumulative && source < n - 1) {
        source += 1
        cumulative += this.weight[source]
      }
      edges[index] = this.edge[source]
      alongs[index] = this.along[source]
      dirs[index] = this.dir[source]
      scales[index] = this.scale[source]
      target += step
    }
    this.edge.set(edges)
    this.along.set(alongs)
    this.dir.set(dirs)
    this.scale.set(scales)
    this.weight.fill(1 / n)
  }

  /**
   * The stretches of path within `radius` of a point, for spreading particles
   * over them evenly.
   */
  private edgesWithin(
    x: number,
    y: number,
    radius: number,
  ): { ids: number[]; from: number[]; to: number[]; cumulative: number[]; total: number } {
    const ids: number[] = []
    const from: number[] = []
    const to: number[] = []
    const cumulative: number[] = []
    let total = 0
    const { edges, nodeX, nodeY } = this.graph

    edges.forEach((edge, id) => {
      // Where the edge's line enters and leaves the circle: solve
      // |A + t·u − C|² = r² for t, and clip to the edge.
      const ox = nodeX[edge.a] - x
      const oy = nodeY[edge.a] - y
      const b = ox * edge.ux + oy * edge.uy
      const c = ox * ox + oy * oy - radius * radius
      const discriminant = b * b - c
      if (discriminant < 0) return
      const root = Math.sqrt(discriminant)
      const start = Math.max(0, -b - root)
      const end = Math.min(edge.length, -b + root)
      if (end <= start) return
      ids.push(id)
      from.push(start)
      to.push(end)
      total += end - start
      cumulative.push(total)
    })

    return { ids, from, to, cumulative, total }
  }

  /** Puts particle `index` at a uniformly random point of `pool`. */
  private place(
    index: number,
    pool: { ids: number[]; from: number[]; to: number[]; cumulative: number[]; total: number },
  ): void {
    const pick = this.random() * pool.total
    let low = 0
    let high = pool.cumulative.length - 1
    while (low < high) {
      const middle = (low + high) >> 1
      if (pool.cumulative[middle] < pick) low = middle + 1
      else high = middle
    }
    const start = pool.from[low]
    const end = pool.to[low]
    this.edge[index] = pool.ids[low]
    this.along[index] = start + this.random() * (end - start)
    this.weight[index] = 1 / this.count
  }
}

// ---------------------------------------------------------------------------
// Whether to believe the compass
// ---------------------------------------------------------------------------

/** Only fixes this good are used to judge the compass. */
const JUDGE_ACCURACY = 12
/**
 * At least this share of gravity through the screen — tilted no more than
 * about 70° from flat — for the phone to count as held to be looked at.
 */
const HELD_SCREEN_SHARE = 0.35
/** A compass silent for this long is treated as absent. */
const COMPASS_SILENCE_MS = 3000
/** The walker must have moved this far between the two fixes compared. */
const JUDGE_METRES = 10
/** Fixes compared are at least this far apart in time, and at most MAX. */
const JUDGE_MIN_MS = 6000
const JUDGE_MAX_MS = 20000

/**
 * Judges whether the compass shows the direction of walking, using GPS as the
 * independent witness.
 *
 * Every few seconds the direction the walker actually moved — from one good
 * fix to another at least ten metres away — is compared with the average of
 * what the compass said over the same seconds. A phone held in front of the
 * walker agrees, a phone in a pocket or bag does not, and the running
 * agreement becomes the filter's headingTrust. Noise in the fixes only lowers
 * the agreement a little; a compass pointing somewhere else lowers it a lot.
 *
 * Before any of that, posture: a phone someone is looking at lies screen-up,
 * tilted towards them, and its compass points where they face. A phone in a
 * pocket or bag stands on its edge, and its compass points wherever the
 * pocket does. The accelerometer already says which — gravity falls mostly
 * through the screen, or mostly along it — so a phone not held to be looked
 * at is not trusted at all, from the first step rather than after the
 * judgements catch up.
 */
export class CompassTrust {
  /**
   * The judged trust starts leaning towards belief: someone following
   * directions is looking at the screen, so the phone is in their hand and
   * pointing their way.
   */
  private judged = 0.75
  private agreement = 0.725
  private held = true
  /** Time of the latest compass reading, and of the latest reading of any kind. */
  private headingAt = -Infinity
  private latestAt = -Infinity

  /**
   * 0 (ignore the compass) to 1 (believe it fully). A compass that has gone
   * quiet — none fitted, or not reporting — is not trusted: the filter then
   * leans on GPS alone, and asks for the extra evidence that needs.
   */
  get trust(): number {
    if (!this.held || this.latestAt - this.headingAt > COMPASS_SILENCE_MS) return 0
    return this.judged
  }

  /**
   * `screenShare` is how much of gravity falls through the screen, from the
   * accelerometer's slow average: about 1 lying flat, about 0 on its edge.
   */
  notePosture(screenShare: number): void {
    if (Number.isFinite(screenShare)) this.held = screenShare >= HELD_SCREEN_SHARE
  }
  private readonly fixes: { x: number; y: number; at: number }[] = []
  private readonly headings: { x: number; y: number; at: number }[] = []

  noteHeading(heading: number, at: number): void {
    if (!Number.isFinite(heading)) return
    this.headingAt = at
    this.latestAt = Math.max(this.latestAt, at)
    const radians = (heading * Math.PI) / 180
    this.headings.push({ x: Math.sin(radians), y: Math.cos(radians), at })
    this.trim(at)
  }

  noteFix(x: number, y: number, accuracy: number, at: number): void {
    this.latestAt = Math.max(this.latestAt, at)
    if (!(accuracy <= JUDGE_ACCURACY)) return
    this.fixes.push({ x, y, at })
    this.trim(at)

    // The oldest fix that is far enough back in time and in space.
    const earlier = this.fixes.find(
      (fix) =>
        at - fix.at >= JUDGE_MIN_MS && Math.hypot(x - fix.x, y - fix.y) >= JUDGE_METRES,
    )
    if (!earlier) return

    let hx = 0
    let hy = 0
    for (const heading of this.headings) {
      if (heading.at < earlier.at || heading.at > at) continue
      hx += heading.x
      hy += heading.y
    }
    if (Math.hypot(hx, hy) < 1e-6) return

    const moved = bearingOf(x - earlier.x, y - earlier.y)
    const pointed = bearingOf(hx, hy)
    const cosine = Math.cos((angleBetween(moved, pointed) * Math.PI) / 180)
    this.agreement = 0.65 * this.agreement + 0.35 * cosine
    this.judged = Math.min(1, Math.max(0, (this.agreement - 0.35) / 0.5))

    // Judge each stretch once: start the next comparison from here.
    this.fixes.splice(0, this.fixes.indexOf(earlier) + 1)
  }

  private trim(now: number): void {
    while (this.fixes.length > 0 && now - this.fixes[0].at > JUDGE_MAX_MS) this.fixes.shift()
    while (this.headings.length > 0 && now - this.headings[0].at > JUDGE_MAX_MS) {
      this.headings.shift()
    }
  }
}

function gpsSigma(accuracy: number): number {
  if (!Number.isFinite(accuracy) || accuracy <= 0) return 15
  return Math.min(GPS_SIGMA_MAX, Math.max(GPS_SIGMA_MIN, accuracy))
}
