import {
  distance,
  distanceToLine,
  frameAround,
  lineLength,
  projectOnSegment,
  resample,
  simplify,
  type LngLat,
  type Point,
} from './geo'
import { buildNetwork, createMatcher, type MatchedPoint, type Network } from './map-matching'

/**
 * Paths people walk that nobody has mapped.
 *
 * Visitors who switch on "Share my walks" send the shape of each guided walk
 * (ends cut off on the phone). Each walk is map-matched against the mapped
 * paths (see map-matching.ts); the stretches it spent off every path are
 * candidates. One person cutting across a lawn once is not a path, so
 * stretches from different walks are grouped when they follow the same way,
 * and a group is suggested once enough separate walks stand behind it.
 *
 * The line offered is the group's consensus — GPS zigzag averaged and
 * smoothed away — carried on at each end until it meets a mapped path, so a
 * published suggestion joins the network the app routes on.
 *
 * The admin publishes a suggestion as a campus path — after which the same
 * walks match it and the suggestion is gone — or dismisses it, and it is not
 * offered again.
 *
 * Pure, and checked by scripts/test-path-suggestions.mjs.
 */

export interface WalkInput {
  id: string
  points: LngLat[]
  recordedAt: string
}

export interface PathInput {
  id: string
  points: LngLat[]
}

export interface Suggestion {
  /** Stable while the data stays the same, for keys and selection. */
  id: string
  points: LngLat[]
  metres: number
  /** Separate shared walks that took this way. */
  walks: number
  lastWalked: string
  /** Whether each end meets a mapped path — a line that does not cannot route. */
  joinsAtStart: boolean
  joinsAtEnd: boolean
}

/** Shorter detours than this are GPS noise or a step around a puddle. */
export const MIN_STRETCH_METRES = 25
/** A way needs this many separate walks before it is suggested. */
export const MIN_WALKS = 2
/** Two stretches follow the same way when most of the shorter lies this close to the longer. */
export const SAME_WAY_METRES = 10
export const SAME_WAY_SHARE = 0.7
/** Sampling interval for comparing lines. */
const SAMPLE_METRES = 5
/** A walk is re-sampled at this spacing before matching. */
const DENSIFY_METRES = 8
/** A fix at least this far off the line through its neighbours… */
const SPIKE_METRES = 12
/** …reached by a detour this many times longer than going straight, is a GPS spike. */
const SPIKE_DETOUR = 2.5
/** Consecutive fixes that can make up one spike. */
const MAX_SPIKE_FIXES = 3
/** Within this of a mapped path, a walk is on it as far as its shape can tell. */
const NEAR_PATH_METRES = 8
/** How far an end may be carried on, in its own direction, to meet a path. */
const MAX_EXTENSION_METRES = 40
/** Failing that, an end this close to a path is joined to its nearest point. */
const SNAP_METRES = 12
/** Smoothing along the line, in samples (of SAMPLE_METRES) either side. */
const SMOOTH_SIGMA = 2
/** Drawn lines keep points only where the shape needs them. */
const PUBLISH_TOLERANCE_METRES = 2

/**
 * Readies a shared walk for matching.
 *
 * The phone thins a walk to the fewest points that keep its shape, so a
 * straight 150 m across a lawn may arrive as just its two ends — both on
 * mapped paths, with nothing in between to show the walk ever left them.
 * Re-sampling every few metres puts the points back.
 *
 * Before that, spikes go: a single wild fix makes a long thin V, which
 * re-sampling would turn into a dozen points and a 40 m detour nobody walked.
 * A real turn is either close to the line (a corner) or reached without
 * doubling back; only fixes that are both far off and a long way round are
 * dropped. A spike can be more than one fix — a wild one and a merely noisy
 * one beside it — so runs of up to three are tried between the same two
 * neighbours.
 */
