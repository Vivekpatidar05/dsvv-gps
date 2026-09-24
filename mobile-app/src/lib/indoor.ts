import { fromLocal, makeProjection, toLocal, type LocalProjection } from './particle-filter'

/**
 * Directions inside a building, to the door of a room.
 *
 * WHAT STAFF DRAW (on the dashboard): a floor plan pinned to the map, the
 * corridors as lines — drawn the way campus paths are, joined where they
 * touch — and points for rooms, entrances, stairs and lifts.
 *
 * THE GRAPH. Each floor's corridors become nodes and edges, as outdoors. Each
 * room, entrance, staircase and lift is joined to the nearest corridor on its
 * floor, at the nearest point along it (the corridor is split there, so a
 * room halfway down a long corridor is reached halfway down it, not from its
 * far end). A staircase or lift that serves several floors appears on each,
 * and its appearances are joined floor to floor. Stairs are never step-free;
 * lifts and ramps are. Changing floor costs a walking-equivalent distance —
 * a flight of stairs about 12 m, a lift about 20 m for the wait — so the
 * route prefers staying on a floor when that is not much further.
 *
 * THE ROUTE is split into legs, one per floor, with the stairs or lift
 * between them. Indoors GPS is useless; the app follows a leg by counting
 * steps along it and tells floors apart with the phone's barometer (see
 * FloorTracker), or asks, on a phone without one.
 *
 * Pure, and checked by scripts/test-indoor.mjs.
 */

export type IndoorKind =
  | 'room'
  | 'office'
  | 'lab'
  | 'classroom'
  | 'hall'
  | 'library'
  | 'toilet'
  | 'water'
  | 'entrance'
  | 'stairs'
  | 'lift'
  | 'ramp'

/** The kinds that join floors. */
export const CONNECTOR_KINDS: ReadonlySet<IndoorKind> = new Set(['stairs', 'lift', 'ramp'])

export interface FloorPlanData {
  id: string
  buildingId: string
  floor: number
  imageUrl: string
  /** [lng, lat] top-left, top-right, bottom-right, bottom-left. */
  corners: [number, number][]
}

export interface CorridorData {
  id: string
  buildingId: string
  floor: number
  points: [number, number][]
  isAccessible: boolean
}

export interface IndoorPlaceData {
  id: string
  buildingId: string
  kind: IndoorKind
  name: string | null
  nameHi: string | null
  floor: number
  topFloor: number | null
  latitude: number
  longitude: number
  isAccessible: boolean
}

export interface BuildingIndoor {
  buildingId: string
  plans: FloorPlanData[]
  corridors: CorridorData[]
  places: IndoorPlaceData[]
}

/** Every floor with anything on it, lowest first. */
export function floorsOf(indoor: BuildingIndoor): number[] {
  const floors = new Set<number>()
  for (const plan of indoor.plans) floors.add(plan.floor)
  for (const corridor of indoor.corridors) floors.add(corridor.floor)
  for (const place of indoor.places) {
    floors.add(place.floor)
    if (place.topFloor !== null && CONNECTOR_KINDS.has(place.kind)) {
      for (let floor = place.floor; floor <= place.topFloor; floor += 1) floors.add(floor)
    }
  }
  return [...floors].sort((a, b) => a - b)
}

// ---------------------------------------------------------------------------
// Graph
// ---------------------------------------------------------------------------

/** Indoors, lines this close are the same junction — tighter than outdoors' 6 m. */
const JOIN_METRES = 1.5
/** A room further than this from every corridor on its floor is not reachable. */
const ATTACH_METRES = 25
/** Walking-equivalent cost of one floor, by connector. */
const FLOOR_COST: Record<'stairs' | 'lift' | 'ramp', number> = { stairs: 12, lift: 20, ramp: 15 }

export interface IndoorNode {
  id: number
  x: number
  y: number
  floor: number
  /** The place this node stands for, if any. */
  placeId: string | null
}

export interface IndoorEdge {
  to: number
  metres: number
  accessible: boolean
  /** 'walk' along a corridor or to a door; a connector kind to change floor. */
  via: 'walk' | 'stairs' | 'lift' | 'ramp'
}

