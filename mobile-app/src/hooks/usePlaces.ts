import { useCachedQuery } from './useCachedQuery'
import { fetchPlaces, type Place } from '@/lib/places'

interface UsePlaces {
  places: Place[]
  loading: boolean
  error: string | null
  /** Showing saved data because the network is unreachable. */
  stale: boolean
  cachedAt: number | null
  reload: () => void
}

/**
 * The campus map's data, cached on the device. A visitor who opened the app
 * once at the gate keeps the whole map when signal drops later.
 */
export function usePlaces(): UsePlaces {
  const query = useCachedQuery<Place[]>('places', fetchPlaces)

  return {
    places: query.data ?? [],
    loading: query.loading,
    error: query.error,
    stale: query.stale,
    cachedAt: query.cachedAt,
    reload: query.reload,
  }
}
