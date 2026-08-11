import { useCallback, useEffect, useState } from 'react'
import { fetchPhotoSpots } from '@/lib/photo-spots'
import type { PhotoSpot } from '@/types/database'

interface UsePhotoSpots {
  spots: PhotoSpot[]
  loading: boolean
  error: string | null
  reload: () => void
  removeLocally: (id: string) => void
}

export function usePhotoSpots(): UsePhotoSpots {
  const [spots, setSpots] = useState<PhotoSpot[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)

  const reload = useCallback(() => setReloadToken((token) => token + 1), [])

  const removeLocally = useCallback((id: string) => {
    setSpots((current) => current.filter((spot) => spot.id !== id))
  }, [])

  useEffect(() => {
    let cancelled = false

    setLoading(true)
    setError(null)

    fetchPhotoSpots()
      .then((rows) => {
        if (!cancelled) setSpots(rows)
      })
      .catch((caught: unknown) => {
        if (cancelled) return
        setError(
          caught instanceof Error
            ? caught.message
            : 'Could not load photo spots. Please try again.',
        )
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [reloadToken])

  return { spots, loading, error, reload, removeLocally }
}