export function prepareWalk(points: Point[]): Point[] {
  const kept = points.slice()
  let removed = true
  while (removed && kept.length > 2) {
    removed = false
    search: for (let width = 1; width <= MAX_SPIKE_FIXES; width += 1) {
      for (let index = 1; index + width < kept.length; index += 1) {
        const a = kept[index - 1]
        const b = kept[index + width]
        let off = 0
        let walked = 0
        let previous = a
        for (let k = index; k < index + width; k += 1) {
          off = Math.max(off, projectOnSegment(kept[k], a, b).distance)
          walked += distance(previous, kept[k])
          previous = kept[k]
        }
        walked += distance(previous, b)
        if (off >= SPIKE_METRES && walked >= SPIKE_DETOUR * Math.max(distance(a, b), 1)) {
          kept.splice(index, width)
          removed = true
          break search
        }
      }
    }
  }
  return resample(kept, DENSIFY_METRES)
}

// ---------------------------------------------------------------------------
// The network, as something to measure against
// ---------------------------------------------------------------------------

interface NetworkGeometry {
  /** Nearest point on any mapped path, or null when there are none. */
  nearest: (p: Point) => { point: Point; distance: number } | null
  /** Where a ray first meets a mapped path, within `limit` metres. */
  cast: (from: Point, direction: Point, limit: number) => Point | null
}

function geometryOf(network: Network): NetworkGeometry {
  const segments = network.edges.map((edge) => [network.nodes[edge.a], network.nodes[edge.b]] as const)
  return {
    nearest: (p) => {
      let best: { point: Point; distance: number } | null = null
      for (const [a, b] of segments) {
        const projection = projectOnSegment(p, a, b)
        if (!best || projection.distance < best.distance) {
          best = { point: projection.point, distance: projection.distance }
        }
      }
      return best
    },
    cast: (from, direction, limit) => {
      let bestT = Infinity
      for (const [a, b] of segments) {
        const ex = b.x - a.x
        const ey = b.y - a.y
        const denominator = direction.x * ey - direction.y * ex
        if (Math.abs(denominator) < 1e-9) continue
        const ax = a.x - from.x
        const ay = a.y - from.y
        const t = (ax * ey - ay * ex) / denominator
        const s = (ax * direction.y - ay * direction.x) / denominator
        if (t >= 0 && t <= limit && s >= 0 && s <= 1 && t < bestT) bestT = t
      }
      return Number.isFinite(bestT)
        ? { x: from.x + direction.x * bestT, y: from.y + direction.y * bestT }
        : null
    },
  }
}

// ---------------------------------------------------------------------------
// Stretches off the network
// ---------------------------------------------------------------------------

/**
 * The runs of OFF in a matched walk, widened to where the walk really left
 * and rejoined the paths, as the walked fixes only.
 *
 * The matcher needs several fixes to be sure a walk has left the paths, so
 * it calls the first metres of a detour ON; leaving a path at a shallow
 * angle, that can be 25 m of walking. So a run takes in the fixes either side
 * that are still more than NEAR_PATH_METRES out — judged by the median of
 * each fix and its neighbours, so that one noisy fix on a path does not drag
 * the run along it.
 */
export function offNetworkRuns(
  matched: MatchedPoint[],
  trace: Point[],
  offsets: number[],
): { points: Point[]; first: number }[] {
  const median3 = (at: number) => {
    const values = [offsets[at - 1], offsets[at], offsets[at + 1]].filter(
      (value): value is number => value !== undefined,
    )
    values.sort((a, b) => a - b)
    return values[Math.floor(values.length / 2)]
  }
  const drifting = (at: number) => matched[at].kind === 'off' || median3(at) > NEAR_PATH_METRES

  const runs: { points: Point[]; first: number }[] = []
  let index = 0
  while (index < matched.length) {
    if (matched[index].kind !== 'off') {
      index += 1
      continue
    }
    let start = index
    let end = index
    while (end + 1 < matched.length && matched[end + 1].kind === 'off') end += 1
    const next = end + 1
    while (start > 0 && drifting(start - 1)) start -= 1
    while (end + 1 < matched.length && drifting(end + 1)) end += 1
    runs.push({ points: trace.slice(start, end + 1), first: start })
    // Widening can swallow the next run; carry on after whatever was taken.
    index = Math.max(next, end + 1)
  }
  return runs
}

