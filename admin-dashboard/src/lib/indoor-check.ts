import {
  ATTACH_METRES,
  CONNECTOR_KINDS,
  buildIndoorGraph,
  entranceDistances,
  type BuildingIndoor,
  type IndoorKind,
  type IndoorPlaceData,
} from './indoor-graph'

/**
 * What stops an indoor map working for visitors, found by routing it the way
 * the app will (indoor-graph.ts is the app's own routing).
 *
 * Pure, and checked by scripts/test-indoor-graph.mjs.
 */

/** Places a visitor can ask to be taken to. */
export const DESTINATION_KINDS: ReadonlySet<IndoorKind> = new Set([
  'room',
  'office',
  'lab',
  'classroom',
  'hall',
  'library',
  'toilet',
  'water',
])

export interface IndoorIssue {
  /** 'problem' stops a route; 'note' is worth a look. */
  level: 'problem' | 'note'
  message: string
  /** The place or floor to show, when there is one. */
  placeId?: string
  floor?: number
}

export interface IndoorReport {
  issues: IndoorIssue[]
  destinations: number
  /** Destinations with a route from at least one entrance. */
  reachable: number
}

/** "Ground floor", "1st floor", "Basement", "Basement 2". */
export function floorName(floor: number): string {
  if (floor === 0) return 'Ground floor'
  if (floor === -1) return 'Basement'
  if (floor < -1) return `Basement ${-floor}`
  const lastTwo = floor % 100
  const suffix =
    lastTwo >= 11 && lastTwo <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[floor % 10] ?? 'th'
  return `${floor}${suffix} floor`
}

const KIND_NAMES: Record<IndoorKind, string> = {
  room: 'Room',
  office: 'Office',
  lab: 'Lab',
  classroom: 'Classroom',
  hall: 'Hall',
  library: 'Library',
  toilet: 'Toilet',
  water: 'Drinking water',
  entrance: 'Entrance',
  stairs: 'Stairs',
  lift: 'Lift',
  ramp: 'Ramp',
}

export function kindName(kind: IndoorKind): string {
  return KIND_NAMES[kind]
}

/** A place as a person would call it: its name, or its kind and floor. */
export function placeLabel(place: Pick<IndoorPlaceData, 'kind' | 'name' | 'floor'>): string {
  return place.name?.trim() || `${KIND_NAMES[place.kind]}, ${floorName(place.floor).toLowerCase()}`
}

export function checkIndoorMap(indoor: BuildingIndoor): IndoorReport {
  const issues: IndoorIssue[] = []
  const graph = buildIndoorGraph(indoor)
  const entrances = indoor.places.filter((place) => place.kind === 'entrance')

  // Whether a place's node on a floor is joined to a corridor there.
  const joined = (place: IndoorPlaceData, floor: number) => {
    const node = graph.placeNodes.get(place.id)?.get(floor)
    return node !== undefined && graph.adjacency[node].some((edge) => edge.via === 'walk')
  }

  if (entrances.length === 0 && indoor.places.length > 0) {
    issues.push({
      level: 'problem',
      message:
        'No entrance yet. Mark at least one door on the ground floor — routes into the building start there.',
    })
  }
  if (entrances.length > 0 && !entrances.some((entrance) => entrance.isAccessible)) {
    issues.push({
      level: 'note',
      message: 'No entrance is marked step-free, so the app cannot offer a wheelchair route in.',
    })
  }

  for (const place of indoor.places) {
    const connector = CONNECTOR_KINDS.has(place.kind)
    if (connector && (place.topFloor === null || place.topFloor <= place.floor)) {
      issues.push({
        level: 'problem',
        message: `${placeLabel(place)} serves only one floor. Set the highest floor it reaches.`,
        placeId: place.id,
        floor: place.floor,
      })
    }
    const top = connector && place.topFloor !== null ? Math.max(place.floor, place.topFloor) : place.floor
    for (let floor = place.floor; floor <= top; floor += 1) {
      if (!joined(place, floor)) {
        issues.push({
          level: 'problem',
          message: `${placeLabel(place)} is more than ${ATTACH_METRES} m from any corridor on the ${floorName(floor).toLowerCase()}. Draw a corridor to it.`,
          placeId: place.id,
          floor,
        })
      }
    }
  }

  const destinations = indoor.places.filter((place) => DESTINATION_KINDS.has(place.kind))
  let reachable = 0
  for (const place of destinations) {
    if (entrances.length === 0) continue
    if (entranceDistances(graph, indoor, place.id, false).length === 0) {
      issues.push({
        level: 'problem',
        message: `${placeLabel(place)} cannot be reached from any entrance. Check its corridor joins the others, and that stairs or a lift reach its floor.`,
        placeId: place.id,
        floor: place.floor,
      })
      continue
    }
    reachable += 1
    if (
      entrances.some((entrance) => entrance.isAccessible) &&
      place.isAccessible &&
      entranceDistances(graph, indoor, place.id, true).length === 0
    ) {
      issues.push({
        level: 'note',
        message: `There is no step-free way to ${placeLabel(place)} — only stairs or a corridor with steps lead there. If there is a lift or ramp, add it.`,
        placeId: place.id,
        floor: place.floor,
      })
    }
  }

  for (const plan of indoor.plans) {
    if (plan.corners.length !== 4) {
      issues.push({
        level: 'note',
        message: `The ${floorName(plan.floor).toLowerCase()} plan has not been placed on the map yet, so visitors do not see it.`,
        floor: plan.floor,
      })
    }
  }

  return { issues, destinations: destinations.length, reachable }
}
