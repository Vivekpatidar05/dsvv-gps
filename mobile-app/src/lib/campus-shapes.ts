import { supabase } from './supabase'
import { buildingHeight, parseOutline } from './shade'

/**
 * Building outlines and heights, and which way each photo spot faces —
 * the data behind the 3D campus, the shade route and the best light.
 *
 * Both arrive with migration 0007 and are entered by staff on the dashboard;
 * nothing here is guessed. Until the migration is run the columns do not
 * exist, which is not an error: there are simply no outlines yet.
 */

export interface BuildingOutline {
  id: string
  ring: [number, number][]
  height: number
  /** True when the height is estimated from the floor count. */
  estimated: boolean
}

function isMissingColumn(error: { code?: string; message: string }): boolean {
  return (
    error.code === '42703' ||
    error.code === 'PGRST204' ||
    /column .* does not exist|could not find the .* column/i.test(error.message)
  )
}

export async function fetchBuildingOutlines(): Promise<BuildingOutline[]> {
  const { data, error } = await supabase
    .from('buildings')
    .select('id, outline, height_metres, floor_count')
  if (error) {
    if (isMissingColumn(error)) return []
    throw new Error(error.message)
  }
  const outlines: BuildingOutline[] = []
  for (const row of data ?? []) {
    const ring = parseOutline(row.outline)
    if (!ring) continue
    const measured = typeof row.height_metres === 'number' && row.height_metres >= 1
    outlines.push({
      id: row.id,
      ring,
      height: buildingHeight(row.height_metres, row.floor_count),
      estimated: !measured,
    })
  }
  return outlines
}

export interface PhotoFacing {
  id: string
  facing: number
}

export async function fetchPhotoFacings(): Promise<PhotoFacing[]> {
  const { data, error } = await supabase.from('photo_spots').select('id, facing_degrees')
  if (error) {
    if (isMissingColumn(error)) return []
    throw new Error(error.message)
  }
  return (data ?? []).flatMap((row) =>
    typeof row.facing_degrees === 'number' && Number.isFinite(row.facing_degrees)
      ? [{ id: row.id, facing: row.facing_degrees }]
      : [],
  )
}
