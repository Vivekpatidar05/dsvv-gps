import { supabase } from './supabase'
import { deleteByUrl } from './storage'
import type { PhotoSpot, PhotoSpotInsert, PhotoSpotUpdate } from '@/types/database'

/**
 * Photo spots are the simplest record in the system: no slug, no category, no
 * narration. They exist only to answer "where should I take a picture?", so
 * they carry a name, a pin, a best time and some sample shots.
 */
export async function fetchPhotoSpots(): Promise<PhotoSpot[]> {
  const { data, error } = await supabase
    .from('photo_spots')
    .select('*')
    .order('name', { ascending: true })

  if (error) throw new Error(error.message)
  return data ?? []
}

export async function fetchPhotoSpot(id: string): Promise<PhotoSpot> {
  const { data, error } = await supabase.from('photo_spots').select('*').eq('id', id).single()

  if (error) throw new Error(error.message)
  return data
}

export async function createPhotoSpot(input: PhotoSpotInsert): Promise<PhotoSpot> {
  const { data, error } = await supabase.from('photo_spots').insert(input).select().single()

  if (error) throw new Error(error.message)
  return data
}

export async function updatePhotoSpot(id: string, input: PhotoSpotUpdate): Promise<PhotoSpot> {
  const { data, error } = await supabase
    .from('photo_spots')
    .update(input)
    .eq('id', id)
    .select()
    .single()

  if (error) throw new Error(error.message)
  return data
}

/** Row first, then media — same reasoning as buildings and tourist spots. */
export async function deletePhotoSpot(spot: PhotoSpot): Promise<void> {
  const { error } = await supabase.from('photo_spots').delete().eq('id', spot.id)
  if (error) throw new Error(error.message)

  if (spot.sample_photos.length > 0) {
    try {
      await deleteByUrl(...spot.sample_photos)
    } catch {
      // Best effort — the spot is gone, which is what the admin asked for.
    }
  }
}
