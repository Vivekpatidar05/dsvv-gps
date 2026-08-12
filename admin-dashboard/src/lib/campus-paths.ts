import { supabase } from './supabase'
import type { CampusPath, CampusPathInsert, PathPoints, PathRecording } from '@/types/database'

export async function fetchCampusPaths(): Promise<CampusPath[]> {
  const { data, error } = await supabase
    .from('campus_paths')
    .select('*')
    .order('created_at', { ascending: true })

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
