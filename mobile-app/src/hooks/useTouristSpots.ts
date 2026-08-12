import { useCallback, useEffect, useState } from 'react'
import { fetchTouristSpotList } from '@/lib/tourist'
import type { TouristSpot } from '@/types/database'

interface UseTouristSpots {
  spots: TouristSpot[]
  loading: boolean
  error: string | null
  reload: () => void
}

export function useTouristSpots(): UseTouristSpots {
  const [spots, setSpots] = useState<TouristSpot[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)

  const reload = useCallback(() => setReloadToken((token) => token + 1), [])

  useEffect(() => {
    let cancelled = false

    setLoading(true)
    setError(null)

    fetchTouristSpotList()
      .then((rows) => {
        if (!cancelled) setSpots(rows)
      })
      .catch((caught: unknown) => {
        if (cancelled) return
        setError(
          caught instanceof Error
            ? caught.message
            : 'Could not load tourist spots. Check your connection.',
        )
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [reloadToken])

  return { spots, loading, error, reload }
}
