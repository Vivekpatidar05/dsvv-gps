import AsyncStorage from '@react-native-async-storage/async-storage'
import { enqueue } from './outbox'
import { currentVisitId } from './visit'
import { distanceMetres, type LatLng } from './geo'
import type { PlaceKind } from '@/types/database'

/**
 * The anonymous place events Plan My Visit learns from — see learning.ts and
 * migration 0007, section 3.
 *
 *   view    a place's page was opened
 *   arrive  a guided walk reached it
 *   dwell   the visitor left again, after this many minutes
 *
 * A stay is measured from arriving to the next guided walk starting nearby —
 * the moment someone moves on. A stay nobody moved on from (the app was
 * closed, the visit ended) is simply not recorded, rather than guessed.
 */

export interface PlaceRef {
  id: string
  kind: PlaceKind
}

const ARRIVAL_KEY = 'dsvv-gps.last-arrival'
/** Longer than this and it was not one stay, it was an afternoon. */
const MAX_STAY_MINUTES = 120
/** Shorter than this and they never really stopped. */
const MIN_STAY_MINUTES = 1
/** Leaving from further away than this means they moved on unguided first. */
const LEFT_WITHIN_METRES = 80

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const KINDS = new Set<string>(['building', 'spot', 'photo'])

function valid(place: PlaceRef | null | undefined): place is PlaceRef {
  return !!place && UUID.test(place.id) && KINDS.has(place.kind)
}

async function record(place: PlaceRef, kind: 'view' | 'arrive' | 'dwell', minutes?: number) {
  try {
    const visitId = await currentVisitId()
    enqueue([
      {
        table: 'place_events',
        row: {
          visit_id: visitId,
          place_id: place.id,
          place_kind: place.kind,
          kind,
          minutes: kind === 'dwell' ? minutes : null,
        },
      },
    ])
  } catch {
    // A statistic must never break the screen that recorded it.
  }
}

export function recordPlaceView(place: PlaceRef | null | undefined): void {
  if (valid(place)) void record(place, 'view')
}

interface StoredArrival extends PlaceRef {
  latitude: number
  longitude: number
  at: number
}

export async function recordArrival(place: PlaceRef | null | undefined, point: LatLng): Promise<void> {
  if (!valid(place)) return
  await record(place, 'arrive')
  const stored: StoredArrival = {
    id: place.id,
    kind: place.kind,
    latitude: point.latitude,
    longitude: point.longitude,
    at: Date.now(),
  }
  await AsyncStorage.setItem(ARRIVAL_KEY, JSON.stringify(stored)).catch(() => undefined)
}

/**
 * Call when a guided walk starts: if the visitor is leaving a place they
 * were guided to, how long they stayed is recorded.
 */
export async function recordDeparture(point: LatLng | null): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(ARRIVAL_KEY)
    if (!raw) return
    await AsyncStorage.removeItem(ARRIVAL_KEY)
    const arrival = JSON.parse(raw) as Partial<StoredArrival>
    if (
      typeof arrival.id !== 'string' ||
      typeof arrival.kind !== 'string' ||
      typeof arrival.at !== 'number' ||
      typeof arrival.latitude !== 'number' ||
      typeof arrival.longitude !== 'number'
    ) {
      return
    }
    const place = { id: arrival.id, kind: arrival.kind as PlaceKind }
    if (!valid(place) || !point) return
    const minutes = (Date.now() - arrival.at) / 60000
    if (minutes < MIN_STAY_MINUTES || minutes > MAX_STAY_MINUTES) return
    if (distanceMetres(point, { latitude: arrival.latitude, longitude: arrival.longitude }) > LEFT_WITHIN_METRES) {
      return
    }
    await record(place, 'dwell', Math.round(minutes * 10) / 10)
  } catch {
    // As above: never let this surface.
  }
}
