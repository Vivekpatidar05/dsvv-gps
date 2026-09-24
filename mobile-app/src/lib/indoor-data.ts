import { supabase } from './supabase'
import type {
  BuildingIndoor,
  CorridorData,
  FloorPlanData,
  IndoorKind,
  IndoorPlaceData,
} from './indoor'

/**
 * Every building's indoor map — floor plans, corridors, rooms — in one
 * request each, cached like the rest of the campus so a room can be found
 * with no signal. The whole campus's indoor data is a few kilobytes.
 *
 * The tables arrive with migration 0007; until it has been run they do not
 * exist, which reads as "no building has an indoor map yet".
 */

const KINDS = new Set<string>([
  'room',
  'office',
  'lab',
  'classroom',
  'hall',
  'library',
  'toilet',
  'water',
  'entrance',
  'stairs',
  'lift',
  'ramp',
])

function isMissingTable(error: { code?: string; message: string }): boolean {
  return (
    error.code === 'PGRST205' ||
    error.code === '42P01' ||
    /could not find the table|does not exist/i.test(error.message)
  )
}

function lngLatPairs(value: unknown, minimum: number): [number, number][] | null {
  if (!Array.isArray(value) || value.length < minimum) return null
  const pairs: [number, number][] = []
  for (const point of value) {
    if (!Array.isArray(point) || point.length < 2) return null
    const [lng, lat] = point
    if (typeof lng !== 'number' || typeof lat !== 'number') return null
    if (!Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      return null
    }
    pairs.push([lng, lat])
  }
  return pairs
}

export async function fetchIndoor(): Promise<BuildingIndoor[]> {
  const [plans, corridors, places] = await Promise.all([
    supabase.from('floor_plans').select('id, building_id, floor, image_url, corners'),
    supabase.from('indoor_paths').select('id, building_id, floor, points, is_accessible'),
    supabase
      .from('indoor_places')
      .select('id, building_id, kind, name, name_hi, floor, top_floor, latitude, longitude, is_accessible'),
  ])
  for (const result of [plans, corridors, places]) {
    if (result.error) {
      if (isMissingTable(result.error)) return []
      throw new Error(result.error.message)
    }
  }

  const byBuilding = new Map<string, BuildingIndoor>()
  const entry = (buildingId: string) => {
    let found = byBuilding.get(buildingId)
    if (!found) {
      found = { buildingId, plans: [], corridors: [], places: [] }
      byBuilding.set(buildingId, found)
    }
    return found
  }

  for (const row of plans.data ?? []) {
    // A plan not yet lined up on the map is the dashboard's business, not the visitor's.
    const corners = lngLatPairs(row.corners, 4)
    if (!corners || corners.length !== 4) continue
    const plan: FloorPlanData = {
      id: row.id,
      buildingId: row.building_id,
      floor: row.floor,
      imageUrl: row.image_url,
      corners,
    }
    entry(row.building_id).plans.push(plan)
  }
  for (const row of corridors.data ?? []) {
    const points = lngLatPairs(row.points, 2)
    if (!points) continue
    const corridor: CorridorData = {
      id: row.id,
      buildingId: row.building_id,
      floor: row.floor,
      points,
      isAccessible: row.is_accessible,
    }
    entry(row.building_id).corridors.push(corridor)
  }
  for (const row of places.data ?? []) {
    if (!KINDS.has(row.kind)) continue
    const place: IndoorPlaceData = {
      id: row.id,
      buildingId: row.building_id,
      kind: row.kind as IndoorKind,
      name: row.name,
      nameHi: row.name_hi,
      floor: row.floor,
      topFloor: row.top_floor,
      latitude: row.latitude,
      longitude: row.longitude,
      isAccessible: row.is_accessible,
    }
    entry(row.building_id).places.push(place)
  }

  return [...byBuilding.values()]
}