export interface IndoorGraph {
  projection: LocalProjection
  nodes: IndoorNode[]
  adjacency: IndoorEdge[][]
  /** Place id -> its node on each floor it is on (one, except for connectors). */
  placeNodes: Map<string, Map<number, number>>
}

export function buildIndoorGraph(indoor: BuildingIndoor): IndoorGraph {
  const points: { latitude: number; longitude: number }[] = [
    ...indoor.places,
    ...indoor.corridors.flatMap((corridor) =>
      corridor.points.map(([longitude, latitude]) => ({ latitude, longitude })),
    ),
  ]
  const centre = points.length
    ? {
        latitude: points.reduce((sum, point) => sum + point.latitude, 0) / points.length,
        longitude: points.reduce((sum, point) => sum + point.longitude, 0) / points.length,
      }
    : { latitude: 0, longitude: 0 }
  const projection = makeProjection(centre.latitude, centre.longitude)

  const nodes: IndoorNode[] = []
  const adjacency: IndoorEdge[][] = []
  const placeNodes = new Map<string, Map<number, number>>()

  function addNode(x: number, y: number, floor: number, placeId: string | null): number {
    const id = nodes.length
    nodes.push({ id, x, y, floor, placeId })
    adjacency.push([])
    return id
  }
  function connect(a: number, b: number, metres: number, accessible: boolean, via: IndoorEdge['via']) {
    adjacency[a].push({ to: b, metres, accessible, via })
    adjacency[b].push({ to: a, metres, accessible, via })
  }
  function disconnect(a: number, b: number) {
    adjacency[a] = adjacency[a].filter((edge) => edge.to !== b)
    adjacency[b] = adjacency[b].filter((edge) => edge.to !== a)
  }

  // Corridors, floor by floor.
  const corridorNodesByFloor = new Map<number, number[]>()
  function corridorNodeAt(x: number, y: number, floor: number): number {
    const onFloor = corridorNodesByFloor.get(floor) ?? []
    for (const id of onFloor) {
      if (Math.hypot(nodes[id].x - x, nodes[id].y - y) <= JOIN_METRES) return id
    }
    const id = addNode(x, y, floor, null)
    onFloor.push(id)
    corridorNodesByFloor.set(floor, onFloor)
    return id
  }
  for (const corridor of indoor.corridors) {
    let previous: number | null = null
    for (const [longitude, latitude] of corridor.points) {
      const local = toLocal(projection, latitude, longitude)
      const id = corridorNodeAt(local.x, local.y, corridor.floor)
      if (previous !== null && previous !== id) {
        const metres = Math.hypot(nodes[id].x - nodes[previous].x, nodes[id].y - nodes[previous].y)
        if (!adjacency[previous].some((edge) => edge.to === id)) {
          connect(previous, id, metres, corridor.isAccessible, 'walk')
        }
      }
      previous = id
    }
  }

  // T-junctions. A side corridor is drawn from a point on the side of the
  // main one, where there is usually no vertex for it to join — so each
  // corridor end (a node with one neighbour) within JOIN_METRES of another
  // corridor's line on its floor is joined to it there, splitting that line.
  for (const [floor, onFloor] of corridorNodesByFloor) {
    const walkNeighbours = (id: number) =>
      new Set(adjacency[id].filter((edge) => edge.via === 'walk').map((edge) => edge.to))
    for (const end of onFloor.filter((id) => walkNeighbours(id).size === 1)) {
      const neighbours = walkNeighbours(end)
      if (neighbours.size !== 1) continue
      const [neighbour] = neighbours
      const current = new Set(corridorNodesByFloor.get(floor) ?? [])
      let best: { a: number; b: number; t: number; distance: number; accessible: boolean } | null = null
      for (const a of current) {
        for (const edge of adjacency[a]) {
          const b = edge.to
          if (edge.via !== 'walk' || b < a || !current.has(b)) continue
          if (a === end || b === end || a === neighbour || b === neighbour) continue
          const dx = nodes[b].x - nodes[a].x
          const dy = nodes[b].y - nodes[a].y
          const lengthSquared = dx * dx + dy * dy
          const t =
            lengthSquared === 0
              ? 0
              : Math.min(1, Math.max(0, ((nodes[end].x - nodes[a].x) * dx + (nodes[end].y - nodes[a].y) * dy) / lengthSquared))
          const distance = Math.hypot(nodes[end].x - (nodes[a].x + t * dx), nodes[end].y - (nodes[a].y + t * dy))
          if (distance <= JOIN_METRES && (!best || distance < best.distance)) {
            best = { a, b, t, distance, accessible: edge.accessible }
          }
        }
      }
      if (!best) continue
      const { a, b, t, distance, accessible } = best
      let junction: number
      if (t <= 0.02) {
        junction = a
      } else if (t >= 0.98) {
        junction = b
      } else {
        const px = nodes[a].x + (nodes[b].x - nodes[a].x) * t
        const py = nodes[a].y + (nodes[b].y - nodes[a].y) * t
        junction = addNode(px, py, floor, null)
        corridorNodesByFloor.get(floor)!.push(junction)
        disconnect(a, b)
        connect(a, junction, Math.hypot(px - nodes[a].x, py - nodes[a].y), accessible, 'walk')
        connect(junction, b, Math.hypot(nodes[b].x - px, nodes[b].y - py), accessible, 'walk')
      }
      const own = adjacency[end].find((edge) => edge.via === 'walk')
      if (!adjacency[end].some((edge) => edge.to === junction)) {
        connect(end, junction, distance, own?.accessible ?? true, 'walk')
      }
    }
  }

  /**
   * Joins a point on `floor` to the nearest corridor there, splitting the
   * corridor at the nearest point along it. Returns the corridor node joined
   * to, or null when no corridor is near enough.
   */
  function attach(x: number, y: number, floor: number): { node: number; metres: number } | null {
    let best: { a: number; b: number; t: number; distance: number } | null = null
    const onFloor = new Set(corridorNodesByFloor.get(floor) ?? [])
    for (const a of onFloor) {
      for (const edge of adjacency[a]) {
        const b = edge.to
        if (edge.via !== 'walk' || !onFloor.has(b) || b < a) continue
        const ax = nodes[a].x
        const ay = nodes[a].y
        const dx = nodes[b].x - ax
        const dy = nodes[b].y - ay
        const lengthSquared = dx * dx + dy * dy
        const t = lengthSquared === 0 ? 0 : Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / lengthSquared))
        const distance = Math.hypot(x - (ax + t * dx), y - (ay + t * dy))
        if (!best || distance < best.distance) best = { a, b, t, distance }
      }
    }
    // A floor whose corridor is a single point: join to that point.
    if (!best) {
      for (const a of onFloor) {
        const distance = Math.hypot(nodes[a].x - x, nodes[a].y - y)
        if (distance <= ATTACH_METRES && (!best || distance < best.distance)) {
          best = { a, b: a, t: 0, distance }
        }
      }
      return best ? { node: best.a, metres: best.distance } : null
    }
    if (best.distance > ATTACH_METRES) return null

    const { a, b, t } = best
    if (t <= 0.02) return { node: a, metres: best.distance }
    if (t >= 0.98) return { node: b, metres: best.distance }
    const edge = adjacency[a].find((candidate) => candidate.to === b)!
    const px = nodes[a].x + (nodes[b].x - nodes[a].x) * t
    const py = nodes[a].y + (nodes[b].y - nodes[a].y) * t
    const split = addNode(px, py, floor, null)
    corridorNodesByFloor.get(floor)!.push(split)
    disconnect(a, b)
    connect(a, split, Math.hypot(px - nodes[a].x, py - nodes[a].y), edge.accessible, 'walk')
    connect(split, b, Math.hypot(nodes[b].x - px, nodes[b].y - py), edge.accessible, 'walk')
    return { node: split, metres: best.distance }
  }

  // Places, and connectors on every floor they serve.
  for (const place of indoor.places) {
    const local = toLocal(projection, place.latitude, place.longitude)
    const connector = CONNECTOR_KINDS.has(place.kind)
    const top = connector && place.topFloor !== null ? place.topFloor : place.floor
    const byFloor = new Map<number, number>()
    for (let floor = place.floor; floor <= top; floor += 1) {
      const id = addNode(local.x, local.y, floor, place.id)
      const joined = attach(local.x, local.y, floor)
      if (joined) {
        connect(id, joined.node, joined.metres, place.isAccessible && place.kind !== 'stairs', 'walk')
      }
      byFloor.set(floor, id)
    }
    if (connector) {
      const kind = place.kind as 'stairs' | 'lift' | 'ramp'
      for (let floor = place.floor; floor < top; floor += 1) {
        const lower = byFloor.get(floor)
        const upper = byFloor.get(floor + 1)
        if (lower === undefined || upper === undefined) continue
        connect(lower, upper, FLOOR_COST[kind], kind !== 'stairs' && place.isAccessible, kind)
      }
    }
    placeNodes.set(place.id, byFloor)
  }

  return { projection, nodes, adjacency, placeNodes }
}

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

