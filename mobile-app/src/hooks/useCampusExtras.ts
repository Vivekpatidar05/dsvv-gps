import { useMemo } from 'react'
import { useCachedQuery } from './useCachedQuery'
import { env } from '@/lib/env'
import { fetchBuildingOutlines, fetchPhotoFacings, type BuildingOutline } from '@/lib/campus-shapes'
import { fetchIndoor } from '@/lib/indoor-data'
import type { BuildingIndoor } from '@/lib/indoor'
import { fetchWeather, isFresh, type Weather } from '@/lib/weather'

/**
 * The data added with migration 0007, each cached on the phone like the rest
 * of the campus. Every one reads as empty until staff have entered some — no
 * outline, plan or direction is ever invented to fill the gap.
 */

export function useBuildingOutlines(): BuildingOutline[] {
  const query = useCachedQuery<BuildingOutline[]>('building-outlines', fetchBuildingOutlines)
  return query.data ?? []
}

/** Photo spot id -> the direction its camera faces. */
export function usePhotoFacings(): Map<string, number> {
  const query = useCachedQuery('photo-facings', fetchPhotoFacings)
  return useMemo(
    () => new Map((query.data ?? []).map((entry) => [entry.id, entry.facing])),
    [query.data],
  )
}

/** Building id -> its indoor map. */
export function useIndoor(): { byBuilding: Map<string, BuildingIndoor>; loading: boolean } {
  const query = useCachedQuery<BuildingIndoor[]>('indoor', fetchIndoor)
  const byBuilding = useMemo(
    () => new Map((query.data ?? []).map((indoor) => [indoor.buildingId, indoor])),
    [query.data],
  )
  return { byBuilding, loading: query.loading }
}

/**
 * The weather over the campus, when there is a recent enough reading to act
 * on. A cached reading from yesterday says nothing about rain now.
 */
export function useWeather(): Weather | null {
  const hasCampus = env.campus.lat !== 0 && env.campus.lng !== 0
  const query = useCachedQuery<Weather>(hasCampus ? 'weather' : null, () =>
    fetchWeather(env.campus.lat, env.campus.lng),
  )
  const weather = query.data ?? null
  return isFresh(weather) ? weather : null
}
