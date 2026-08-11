import { supabase } from './supabase'
import { deleteByUrl } from './storage'
import type { Building } from '@/types/database'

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
