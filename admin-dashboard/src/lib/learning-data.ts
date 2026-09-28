import { supabase } from './supabase'
import { isMissingSchema } from './migration'
import type { PlaceEventInput, PlaceStats, Transition } from './learning'

/**
 * What the planner learns from, read for the analytics page (migration
 * 0007). The two functions return the same totals every visitor's planner
 * downloads; the raw events, readable by admins only, let the page test the
 * "where next" suggestions on visits they were not built from.
 */

export interface PlaceInfo {
  id: string
  kind: 'building' | 'spot' | 'photo'
  name: string
  category: string | null
}

export interface LearningData {
  stats: Map<string, PlaceStats>
  transitions: Transition[]
  events: PlaceEventInput[]
  places: Map<string, PlaceInfo>
  /** True when the events were cut off at the reading limit. */
  eventsCapped: boolean
}

const PAGE_ROWS = 1000
/** Enough visits to test the suggestions on; more only slows the page. */
const MAX_EVENTS = 20_000

/**
 * Every pair of places one after the other, a page at a time, as the app
 * reads them. Null when the function does not exist yet.
 */
async function fetchTransitions(): Promise<{ from_id: string; to_id: string; transitions: number }[] | null> {
  const rows: { from_id: string; to_id: string; transitions: number }[] = []
  for (let from = 0; ; from += PAGE_ROWS) {
    const { data, error } = await supabase
      .rpc('next_place_counts')
      .order('from_id')
      .order('to_id')
      .range(from, from + PAGE_ROWS - 1)
    if (error) {
      if (isMissingSchema(error)) return null
      throw new Error(error.message)
    }
    rows.push(...(data ?? []))
    if (!data || data.length < PAGE_ROWS) return rows
  }
}

/** Null when migration 0007 has not been run. */
export async function fetchLearningData(): Promise<LearningData | null> {
  const [learning, next] = await Promise.all([supabase.rpc('place_learning'), fetchTransitions()])
  if (learning.error) {
    if (isMissingSchema(learning.error)) return null
    throw new Error(learning.error.message)
  }
  if (next === null) return null

  const since = new Date(Date.now() - 180 * 86_400_000).toISOString()
  const events: PlaceEventInput[] = []
  let eventsCapped = false
  for (let from = 0; ; from += PAGE_ROWS) {
    if (from >= MAX_EVENTS) {
      eventsCapped = true
      break
    }
    const { data, error } = await supabase
      .from('place_events')
      .select('id, visit_id, place_id, kind, happened_at')
      .gte('happened_at', since)
      .order('happened_at', { ascending: false })
      .order('id', { ascending: true })
      .range(from, from + PAGE_ROWS - 1)
    if (error) throw new Error(error.message)
    events.push(...(data ?? []))
    if (!data || data.length < PAGE_ROWS) break
  }

  const [buildings, spots, photos] = await Promise.all([
    supabase.from('buildings').select('id, name, category'),
    supabase.from('tourist_spots').select('id, name, category'),
    supabase.from('photo_spots').select('id, name'),
  ])
  for (const result of [buildings, spots, photos]) if (result.error) throw new Error(result.error.message)
  const places = new Map<string, PlaceInfo>()
  for (const row of buildings.data ?? []) places.set(row.id, { id: row.id, kind: 'building', name: row.name, category: row.category })
  for (const row of spots.data ?? []) places.set(row.id, { id: row.id, kind: 'spot', name: row.name, category: row.category })
  for (const row of photos.data ?? []) places.set(row.id, { id: row.id, kind: 'photo', name: row.name, category: null })

  return {
    stats: new Map(
      (learning.data ?? []).map((row) => [
        row.place_id,
        {
          views: Number(row.views),
          arrivals: Number(row.arrivals),
          dwellCount: Number(row.dwell_count),
          dwellMedian: row.dwell_median === null ? null : Number(row.dwell_median),
        },
      ]),
    ),
    transitions: next.map((row) => ({ from: row.from_id, to: row.to_id, count: Number(row.transitions) })),
    // Oldest first, as the backtest wants them.
    events: events.reverse(),
    places,
    eventsCapped,
  }
}
