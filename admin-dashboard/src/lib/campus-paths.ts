import { supabase } from './supabase'
import { isMissingSchema } from './migration'
import type { CampusPath, CampusPathInsert, PathPoints, PathRecording } from '@/types/database'

/**
 * In the order they were drawn — the order the mobile app reads them in,
 * which matters because junctions form by merging nearby vertices in that
 * order (see network-rules.ts). The network checks on the paths page use
 * this same list.
 */
export async function fetchCampusPaths(): Promise<CampusPath[]> {
  const { data, error } = await supabase
    .from('campus_paths')
    .select('*')
    .order('created_at', { ascending: true })
    .order('id', { ascending: true })

  if (error) throw new Error(error.message)
  return data ?? []
}

export async function createCampusPath(input: CampusPathInsert): Promise<CampusPath> {
  const { data, error } = await supabase.from('campus_paths').insert(input).select().single()
  if (error) throw new Error(error.message)
  return data
}

export async function updateCampusPath(
  id: string,
  input: Partial<CampusPath>,
): Promise<CampusPath> {
  const { data, error } = await supabase
    .from('campus_paths')
    .update(input)
    .eq('id', id)
    .select()
    .single()

  if (error) throw new Error(error.message)
  return data
}

export async function deleteCampusPath(id: string): Promise<void> {
  const { error } = await supabase.from('campus_paths').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

/** GPS traces walked in the field, newest first, awaiting review. */
export async function fetchPathRecordings(): Promise<PathRecording[]> {
  const { data, error } = await supabase
    .from('path_recordings')
    .select('*')
    .order('recorded_at', { ascending: false })

  if (error) throw new Error(error.message)
  return data ?? []
}

export async function deletePathRecording(id: string): Promise<void> {
  const { error } = await supabase.from('path_recordings').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

// -----------------------------------------------------------------------------
// Walked paths (migration 0007): shared walks, which paths get walked, and
// suggestions an admin turned down. Each returns null when the migration has
// not been run, so the page can say so instead of failing.
// -----------------------------------------------------------------------------

/** PostgREST returns at most this many rows per request on Supabase by default. */
const PAGE_ROWS = 1000

export interface SharedWalk {
  id: string
  points: PathPoints
  recorded_at: string
}

/** Every shared walk since `since` (they are kept for 30 days), page by page. */
export async function fetchSharedWalks(since: Date): Promise<SharedWalk[] | null> {
  const walks: SharedWalk[] = []
  for (let from = 0; ; from += PAGE_ROWS) {
    const { data, error } = await supabase
      .from('walk_traces')
      .select('id, points, recorded_at')
      .gte('recorded_at', since.toISOString())
      .order('recorded_at', { ascending: false })
      .order('id', { ascending: true })
      .range(from, from + PAGE_ROWS - 1)
    if (error) {
      if (isMissingSchema(error)) return null
      throw new Error(error.message)
    }
    walks.push(...(data ?? []))
    if (!data || data.length < PAGE_ROWS) break
  }
  return walks
}

export async function fetchDismissedSuggestions(): Promise<PathPoints[] | null> {
  const { data, error } = await supabase.from('path_suggestion_dismissals').select('points')
  if (error) {
    if (isMissingSchema(error)) return null
    throw new Error(error.message)
  }
  return (data ?? []).map((row) => row.points)
}

export async function dismissSuggestion(points: PathPoints): Promise<void> {
  const { error } = await supabase.from('path_suggestion_dismissals').insert({ points })
  if (error) throw new Error(error.message)
}

export interface PathWalkStat {
  pathId: string
  /** Guided walks that used the path since the date asked about. */
  walks: number
  lastWalked: string | null
  /** Guided walks on any path since that date. */
  allWalks: number
}

export async function fetchPathWalkStats(since: Date): Promise<PathWalkStat[] | null> {
  const { data, error } = await supabase.rpc('path_walk_stats', { since: since.toISOString() })
  if (error) {
    if (isMissingSchema(error)) return null
    throw new Error(error.message)
  }
  return (data ?? []).map((row) => ({
    pathId: row.path_id,
    walks: Number(row.walks),
    lastWalked: row.last_walked,
    allWalks: Number(row.all_walks),
  }))
}

const EARTH_RADIUS_M = 6_371_000

/** Length of a polyline in metres, for the readout beside each path. */
export function pathLengthMetres(points: PathPoints): number {
  let total = 0
  for (let index = 0; index < points.length - 1; index += 1) {
    const [lng1, lat1] = points[index]
    const [lng2, lat2] = points[index + 1]

    const φ1 = (lat1 * Math.PI) / 180
    const φ2 = (lat2 * Math.PI) / 180
    const Δφ = φ2 - φ1
    const Δλ = ((lng2 - lng1) * Math.PI) / 180

    const a =
      Math.sin(Δφ / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2
    total += 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(a))
  }
  return total
}

export function formatMetres(metres: number): string {
  return metres < 1000 ? `${Math.round(metres)} m` : `${(metres / 1000).toFixed(2)} km`
}
