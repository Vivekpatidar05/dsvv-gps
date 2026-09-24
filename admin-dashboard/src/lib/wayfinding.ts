import { supabase } from './supabase'
import { isMissingSchema } from './migration'
import type { JunctionTotal } from './wayfinding-analysis'
import type { JunctionSign, JunctionSignInsert } from '@/types/database'

/**
 * Reading what the navigation screen records (migration 0007): junction
 * outcomes, reroutes and Help-screen opens, plus the signs staff put up.
 * Each returns null when the migration has not been run.
 */

export async function fetchJunctionTotals(from: Date, to: Date): Promise<JunctionTotal[] | null> {
  const { data, error } = await supabase.rpc('junction_outcomes', {
    from_ts: from.toISOString(),
    to_ts: to.toISOString(),
  })
  if (error) {
    if (isMissingSchema(error)) return null
    throw new Error(error.message)
  }
  return (data ?? []).map((row) => ({
    latitude: row.latitude,
    longitude: row.longitude,
    passes: Number(row.passes),
    wrong: Number(row.wrong),
    top_destination: row.top_destination,
  }))
}

const PAGE_ROWS = 1000
/** More points than this add nothing to a heat map of one campus. */
const MAX_POINTS = 5000

export interface EventPoint {
  latitude: number
  longitude: number
  happened_at: string
}

/** Where the Help screen was opened, or walks were rerouted, since `since`. */
export async function fetchEventPoints(
  kind: 'help' | 'reroute',
  since: Date,
): Promise<EventPoint[] | null> {
  const points: EventPoint[] = []
  for (let from = 0; from < MAX_POINTS; from += PAGE_ROWS) {
    const { data, error } = await supabase
      .from('wayfinding_events')
      .select('latitude, longitude, happened_at')
      .eq('kind', kind)
      .gte('happened_at', since.toISOString())
      .order('happened_at', { ascending: false })
      .range(from, from + PAGE_ROWS - 1)
    if (error) {
      if (isMissingSchema(error)) return null
      throw new Error(error.message)
    }
    points.push(...(data ?? []))
    if (!data || data.length < PAGE_ROWS) break
  }
  return points
}

export async function fetchSigns(): Promise<JunctionSign[] | null> {
  const { data, error } = await supabase
    .from('junction_signs')
    .select('*')
    .order('installed_on', { ascending: false })
  if (error) {
    if (isMissingSchema(error)) return null
    throw new Error(error.message)
  }
  return data ?? []
}

export async function createSign(input: JunctionSignInsert): Promise<JunctionSign> {
  const { data, error } = await supabase.from('junction_signs').insert(input).select().single()
  if (error) throw new Error(error.message)
  return data
}

export async function deleteSign(id: string): Promise<void> {
  const { error } = await supabase.from('junction_signs').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

/** Names of every place a visitor can be guided to, by id. */
export async function fetchPlaceNames(): Promise<Map<string, string>> {
  const [buildings, spots, photos] = await Promise.all([
    supabase.from('buildings').select('id, name'),
    supabase.from('tourist_spots').select('id, name'),
    supabase.from('photo_spots').select('id, name'),
  ])
  const names = new Map<string, string>()
  for (const result of [buildings, spots, photos]) {
    if (result.error) throw new Error(result.error.message)
    for (const row of result.data ?? []) names.set(row.id, row.name)
  }
  return names
}
