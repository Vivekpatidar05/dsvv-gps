import { supabase } from './supabase'
import type { Building, TouristSpot } from '@/types/database'

export async function fetchBuildingBySlug(slug: string): Promise<Building | null> {
  const { data, error } = await supabase
    .from('buildings')
    .select('*')
    .eq('slug', slug)
    .maybeSingle()

  if (error) throw new Error(error.message)
  return data
}

export async function fetchTouristSpotBySlug(slug: string): Promise<TouristSpot | null> {
  const { data, error } = await supabase
    .from('tourist_spots')
    .select('*')
    .eq('slug', slug)
    .maybeSingle()

  if (error) throw new Error(error.message)
  return data
}

/**
 * Records that someone opened a building. Powers the dashboard's most-viewed
 * chart and the analytics page.
 *
 * Deliberately fire-and-forget: this is an anonymous counter, and a visitor
 * standing in front of a building on weak campus data should never see an
 * error — or wait — because a statistic failed to save. The anon role can
 * insert here but not read back, so nothing can be scraped either.
 */
export function logBuildingView(buildingId: string): void {
  void supabase
    .from('building_views')
    .insert({ building_id: buildingId })
    .then(() => undefined)
}

/** The small version of a stored photo — see storage.ts on the dashboard. */
export function toThumbnailUrl(url: string): string {
  const cut = url.lastIndexOf('/')
  if (cut === -1) return url
  return `${url.slice(0, cut + 1)}thumb_${url.slice(cut + 1)}`
}
