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
  /** Null until someone has translated it; every reader falls back to `name`. */
  nameHi: string | null
  category: string | null
  shortDesc: string | null
  shortDescHi: string | null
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
/** Everything the map reads, whichever table the row came from. */
type PlaceRow = {
  id: string
  slug?: string
  name: string
  name_hi?: string | null
  category?: string
  short_desc?: string | null
  short_desc_hi?: string | null
  description?: string | null
  description_hi?: string | null
  latitude: number
  longitude: number
  cover_photo?: string | null
  alt_names?: string[] | null
}

type Fetched = { data: PlaceRow[] | null; error: { message: string } | null }

/**
 * Select the newer columns without depending on them.
 *
 * Postgres rejects an entire query when one selected column does not exist, so
 * a phone that has picked up this code before the migrations have been run
 * would show an empty map rather than a map without translations. The app ships
 * over the air and the migrations are applied by hand; the two cannot be made
 * simultaneous, so the richer select is tried first and quietly narrowed if it
 * is refused.
 */
async function selectPlaces(
  table: 'buildings' | 'tourist_spots' | 'photo_spots',
  base: string,
  extra: string,
): Promise<Fetched> {
  // Cast through `unknown`: the client infers a row type by parsing the select
  // string at compile time, and it cannot parse one assembled at runtime. The
  // shape is asserted by PlaceRow instead, whose fields are all optional
  // precisely because the narrowed query returns fewer of them.
  const rich = await supabase.from(table).select(`${base}, ${extra}`)
  if (!rich.error) return { data: rich.data as unknown as PlaceRow[], error: null }

  const plain = await supabase.from(table).select(base)
  return {
    data: (plain.data ?? null) as unknown as PlaceRow[] | null,
    error: plain.error ? { message: plain.error.message } : null,
  }
}

const MAPPED_COLUMNS = 'id, slug, name, category, short_desc, latitude, longitude, cover_photo'
const MAPPED_EXTRAS = 'name_hi, short_desc_hi'


export async function fetchPlaces(): Promise<Place[]> {
  const [buildings, spots, photos] = await Promise.all([
    selectPlaces('buildings', MAPPED_COLUMNS, `${MAPPED_EXTRAS}, alt_names`),
    selectPlaces('tourist_spots', MAPPED_COLUMNS, MAPPED_EXTRAS),
    selectPlaces(
      'photo_spots',
      'id, name, description, latitude, longitude',
      'name_hi, description_hi',
    ),
  ])

  const failure = buildings.error ?? spots.error ?? photos.error
  if (failure) throw new Error(failure.message)

  return [
    ...(buildings.data ?? []).map(
      (row): Place => ({
        id: row.id,
        kind: 'building',
        slug: row.slug ?? null,
        name: row.name,
        nameHi: row.name_hi ?? null,
        category: row.category ?? null,
        shortDesc: row.short_desc ?? null,
        shortDescHi: row.short_desc_hi ?? null,
        latitude: row.latitude,
        longitude: row.longitude,
        coverPhoto: row.cover_photo ?? null,
        altNames: row.alt_names ?? [],
        color: markerColorFor(row.category ?? null),
      }),
    ),
    ...(spots.data ?? []).map(
      (row): Place => ({
        id: row.id,
        kind: 'spot',
        slug: row.slug ?? null,
        name: row.name,
        nameHi: row.name_hi ?? null,
        category: row.category ?? null,
        shortDesc: row.short_desc ?? null,
        shortDescHi: row.short_desc_hi ?? null,
        latitude: row.latitude,
        longitude: row.longitude,
        coverPhoto: row.cover_photo ?? null,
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
        nameHi: row.name_hi ?? null,
        category: null,
        shortDesc: row.description ?? null,
        shortDescHi: row.description_hi ?? null,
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
