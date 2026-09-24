import type { IndoorPlace, IndoorPlaceKind } from '@/types/database'
import type { LngLat } from './geo'
import { kindName } from './indoor-check'

/**
 * The indoor editor's form for one room, door, staircase or lift, and the
 * rules it is checked by — the same the database enforces
 * (indoor_places_named, indoor_places_floor_span), said in words first.
 */

/** Kinds that need no name: a door or a lift is found by what it is. */
export const NAMELESS_KINDS: ReadonlySet<IndoorPlaceKind> = new Set([
  'entrance',
  'stairs',
  'lift',
  'ramp',
  'toilet',
  'water',
])

/** Kinds that join floors. */
export const CONNECTOR_KINDS: ReadonlySet<IndoorPlaceKind> = new Set(['stairs', 'lift', 'ramp'])

export interface PlaceDraft {
  /** Set when editing a saved place. */
  id: string | null
  kind: IndoorPlaceKind
  name: string
  nameHi: string
  /** For stairs, lifts and ramps: the highest floor served, as chosen. */
  topFloor: string
  isAccessible: boolean
  isActive: boolean
  position: LngLat | null
}

export function emptyDraft(kind: IndoorPlaceKind = 'room'): PlaceDraft {
  return {
    id: null,
    kind,
    name: '',
    nameHi: '',
    topFloor: '',
    isAccessible: kind !== 'stairs',
    isActive: true,
    position: null,
  }
}

export function draftFrom(place: IndoorPlace): PlaceDraft {
  return {
    id: place.id,
    kind: place.kind,
    name: place.name ?? '',
    nameHi: place.name_hi ?? '',
    topFloor: place.top_floor === null ? '' : String(place.top_floor),
    isAccessible: place.is_accessible,
    isActive: place.is_active,
    position: [place.longitude, place.latitude],
  }
}

/** What is wrong with a draft, or null when it can be saved. */
export function draftProblem(draft: PlaceDraft, floor: number): string | null {
  if (!draft.position) return 'Click the map where it is.'
  if (!NAMELESS_KINDS.has(draft.kind) && draft.name.trim() === '') {
    return `A ${kindName(draft.kind).toLowerCase()} needs a name, so visitors can search for it.`
  }
  if (CONNECTOR_KINDS.has(draft.kind)) {
    const top = Number(draft.topFloor)
    if (draft.topFloor.trim() === '' || !Number.isInteger(top)) return 'Choose the highest floor it reaches.'
    if (top <= floor) return 'The highest floor it reaches must be above this one.'
    if (top > 100) return 'That is higher than any building here.'
  }
  return null
}

/** The row to write for a draft on `floor` — call only when draftProblem is null. */
export function draftToRow(draft: PlaceDraft, buildingId: string, floor: number) {
  const [longitude, latitude] = draft.position!
  const connector = CONNECTOR_KINDS.has(draft.kind)
  return {
    building_id: buildingId,
    kind: draft.kind,
    name: draft.name.trim() || null,
    name_hi: draft.nameHi.trim() || null,
    floor,
    top_floor: connector ? Number(draft.topFloor) : null,
    latitude,
    longitude,
    // Stairs are never step-free, whatever the box said before the kind changed.
    is_accessible: draft.kind === 'stairs' ? false : draft.isAccessible,
    is_active: draft.isActive,
  }
}
