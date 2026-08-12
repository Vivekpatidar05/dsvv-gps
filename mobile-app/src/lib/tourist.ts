import { supabase } from './supabase'
import type { TouristSpot } from '@/types/database'

/**
 * Tourist spots for the Tourist Mode list.
 *
 * Ordered by category then name so temples group together, which is how a
 * pilgrim visitor thinks about the campus. As everywhere else, no is_active
 * filter is needed — the anonymous role's policy only returns published rows.
 */
export async function fetchTouristSpotList(): Promise<TouristSpot[]> {
  const { data, error } = await supabase
    .from('tourist_spots')
    .select('*')
    .order('category', { ascending: true })
    .order('name', { ascending: true })

  if (error) throw new Error(error.message)
  return data ?? []
}

export const TOURIST_CATEGORY_LABELS: Record<string, string> = {
  temple: 'Temples',
  heritage: 'Heritage',
  garden: 'Gardens',
  research: 'Research',
}

export function touristCategoryLabel(category: string): string {
  return TOURIST_CATEGORY_LABELS[category] ?? category
}
