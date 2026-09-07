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
  /**
   * Other names people use for the place, matched by search alongside the name
   * so "Arvind Hostel" finds "Arvind Bhawan Hostel". Never displayed.
   */
  altNames: string[]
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
/** The columns the map needs from `buildings`, before alt_names existed. */
const BUILDING_COLUMNS =
  'id, slug, name, category, short_desc, latitude, longitude, cover_photo'

/** What the map uses. `alt_names` is absent on a database yet to be migrated. */
type BuildingPlaceRow = {
  id: string
  slug: string
  name: string
  category: string
  short_desc: string | null
  latitude: number
  longitude: number
  cover_photo: string | null
  alt_names?: string[] | null
}

/**
 * Fetch the buildings, asking for `alt_names` but not depending on it.
 *
 * Postgres rejects the whole query when a selected column does not exist, so a
 * phone that has picked up this code before the migration has been run would
 * show an empty map rather than a map without aliases. The app ships over the
 * air and the migration is applied by hand; they cannot be made simultaneous,
 * so the richer select is tried first and quietly narrowed if it is refused.
 */
async function fetchBuildingRows(): Promise<{
  data: BuildingPlaceRow[] | null
  error: { message: string } | null
}> {
  const rich = await supabase.from('buildings').select(`${BUILDING_COLUMNS}, alt_names`)
  if (!rich.error) return { data: rich.data as BuildingPlaceRow[], error: null }

  const plain = await supabase.from('buildings').select(BUILDING_COLUMNS)
  return {
    data: plain.data as BuildingPlaceRow[] | null,
    error: plain.error ? { message: plain.error.message } : null,
  }
}

export async function fetchPlaces(): Promise<Place[]> {
  const [buildings, spots, photos] = await Promise.all([
    fetchBuildingRows(),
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
        altNames: row.alt_names ?? [],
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
        altNames: [],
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
        altNames: [],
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
