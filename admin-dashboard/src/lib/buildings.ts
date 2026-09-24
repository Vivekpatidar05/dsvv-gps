import { supabase } from './supabase'
import { deleteByUrl } from './storage'
import type { Building, BuildingInsert, BuildingUpdate } from '@/types/database'

/**
 * Postgres unique-violation. The only unique column on buildings is `slug`, so
 * this always means the slug is taken — a far more useful message than
 * 'duplicate key value violates unique constraint "buildings_slug_key"'.
 */
const UNIQUE_VIOLATION = '23505'

function describeWriteError(error: { code?: string; message: string }): Error {
  if (error.code === UNIQUE_VIOLATION) {
    return new Error(
      'Another building already uses this web address (slug). Change it to something unique.',
    )
  }
  return new Error(error.message)
}

/**
 * Fetches every building, ordered by name.
 *
 * All of them, deliberately: a 93-acre campus has on the order of a hundred
 * buildings, which is a few kilobytes. Filtering that in memory makes search
 * instant with no debounce and no request per keystroke. Past roughly a
 * thousand rows this should move to server-side filtering with pagination.
 */
export async function fetchBuildings(): Promise<Building[]> {
  const { data, error } = await supabase
    .from('buildings')
    .select('*')
    .order('name', { ascending: true })

  if (error) throw error
  return data ?? []
}

/** Loads one building for the edit form. */
export async function fetchBuilding(id: string): Promise<Building> {
  const { data, error } = await supabase.from('buildings').select('*').eq('id', id).single()

  if (error) throw new Error(error.message)
  return data
}

export async function createBuilding(input: BuildingInsert): Promise<Building> {
  const { data, error } = await supabase.from('buildings').insert(input).select().single()

  if (error) throw describeWriteError(error)
  return data
}

export async function updateBuilding(id: string, input: BuildingUpdate): Promise<Building> {
  const { data, error } = await supabase
    .from('buildings')
    .update(input)
    .eq('id', id)
    .select()
    .single()

  if (error) throw describeWriteError(error)
  return data
}

/**
 * Saves a building's outline and height (migration 0007).
 *
 * Kept apart from the main save on purpose: until 0007 is run the columns do
 * not exist, and one unknown column fails a whole update. Saving them on
 * their own means a database behind the dashboard can never stop a building
 * being saved.
 */
export async function updateBuildingShape(
  id: string,
  shape: { outline: [number, number][] | null; height_metres: number | null },
): Promise<void> {
  const { error } = await supabase.from('buildings').update(shape).eq('id', id)
  if (error) throw new Error(error.message)
}

/**
 * Deletes a building and then its photos.
 *
 * Order matters. The row is the source of truth, so it goes first: if media
 * cleanup then fails we are left with unreferenced files wasting quota, which
 * is recoverable. Deleting the files first and failing on the row would leave
 * a live building with broken images, which visitors would see.
 *
 * Its rows in building_views are removed by the ON DELETE CASCADE in the
 * schema, so analytics does not accumulate orphans.
 */
export async function deleteBuilding(building: Building): Promise<void> {
  const { error } = await supabase.from('buildings').delete().eq('id', building.id)
  if (error) throw error

  const mediaUrls = [...building.photos, building.cover_photo, building.panorama_url].filter(
    (url): url is string => Boolean(url),
  )

  if (mediaUrls.length > 0) {
    try {
      await deleteByUrl(...mediaUrls)
    } catch {
      // Best effort. The building is gone, which is what the admin asked for.
    }
  }
}
