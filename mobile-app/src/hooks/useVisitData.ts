import { useMemo } from 'react'
import { useCachedQuery } from './useCachedQuery'
import {
  fetchBuildingFacts,
  fetchHelpPoints,
  type BuildingFacts,
  type HelpPoint,
} from '@/lib/visit-data'

/**
 * Opening hours and facilities by building id, cached on the device like the
 * map, so a plan can still be made and the nearest tap still found offline.
 */
export function useBuildingFacts(): { byId: Map<string, BuildingFacts>; loading: boolean } {
  const query = useCachedQuery<BuildingFacts[]>('building-facts', fetchBuildingFacts)
  const byId = useMemo(
    () => new Map((query.data ?? []).map((facts) => [facts.id, facts])),
    [query.data],
  )
  return { byId, loading: query.loading }
}

/** Gates, desks, contacts and outdoor essentials, cached the same way. */
export function useHelpPoints(): { points: HelpPoint[]; loading: boolean } {
  const query = useCachedQuery<HelpPoint[]>('help-points', fetchHelpPoints)
  return { points: query.data ?? [], loading: query.loading }
}
