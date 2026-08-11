import { supabase } from './supabase'
import { deleteByUrl } from './storage'
import type { TouristSpot, TouristSpotInsert, TouristSpotUpdate } from '@/types/database'

/** Unique violation — the only unique column on tourist_spots is `slug`. */
const UNIQUE_VIOLATION = '23505'

function describeWriteError(error: { code?: string; message: string }): Error {
  if (error.code === UNIQUE_VIOLATION) {
    return new Error(
      'Another tourist spot already uses this web address (slug). Change it to something unique.',
    )
  }
  return new Error(error.message)
}

/**
 * Fetches every tourist spot, ordered by name. As with buildings, the whole
 * set is a few kilobytes at campus scale, so search and filtering run in
 * memory and respond instantly.
 */
export async function fetchTouristSpots(): Promise<TouristSpot[]> {
  const { data, error } = await supabase
    .from('tourist_spots')
    .select('*')
    .order('name', { ascending: true })

  if (error) throw new Error(error.message)
  return data ?? []
}

export async function fetchTouristSpot(id: string): Promise<TouristSpot> {
  const { data, error } = await supabase.from('tourist_spots').select('*').eq('id', id).single()

  if (error) throw new Error(error.message)
  return data
}

export async function createTouristSpot(input: TouristSpotInsert): Promise<TouristSpot> {
  const { data, error } = await supabase.from('tourist_spots').insert(input).select().single()

  if (error) throw describeWriteError(error)
  return data
}

export async function updateTouristSpot(
  id: string,
  input: TouristSpotUpdate,
): Promise<TouristSpot> {
  const { data, error } = await supabase
    .from('tourist_spots')
    .update(input)
    .eq('id', id)
    .select()
    .single()

  if (error) throw describeWriteError(error)
  return data
}

/**
 * Deletes a tourist spot, then its media. Row first for the same reason as
 * buildings: unreferenced files waste a little quota, whereas a live record
 * pointing at deleted images is something visitors would see.
 */
export async function deleteTouristSpot(spot: TouristSpot): Promise<void> {
  const { error } = await supabase.from('tourist_spots').delete().eq('id', spot.id)
  if (error) throw new Error(error.message)

  const mediaUrls = [...spot.photos, spot.cover_photo, spot.panorama_url].filter(
    (url): url is string => Boolean(url),
  )

  if (mediaUrls.length > 0) {
    try {
      await deleteByUrl(...mediaUrls)
    } catch {
      // Best effort — the spot is gone, which is what the admin asked for.
    }
  }
}