export interface IndoorLeg {
  floor: number
  /** [lng, lat] along the leg. */
  line: [number, number][]
  metres: number
}

export interface FloorChange {
  via: 'stairs' | 'lift' | 'ramp'
  fromFloor: number
  toFloor: number
}

export interface IndoorRoute {
  legs: IndoorLeg[]
  /** changes[i] joins legs[i] to legs[i + 1]. */
  changes: FloorChange[]
  metres: number
}

function shortestPath(
  graph: IndoorGraph,
  start: number,
  ends: Set<number>,
  requireAccessible: boolean,
): number[] | null {
  const count = graph.nodes.length
  const best = new Array<number>(count).fill(Infinity)
  const previous = new Array<number>(count).fill(-1)
  const settled = new Array<boolean>(count).fill(false)
  best[start] = 0
  for (let step = 0; step < count; step += 1) {
    let current = -1
    let cost = Infinity
    for (let index = 0; index < count; index += 1) {
      if (!settled[index] && best[index] < cost) {
        current = index
        cost = best[index]
      }
    }
    if (current === -1) return null
    if (ends.has(current)) {
      const path: number[] = []
      for (let at = current; at !== -1; at = previous[at]) path.unshift(at)
      return path
    }
    settled[current] = true
    for (const edge of graph.adjacency[current]) {
      if (requireAccessible && !edge.accessible) continue
      const candidate = cost + edge.metres
      if (candidate < best[edge.to]) {
        best[edge.to] = candidate
        previous[edge.to] = current
      }
    }
  }
  return null
}

