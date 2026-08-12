import { useCallback, useEffect, useState } from 'react'
import { fetchPlaces, type Place } from '@/lib/places'

interface UsePlaces {
  places: Place[]
  loading: boolean
  error: string | null
  reload: () => void
}

export function usePlaces(): UsePlaces {
  const [places, setPlaces] = useState<Place[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)

  const reload = useCallback(() => setReloadToken((token) => token + 1), [])

  useEffect(() => {
    let cancelled = false

    setLoading(true)
    setError(null)

    fetchPlaces()
      .then((rows) => {
        if (!cancelled) setPlaces(rows)
      })
      .catch((caught: unknown) => {
        if (cancelled) return
        setError(
          caught instanceof Error
            ? caught.message
            : 'Could not load the campus map. Check your connection.',
        )
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [reloadToken])

  return { places, loading, error, reload }
}
