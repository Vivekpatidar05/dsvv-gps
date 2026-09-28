import { supabase } from './supabase'
import { isMissingSchema } from './migration'
import { deleteByUrl } from './storage'
import type {
  FloorPlan,
  IndoorPath,
  IndoorPlace,
  IndoorPlaceInsert,
  IndoorPlaceUpdate,
  PathPoints,
} from '@/types/database'
import type { BuildingIndoor } from './indoor-graph'

/**
 * Floor plans, corridors and rooms for one building (migration 0007).
 *
 * Admins read every row, including hidden ones; the app sees only active
 * plans that have been placed on the map, and active places.
 */

export interface IndoorData {
  plans: FloorPlan[]
  corridors: IndoorPath[]
  places: IndoorPlace[]
}

/** Null when migration 0007 has not been run. */
export async function fetchIndoorData(buildingId: string): Promise<IndoorData | null> {
  const [plans, corridors, places] = await Promise.all([
    supabase.from('floor_plans').select('*').eq('building_id', buildingId).order('floor'),
    supabase.from('indoor_paths').select('*').eq('building_id', buildingId).order('created_at'),
    supabase.from('indoor_places').select('*').eq('building_id', buildingId).order('floor').order('name'),
  ])
  for (const result of [plans, corridors, places]) {
    if (!result.error) continue
    if (isMissingSchema(result.error)) return null
    throw new Error(result.error.message)
  }
  return { plans: plans.data ?? [], corridors: corridors.data ?? [], places: places.data ?? [] }
}

/** PostgREST answers at most this many rows per request on Supabase. */
const PAGE_ROWS = 1000

/**
 * Indoor places per building, for the buildings list. Read a page at a time:
 * past a thousand rooms campus-wide, one request would leave buildings out.
 */
export async function fetchIndoorCounts(): Promise<Map<string, number> | null> {
  const counts = new Map<string, number>()
  for (let from = 0; ; from += PAGE_ROWS) {
    const { data, error } = await supabase
      .from('indoor_places')
      .select('building_id')
      .order('id')
      .range(from, from + PAGE_ROWS - 1)
    if (error) {
      if (isMissingSchema(error)) return null
      throw new Error(error.message)
    }
    for (const row of data ?? []) counts.set(row.building_id, (counts.get(row.building_id) ?? 0) + 1)
    if (!data || data.length < PAGE_ROWS) return counts
  }
}

/**
 * The editor's data as the app will see it: hidden plans and places left
 * out, as the app's row level security does. Unplaced plans are kept (with
 * no corners) only so the check can say they are unplaced.
 */
export function asVisitorsSee(data: IndoorData, buildingId: string): BuildingIndoor {
  return {
    buildingId,
    plans: data.plans
      .filter((plan) => plan.is_active)
      .map((plan) => ({
        id: plan.id,
        buildingId,
        floor: plan.floor,
        imageUrl: plan.image_url,
        corners: plan.corners ?? [],
      })),
    corridors: data.corridors.map((corridor) => ({
      id: corridor.id,
      buildingId,
      floor: corridor.floor,
      points: corridor.points,
      isAccessible: corridor.is_accessible,
    })),
    places: data.places
      .filter((place) => place.is_active)
      .map((place) => ({
        id: place.id,
        buildingId,
        kind: place.kind,
        name: place.name,
        nameHi: place.name_hi,
        floor: place.floor,
        topFloor: place.top_floor,
        latitude: place.latitude,
        longitude: place.longitude,
        isAccessible: place.is_accessible,
      })),
  }
}

// -----------------------------------------------------------------------------
// Floor plans
// -----------------------------------------------------------------------------

/** One plan per floor (unique in the table): a new image replaces the old row's. */
export async function saveFloorPlanImage(
  buildingId: string,
  floor: number,
  imageUrl: string,
  existing: FloorPlan | null,
): Promise<FloorPlan> {
  if (existing) {
    // A new image has new proportions, so the old placement no longer fits:
    // clear it, and the plan is hidden from visitors until placed again.
    const { data, error } = await supabase
      .from('floor_plans')
      .update({ image_url: imageUrl, corners: null })
      .eq('id', existing.id)
      .select()
      .single()
    if (error) throw new Error(error.message)
    try {
      await deleteByUrl(existing.image_url)
    } catch {
      // An orphaned image wastes a little storage; the plan itself is saved.
    }
    return data
  }
  const { data, error } = await supabase
    .from('floor_plans')
    .insert({ building_id: buildingId, floor, image_url: imageUrl })
    .select()
    .single()
  if (error) throw new Error(error.message)
  return data
}

export async function updateFloorPlan(
  id: string,
  changes: { corners?: PathPoints | null; is_active?: boolean },
): Promise<FloorPlan> {
  const { data, error } = await supabase.from('floor_plans').update(changes).eq('id', id).select().single()
  if (error) throw new Error(error.message)
  return data
}

export async function deleteFloorPlan(plan: FloorPlan): Promise<void> {
  const { error } = await supabase.from('floor_plans').delete().eq('id', plan.id)
  if (error) throw new Error(error.message)
  try {
    await deleteByUrl(plan.image_url)
  } catch {
    // Best effort, as for photos.
  }
}

// -----------------------------------------------------------------------------
// Corridors
// -----------------------------------------------------------------------------

export async function createCorridor(
  buildingId: string,
  floor: number,
  points: PathPoints,
): Promise<IndoorPath> {
  const { data, error } = await supabase
    .from('indoor_paths')
    .insert({ building_id: buildingId, floor, points })
    .select()
    .single()
  if (error) throw new Error(error.message)
  return data
}

export async function updateCorridor(id: string, changes: { is_accessible: boolean }): Promise<IndoorPath> {
  const { data, error } = await supabase.from('indoor_paths').update(changes).eq('id', id).select().single()
  if (error) throw new Error(error.message)
  return data
}

export async function deleteCorridor(id: string): Promise<void> {
  const { error } = await supabase.from('indoor_paths').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

// -----------------------------------------------------------------------------
// Rooms, doors, stairs and lifts
// -----------------------------------------------------------------------------

export async function createPlace(input: IndoorPlaceInsert): Promise<IndoorPlace> {
  const { data, error } = await supabase.from('indoor_places').insert(input).select().single()
  if (error) throw new Error(error.message)
  return data
}

export async function updatePlace(id: string, changes: IndoorPlaceUpdate): Promise<IndoorPlace> {
  const { data, error } = await supabase.from('indoor_places').update(changes).eq('id', id).select().single()
  if (error) throw new Error(error.message)
  return data
}

export async function deletePlace(id: string): Promise<void> {
  const { error } = await supabase.from('indoor_places').delete().eq('id', id)
  if (error) throw new Error(error.message)
}
