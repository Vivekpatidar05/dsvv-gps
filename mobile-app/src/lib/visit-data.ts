import { supabase } from './supabase'
import type { OpeningHours } from './visit-planner'
import { HELP_POINT_KINDS, type HelpPointKind } from '@/types/database'

/**
 * The building facts the planner and the Help screen need and the map does
 * not: opening hours, closed days and facilities.
 *
 * Kept out of `Place` on purpose. `Place` feeds the map, the lists and the
 * search, and is cached under its own key; widening it would change the shape
 * of data already cached on every phone. This is a second, small query under
 * its own cache key, read only by the screens that use it.
 */
export interface BuildingFacts extends OpeningHours {
  id: string
  /** Amenity keys, as in FACILITIES — 'drinking_water', 'toilets', … */
  facilities: string[]
}

export async function fetchBuildingFacts(): Promise<BuildingFacts[]> {
  const { data, error } = await supabase
    .from('buildings')
    .select('id, opens_at, closes_at, closed_on, facilities')
  if (error) throw new Error(error.message)
  return (data ?? []).map((row) => ({
    id: row.id,
    opensAt: row.opens_at,
    closesAt: row.closes_at,
    closedOn: row.closed_on ?? [],
    facilities: row.facilities ?? [],
  }))
}

export interface HelpPoint {
  id: string
  kind: HelpPointKind
  name: string
  nameHi: string | null
  phone: string | null
  hours: string | null
  hoursHi: string | null
  note: string | null
  noteHi: string | null
  /** Null for a point that is only a phone number. */
  latitude: number | null
  longitude: number | null
}

const KNOWN_KINDS = new Set<string>(HELP_POINT_KINDS)

/**
 * Whether Postgres refused because the table is not there yet.
 *
 * The app ships over the air and migration 0006 is run by hand, so for a while
 * a phone can be ahead of the database. That is not a failure — it means there
 * are no help points yet — and the screen should show everything else it has
 * rather than an error. PostgREST reports it as PGRST205; Postgres itself, as
 * 42P01.
 */
function isMissingTable(error: { code?: string; message: string }): boolean {
  return (
    error.code === 'PGRST205' ||
    error.code === '42P01' ||
    /could not find the table|does not exist/i.test(error.message)
  )
}

export async function fetchHelpPoints(): Promise<HelpPoint[]> {
  const { data, error } = await supabase
    .from('help_points')
    .select(
      'id, kind, name, name_hi, phone, hours, hours_hi, note, note_hi, latitude, longitude',
    )
  if (error) {
    if (isMissingTable(error)) return []
    throw new Error(error.message)
  }
  return (data ?? [])
    // A kind added in the dashboard before this app knows it has no icon or
    // label here; leaving it out is better than showing a raw key.
    .filter((row) => KNOWN_KINDS.has(row.kind))
    .map((row) => ({
      id: row.id,
      kind: row.kind,
      name: row.name,
      nameHi: row.name_hi,
      phone: row.phone,
      hours: row.hours,
      hoursHi: row.hours_hi,
      note: row.note,
      noteHi: row.note_hi,
      latitude: row.latitude,
      longitude: row.longitude,
    }))
}
