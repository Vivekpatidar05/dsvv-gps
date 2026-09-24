import type { StrKey } from './i18n'
import type { IndoorKind } from './indoor'

/** Floors as the building names them: ground, floor 2, basement 1. */
export function floorLabel(
  floor: number,
  tr: (key: StrKey, vars?: Record<string, string | number>) => string,
): string {
  if (floor === 0) return tr('floorGround')
  if (floor > 0) return tr('floorNumber', { n: floor })
  return tr('floorBasement', { n: -floor })
}

export const INDOOR_KIND_KEYS: Record<IndoorKind, StrKey> = {
  room: 'indoorKindRoom',
  office: 'indoorKindOffice',
  lab: 'indoorKindLab',
  classroom: 'indoorKindClassroom',
  hall: 'indoorKindHall',
  library: 'indoorKindLibrary',
  toilet: 'indoorKindToilet',
  water: 'indoorKindWater',
  entrance: 'indoorKindEntrance',
  stairs: 'indoorKindStairs',
  lift: 'indoorKindLift',
  ramp: 'indoorKindRamp',
}

export const VIA_KEYS: Record<'stairs' | 'lift' | 'ramp', StrKey> = {
  stairs: 'indoorViaStairs',
  lift: 'indoorViaLift',
  ramp: 'indoorViaRamp',
}

/** Kinds a visitor walks to; the rest are ways of getting there. */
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
