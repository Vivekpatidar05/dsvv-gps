import { supabase } from './supabase'
import { markerColorFor, photoSpotColor, touristSpotColor } from './theme'

export type PlaceKind = 'building' | 'spot' | 'photo'

/**
 * Buildings, tourist spots and photo spots flattened into one shape.
 *
 * A visitor looking at the campus map does not think in terms of three
 * database tables — they think "what is that place?". Merging them here means
 * the map, the search and the selection card each handle one type instead of
 * three near-identical ones.
 */
export interface Place {
  id: string
  kind: PlaceKind
  /** Photo spots have no slug — they are not deep-linked or QR-coded. */
  slug: string | null
  name: string
  category: string | null
  shortDesc: string | null
  latitude: number
  longitude: number
  coverPhoto: string | null
  /** Marker colour, resolved from the design system. */
  color: string
}

/**
 * Loads everything the map shows.
 *
 * No `is_active` filter is needed: the anonymous role's row level security
 * policy already restricts it to published rows, so an unfinished building
 * cannot leak onto a visitor's map even by mistake.
 */
export async function fetchPlaces(): Promise<Place[]> {
  const [buildings, spots, photos] = await Promise.all([
    supabase
      .from('buildings')
      .select('id, slug, name, category, short_desc, latitude, longitude, cover_photo'),
    supabase
      .from('tourist_spots')
      .select('id, slug, name, category, short_desc, latitude, longitude, cover_photo'),
    supabase.from('photo_spots').select('id, name, description, latitude, longitude'),
  ])

  const failure = buildings.error ?? spots.error ?? photos.error
  if (failure) throw new Error(failure.message)

  return [
    ...(buildings.data ?? []).map(
      (row): Place => ({
        id: row.id,
        kind: 'building',
        slug: row.slug,
        name: row.name,
        category: row.category,
        shortDesc: row.short_desc,
        latitude: row.latitude,
        longitude: row.longitude,
        coverPhoto: row.cover_photo,
        color: markerColorFor(row.category),
      }),
    ),
    ...(spots.data ?? []).map(
      (row): Place => ({
        id: row.id,
        kind: 'spot',
        slug: row.slug,
        name: row.name,
        category: row.category,
        shortDesc: row.short_desc,
        latitude: row.latitude,
        longitude: row.longitude,
        coverPhoto: row.cover_photo,
        color: touristSpotColor,
      }),
    ),
    ...(photos.data ?? []).map(
      (row): Place => ({
        id: row.id,
        kind: 'photo',
        slug: null,
        name: row.name,
        category: null,
        shortDesc: row.description,
        latitude: row.latitude,
        longitude: row.longitude,
        coverPhoto: null,
        color: photoSpotColor,
      }),
    ),
  ]
}

/** Where the deep link for a place points, or null if it has none. */
export function deepLinkFor(place: Place): string | null {
  if (!place.slug) return null
  return place.kind === 'building'
    ? `dsvvgps://building/${place.slug}`
    : `dsvvgps://spot/${place.slug}`
}