interface Stretch {
  walkId: string
  recordedAt: string
  points: Point[]
  sampled: Point[]
  metres: number
  key: string
}

/** Share of `a`'s sample points lying within SAME_WAY_METRES of line `b`. */
function shareAlong(a: Point[], b: Point[]): number {
  if (a.length === 0 || b.length === 0) return 0
  let near = 0
  for (const point of a) if (distanceToLine(point, b) <= SAME_WAY_METRES) near += 1
  return near / a.length
}

function sameWay(a: Stretch, b: Stretch): boolean {
  const [shorter, longer] = a.metres <= b.metres ? [a, b] : [b, a]
  return shareAlong(shorter.sampled, longer.points) >= SAME_WAY_SHARE
}

function pointInRing(p: Point, ring: Point[]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const a = ring[i]
    const b = ring[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside
    }
  }
  return inside
}

/** Where on a polyline is nearest to p. */
function nearestOn(p: Point, line: Point[]): { point: Point; distance: number } {
  if (line.length === 1) return { point: line[0], distance: distance(p, line[0]) }
  let best = { point: line[0], distance: Infinity }
  for (let index = 1; index < line.length; index += 1) {
    const projection = projectOnSegment(p, line[index - 1], line[index])
    if (projection.distance < best.distance) best = projection
  }
  return best
}

// ---------------------------------------------------------------------------
// From a group of stretches to a line worth drawing
// ---------------------------------------------------------------------------

/**
 * Any one walk is GPS: a zigzag a few metres either side of where the walker
 * really went, and a path published from it would zigzag too. So each point
 * along the most typical walk is moved to the average of where every walk in
 * the group passes it, and the result is smoothed along its length.
 *
 * Its ends are cut back to where at least MIN_WALKS of the walks agree: one
 * walk's last few fixes may be it turning onto a path, or plain noise, and a
 * suggestion should only draw what more than one walk shows.
 */
function consensusLine(representative: Stretch, group: Stretch[]): Point[] {
  const samples = resample(representative.points, SAMPLE_METRES)
  if (samples.length <= 2) return samples
  const others = group.filter((stretch) => stretch !== representative)

  const support: number[] = []
  const averaged = samples.map((point) => {
    let x = point.x
    let y = point.y
    let count = 1
    const walks = new Set([representative.walkId])
    for (const other of others) {
      const nearest = nearestOn(point, other.points)
      if (nearest.distance <= SAME_WAY_METRES) {
        x += nearest.point.x
        y += nearest.point.y
        count += 1
        walks.add(other.walkId)
      }
    }
    support.push(walks.size)
    return { x: x / count, y: y / count }
  })

  let from = 0
  let to = averaged.length - 1
  while (from < to && support[from] < MIN_WALKS) from += 1
  while (to > from && support[to] < MIN_WALKS) to -= 1
  const agreed = averaged.slice(from, to + 1)
  if (agreed.length < 2) return agreed

  const reach = Math.ceil(SMOOTH_SIGMA * 2)
  return agreed.map((_, index) => {
    let x = 0
    let y = 0
    let total = 0
    for (let offset = -reach; offset <= reach; offset += 1) {
      const neighbour = agreed[index + offset]
      if (!neighbour) continue
      const weight = Math.exp(-(offset * offset) / (2 * SMOOTH_SIGMA * SMOOTH_SIGMA))
      x += neighbour.x * weight
      y += neighbour.y * weight
      total += weight
    }
    return { x: x / total, y: y / total }
  })
}

/** Length of line end a heading is fitted to. */
const HEADING_SPAN_METRES = 40

