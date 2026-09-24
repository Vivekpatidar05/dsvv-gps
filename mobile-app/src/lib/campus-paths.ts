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
interface PathRow {
  id: string
  points: unknown
  is_accessible: boolean
  is_lit: boolean
  surface: string | null
  is_covered?: boolean | null
  is_tree_lined?: boolean | null
}

const BASE_COLUMNS = 'id, points, is_accessible, is_lit, surface'
/** Added by migration 0007. */
const SHADE_COLUMNS = 'is_covered, is_tree_lined'

export async function fetchCampusPaths(): Promise<CampusPathSegment[]> {
  // The shade flags arrive with migration 0007, which is run by hand. Postgres
  // refuses a whole query over one missing column, so ask for them and fall
  // back to the older columns — a phone ahead of the database must still
  // route, just without knowing which paths are shaded.
  //
  // Always in the order they were drawn. Which junction a vertex merges into
  // can depend on the order lines are read (see buildCampusGraph), and
  // without an ORDER BY Postgres returns rows in whatever order they sit on
  // disk — which changes when any path is edited. The dashboard checks the
  // network in this same order.
  const rich = await supabase
    .from('campus_paths')
    .select(`${BASE_COLUMNS}, ${SHADE_COLUMNS}`)
    .order('created_at', { ascending: true })
    .order('id', { ascending: true })
  let rows: PathRow[]
  if (!rich.error) {
    rows = rich.data as unknown as PathRow[]
  } else {
    const plain = await supabase
      .from('campus_paths')
      .select(BASE_COLUMNS)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
    if (plain.error) throw new Error(plain.error.message)
    rows = plain.data as unknown as PathRow[]
  }

  return (rows ?? [])
    .filter((row) => Array.isArray(row.points) && row.points.length > 1)
    .map((row) => ({
      id: row.id,
      points: row.points as PathPoints,
      isAccessible: row.is_accessible,
      isLit: row.is_lit,
      surface: row.surface ?? null,
      isCovered: row.is_covered === true,
      isTreeLined: row.is_tree_lined === true,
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
