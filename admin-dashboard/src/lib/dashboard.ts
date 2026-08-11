import { supabase } from './supabase'
import type { BuildingViewCount, VisitorCheckin } from '@/types/database'

/**
 * Everything the dashboard shows, fetched in one round of parallel queries.
 */
export interface DashboardData {
  buildingCount: number
  touristSpotCount: number
  /** Check-ins since midnight, local time. */
  visitorsToday: number
  /** Check-ins in the last seven days. */
  checkinsThisWeek: number
  topBuildings: BuildingViewCount[]
  recentCheckins: VisitorCheckin[]
}

/** Midnight this morning, in the browser's timezone. */
function startOfToday(): Date {
  const date = new Date()
  date.setHours(0, 0, 0, 0)
  return date
}

/** Midnight seven days ago — a rolling week, not the calendar week. */
function startOfWeek(): Date {
  const date = startOfToday()
  date.setDate(date.getDate() - 6)
  return date
}

/**
 * `head: true` asks PostgREST for the row count without any row data, so the
 * stat cards cost four tiny responses rather than four full table downloads.
 */
async function countRows(
  table: 'buildings' | 'tourist_spots' | 'visitor_checkins',
  since?: Date,
): Promise<number> {
  let query = supabase.from(table).select('*', { count: 'exact', head: true })
  if (since) {
    query = query.gte('checked_in_at', since.toISOString())
  }

  const { count, error } = await query
  if (error) throw error
  return count ?? 0
}

async function fetchTopBuildings(): Promise<BuildingViewCount[]> {
  const { data, error } = await supabase
    .from('building_view_counts')
    .select('*')
    // The view LEFT JOINs, so every building appears — including ones nobody
    // has opened. Without this filter a fresh campus renders ten empty bars
    // instead of an empty state.
    .gt('view_count', 0)
    .order('view_count', { ascending: false })
    .limit(10)

  if (error) throw error
  return data ?? []
}

async function fetchRecentCheckins(): Promise<VisitorCheckin[]> {
  const { data, error } = await supabase
    .from('visitor_checkins')
    .select('*')
    .order('checked_in_at', { ascending: false })
    .limit(8)

  if (error) throw error
  return data ?? []
}

export async function fetchDashboardData(): Promise<DashboardData> {
  // In parallel: the dashboard is the first thing an admin sees, and six
  // sequential round trips to Mumbai would be visible as a stagger.
  const [
    buildingCount,
    touristSpotCount,
    visitorsToday,
    checkinsThisWeek,
    topBuildings,
    recentCheckins,
  ] = await Promise.all([
    countRows('buildings'),
    countRows('tourist_spots'),
    countRows('visitor_checkins', startOfToday()),
    countRows('visitor_checkins', startOfWeek()),
    fetchTopBuildings(),
    fetchRecentCheckins(),
  ])

  return {
    buildingCount,
    touristSpotCount,
    visitorsToday,
    checkinsThisWeek,
    topBuildings,
    recentCheckins,
  }
}