/**
 * Which way a line is heading as it ends at points[0], and a point on that
 * heading level with the end: a straight line fitted (principal axis) to
 * the first HEADING_SPAN_METRES, pointing out of the line. The last few
 * metres alone are too noisy to aim with.
 */
function headingAtStart(points: Point[]): { origin: Point; direction: Point } | null {
  const chunk = [points[0]]
  let walked = 0
  for (let index = 1; index < points.length && walked < HEADING_SPAN_METRES; index += 1) {
    walked += distance(points[index - 1], points[index])
    chunk.push(points[index])
  }
  if (chunk.length < 2) return null
  const meanX = chunk.reduce((sum, p) => sum + p.x, 0) / chunk.length
  const meanY = chunk.reduce((sum, p) => sum + p.y, 0) / chunk.length
  let sxx = 0
  let syy = 0
  let sxy = 0
  for (const p of chunk) {
    sxx += (p.x - meanX) ** 2
    syy += (p.y - meanY) ** 2
    sxy += (p.x - meanX) * (p.y - meanY)
  }
  if (sxx + syy < 1e-9) return null
  const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy)
  let direction = { x: Math.cos(angle), y: Math.sin(angle) }
  const far = chunk[chunk.length - 1]
  if (direction.x * (points[0].x - far.x) + direction.y * (points[0].y - far.y) < 0) {
    direction = { x: -direction.x, y: -direction.y }
  }
  const along = (points[0].x - meanX) * direction.x + (points[0].y - meanY) * direction.y
  return { origin: { x: meanX + direction.x * along, y: meanY + direction.y * along }, direction }
}

/**
 * Joins a line's ends to the mapped paths.
 *
 * Near a path the walks that make a line are on the path already, so those
 * ends say little: they are trimmed. Each end is then carried on in the
 * direction the line was heading until it meets a path — which puts the
 * junction where a walker cutting across would meet the path, not wherever
 * GPS first strayed — or, failing that, joined to the nearest path close by.
 */
function attach(line: Point[], geometry: NetworkGeometry): { points: Point[]; joins: [boolean, boolean] } {
  let first = 0
  let last = line.length - 1
  const near = (p: Point) => (geometry.nearest(p)?.distance ?? Infinity) <= NEAR_PATH_METRES
  while (first < last - 1 && near(line[first])) first += 1
  while (last > first + 1 && near(line[last])) last -= 1
  const kept = line.slice(first, last + 1)
  if (kept.length < 2) return { points: kept, joins: [false, false] }

  const extend = (points: Point[]): Point | null => {
    const heading = headingAtStart(points)
    if (heading) {
      const hit = geometry.cast(heading.origin, heading.direction, MAX_EXTENSION_METRES)
      if (hit) return hit
    }
    const nearest = geometry.nearest(points[0])
    return nearest && nearest.distance <= SNAP_METRES ? nearest.point : null
  }

  const startHit = extend(kept)
  const endHit = extend(kept.slice().reverse())
  return {
    points: [...(startHit ? [startHit] : []), ...kept, ...(endHit ? [endHit] : [])],
    joins: [startHit !== null, endHit !== null],
  }
}

// ---------------------------------------------------------------------------
// Everything together
// ---------------------------------------------------------------------------

export interface SuggestionInput {
  paths: PathInput[]
  walks: WalkInput[]
  /** Lines an admin has turned down. */
  dismissed?: LngLat[][]
  /** Building outlines: a stretch mostly inside one is a walk through a building. */
  outlines?: LngLat[][]
}

export interface SuggestionReport {
  suggestions: Suggestion[]
  /** Walks looked at, and how many left the mapped paths somewhere. */
  walksChecked: number
  walksOffNetwork: number
}