/**
 * The walk from one place to another inside the building — from an entrance
 * to a room, typically. Null when there is no way (a room on a floor with no
 * corridor drawn, or no step-free way when one was asked for).
 */
export function findIndoorRoute(
  graph: IndoorGraph,
  fromPlaceId: string,
  toPlaceId: string,
  options: { requireAccessible?: boolean; fromFloor?: number } = {},
): IndoorRoute | null {
  const starts = graph.placeNodes.get(fromPlaceId)
  const ends = graph.placeNodes.get(toPlaceId)
  if (!starts || !ends || starts.size === 0 || ends.size === 0) return null
  const start =
    options.fromFloor !== undefined && starts.has(options.fromFloor)
      ? starts.get(options.fromFloor)!
      : [...starts.values()][0]
  const path = shortestPath(graph, start, new Set(ends.values()), options.requireAccessible === true)
  if (!path) return null

  const legs: IndoorLeg[] = []
  const changes: FloorChange[] = []
  let leg: IndoorLeg | null = null
  let total = 0
  for (let index = 0; index < path.length; index += 1) {
    const node = graph.nodes[path[index]]
    if (index > 0) {
      const previous = graph.nodes[path[index - 1]]
      const edge = graph.adjacency[previous.id].find((candidate) => candidate.to === node.id)
      total += edge?.metres ?? 0
      if (edge && edge.via !== 'walk') {
        // Two floors by the same stairs are one instruction, "up to floor
        // 2", not "up to floor 1" followed by a leg of no length.
        const last = changes[changes.length - 1]
        const stub =
          leg !== null &&
          leg.line.length === 1 &&
          leg.metres === 0 &&
          changes.length > 0 &&
          legs.length === changes.length + 1
        if (stub && last.via === edge.via && last.toFloor === previous.floor) {
          last.toFloor = node.floor
          legs.pop()
        } else {
          changes.push({ via: edge.via, fromFloor: previous.floor, toFloor: node.floor })
        }
        leg = null
      } else if (leg) {
        leg.metres += edge?.metres ?? 0
      }
    }
    const geographic = fromLocal(graph.projection, node.x, node.y)
    const point: [number, number] = [geographic.longitude, geographic.latitude]
    if (!leg) {
      leg = { floor: node.floor, line: [point], metres: 0 }
      legs.push(leg)
    } else {
      leg.line.push(point)
    }
  }
  return { legs, changes, metres: total }
}

