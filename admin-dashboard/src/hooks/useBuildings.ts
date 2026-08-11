import { useCallback, useEffect, useState } from 'react'
import { fetchBuildings } from '@/lib/buildings'
import type { Building } from '@/types/database'

interface UseBuildings {
  buildings: Building[]
  loading: boolean
  error: string | null
  reload: () => void
  /** Drops a row locally after a successful delete, avoiding a full refetch. */
  removeLocally: (id: string) => void
}

export function useBuildings(): UseBuildings {
  const [buildings, setBuildings] = useState<Building[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)

  const reload = useCallback(() => setReloadToken((token) => token + 1), [])

  const removeLocally = useCallback((id: string) => {
    setBuildings((current) => current.filter((building) => building.id !== id))
  }, [])

  useEffect(() => {
    let cancelled = false

    setLoading(true)
    setError(null)

    fetchBuildings()
      .then((rows) => {
        if (!cancelled) setBuildings(rows)
      })
      .catch((caught: unknown) => {
        if (cancelled) return
        setError(
          caught instanceof Error ? caught.message : 'Could not load buildings. Please try again.',
        )
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [reloadToken])

  return { buildings, loading, error, reload, removeLocally }
}
