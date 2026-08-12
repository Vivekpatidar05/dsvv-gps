import { useCachedQuery } from './useCachedQuery'
import { fetchTouristSpotList } from '@/lib/tourist'
import type { TouristSpot } from '@/types/database'

interface UseTouristSpots {
  spots: TouristSpot[]
  loading: boolean
  error: string | null
  stale: boolean
  reload: () => void
}

export function useTouristSpots(): UseTouristSpots {
  const query = useCachedQuery<TouristSpot[]>('tourist-spots', fetchTouristSpotList)

  return {
    spots: query.data ?? [],
    loading: query.loading,
    error: query.error,
    stale: query.stale,
    reload: query.reload,
  }
}
