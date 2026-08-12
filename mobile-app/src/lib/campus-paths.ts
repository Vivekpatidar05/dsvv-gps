import { supabase } from './supabase'
import type { CampusPathSegment } from './campus-graph'
import type { PathPoints } from '@/types/database'

/**
 * The campus's own footpaths.
 *
 * Row level security already limits anon to active rows, so a half-drawn path
 * cannot reach a visitor. Cached like everything else, which is what lets
 * campus routing work with no signal — the whole network is a few kilobytes.
 */
export async function fetchCampusPaths(): Promise<CampusPathSegment[]> {
  const { data, error } = await supabase
    .from('campus_paths')
    .select('points, is_accessible, is_lit')

  if (error) throw new Error(error.message)

  return (data ?? [])
    .filter((row) => Array.isArray(row.points) && row.points.length > 1)
    .map((row) => ({
      points: row.points as PathPoints,
      isAccessible: row.is_accessible,
      isLit: row.is_lit,
    }))
}

/** Submits a walked GPS trace for an admin to review and publish. */
export async function submitRecording(
  points: PathPoints,
  label: string,
  distanceMetres: number,
): Promise<void> {
  const { error } = await supabase.from('path_recordings').insert({
    points,
    label: label.trim() || null,
    distance_metres: distanceMetres,
  })

  if (error) throw new Error(error.message)
}