export function suggestPaths({
  paths,
  walks,
  dismissed = [],
  outlines = [],
}: SuggestionInput): SuggestionReport {
  const everything = [...paths.flatMap((path) => path.points), ...walks.flatMap((walk) => walk.points)]
  const frame = frameAround(everything)
  const network = buildNetwork(
    paths.filter((path) => path.points.length >= 2),
    frame,
  )
  const match = createMatcher(network)
  const geometry = geometryOf(network)
  const rings = outlines.filter((ring) => ring.length >= 3).map((ring) => ring.map(frame.toLocal))

  const stretches: Stretch[] = []
  let walksOffNetwork = 0
  for (const walk of walks) {
    if (walk.points.length < 2) continue
    const trace = prepareWalk(walk.points.map(frame.toLocal))
    const offsets = trace.map((p) => geometry.nearest(p)?.distance ?? Infinity)
    let counted = false
    for (const run of offNetworkRuns(match(trace), trace, offsets)) {
      const metres = lineLength(run.points)
      if (metres < MIN_STRETCH_METRES) continue
      if (rings.length > 0) {
        const inside = run.points.filter((point) => rings.some((ring) => pointInRing(point, ring))).length
        if (inside > run.points.length / 2) continue
      }
      if (!counted) {
        walksOffNetwork += 1
        counted = true
      }
      stretches.push({
        walkId: walk.id,
        recordedAt: walk.recordedAt,
        points: run.points,
        sampled: resample(run.points, SAMPLE_METRES),
        metres,
        key: `${walk.id}:${run.first}`,
      })
    }
  }

  // Group stretches that follow the same way (union–find).
  const parent = stretches.map((_, index) => index)
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]]
      i = parent[i]
    }
    return i
  }
  for (let i = 0; i < stretches.length; i += 1) {
    for (let j = i + 1; j < stretches.length; j += 1) {
      if (find(i) !== find(j) && sameWay(stretches[i], stretches[j])) parent[find(i)] = find(j)
    }
  }
  const groups = new Map<number, Stretch[]>()
  stretches.forEach((stretch, index) => {
    const root = find(index)
    const group = groups.get(root)
    if (group) group.push(stretch)
    else groups.set(root, [stretch])
  })

  const turnedDown = dismissed.filter((line) => line.length >= 2).map((line) => line.map(frame.toLocal))

  const suggestions: Suggestion[] = []
  for (const group of groups.values()) {
    const walkCount = new Set(group.map((stretch) => stretch.walkId)).size
    if (walkCount < MIN_WALKS) continue

    // The member that best agrees with the rest stands for the group.
    let representative = group[0]
    let bestAgreement = -1
    for (const stretch of group) {
      let agreement = 0
      for (const other of group) {
        if (other === stretch) continue
        agreement += shareAlong(stretch.sampled, other.points) + shareAlong(other.sampled, stretch.points)
      }
      if (
        agreement > bestAgreement + 1e-9 ||
        (Math.abs(agreement - bestAgreement) <= 1e-9 && stretch.metres > representative.metres)
      ) {
        bestAgreement = agreement
        representative = stretch
      }
    }

    const attached = attach(consensusLine(representative, group), geometry)
    const clean = simplify(attached.points, PUBLISH_TOLERANCE_METRES)
    const metres = lineLength(clean)
    if (clean.length < 2 || metres < MIN_STRETCH_METRES) continue

    const sampled = resample(clean, SAMPLE_METRES)
    const isDismissed = turnedDown.some(
      (line) =>
        shareAlong(sampled, line) >= SAME_WAY_SHARE ||
        shareAlong(resample(line, SAMPLE_METRES), clean) >= SAME_WAY_SHARE,
    )
    if (isDismissed) continue

    suggestions.push({
      id: representative.key,
      points: clean.map(frame.toLngLat),
      metres,
      walks: walkCount,
      lastWalked: group.reduce(
        (latest, stretch) => (stretch.recordedAt > latest ? stretch.recordedAt : latest),
        group[0].recordedAt,
      ),
      joinsAtStart: attached.joins[0],
      joinsAtEnd: attached.joins[1],
    })
  }

  suggestions.sort((a, b) => b.walks - a.walks || b.metres - a.metres)
  return { suggestions, walksChecked: walks.length, walksOffNetwork }
}