/** Walking distance inside the building from each entrance to a place. */
export function entranceDistances(
  graph: IndoorGraph,
  indoor: BuildingIndoor,
  toPlaceId: string,
  requireAccessible: boolean,
): { entrance: IndoorPlaceData; metres: number }[] {
  return indoor.places
    .filter((place) => place.kind === 'entrance' && (!requireAccessible || place.isAccessible))
    .flatMap((entrance) => {
      const route = findIndoorRoute(graph, entrance.id, toPlaceId, { requireAccessible })
      return route ? [{ entrance, metres: route.metres }] : []
    })
    .sort((a, b) => a.metres - b.metres)
}

// ---------------------------------------------------------------------------
// Floors from air pressure
// ---------------------------------------------------------------------------

/**
 * Air pressure falls about 0.12 hPa a metre near the ground, so one floor —
 * about 3.5 m — is about 0.4 hPa. A phone barometer is noisy in absolute
 * terms but steady from moment to moment, which is all a floor change needs:
 * the pressure is read when the walk enters a known floor, and floors are
 * counted from there. Weather moves pressure too, but by about 1 hPa in
 * hours, not in the minutes an indoor walk takes.
 *
 * Height from pressure by the barometric formula, h = H · ln(p0 / p) with a
 * scale height H of 8.43 km (15 °C). A floor change is declared only once
 * the height is well past halfway to the next floor, so standing on a landing
 * does not flicker between two.
 */
export class FloorTracker {
  floor: number
  private baseFloor: number
  private basePressure: number | null = null
  private smoothed: number | null = null
  private lastAt = 0
  private readonly floorMetres: number

  constructor(startFloor: number, floorMetres = 3.5) {
    this.floor = startFloor
    this.baseFloor = startFloor
    this.floorMetres = floorMetres
  }

  /** Start counting from `floor`, at whatever the pressure next reads. */
  reset(floor: number): void {
    this.floor = floor
    this.baseFloor = floor
    this.basePressure = null
    this.smoothed = null
  }

  /** Feeds a reading in hPa at time `at` (ms); returns the floor. */
  push(pressure: number, at: number): number {
    if (!Number.isFinite(pressure) || pressure < 300 || pressure > 1100) return this.floor
    if (this.smoothed === null) {
      this.smoothed = pressure
      this.basePressure = pressure
      this.lastAt = at
      return this.floor
    }
    const dt = Math.min(5, Math.max(0.01, (at - this.lastAt) / 1000))
    this.lastAt = at
    this.smoothed += (1 - Math.exp(-dt / 1.5)) * (pressure - this.smoothed)

    const height = 8434.5 * Math.log(this.basePressure! / this.smoothed)
    const floors = height / this.floorMetres
    const current = this.floor - this.baseFloor
    if (Math.abs(floors - current) > 0.65) {
      this.floor = this.baseFloor + Math.round(floors)
    }
    return this.floor
  }
}
