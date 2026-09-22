import { useCallback, useEffect, useState } from 'react'
import { fetchHelpPoints, HelpPointsTableMissing } from '@/lib/help-points'
import type { HelpPoint } from '@/types/database'

interface UseHelpPoints {
  points: HelpPoint[]
  loading: boolean
  error: string | null
  /** The table is not there yet: migration 0006 needs to be run. */
  missingTable: boolean
  reload: () => void
  removeLocally: (id: string) => void
}

export function useHelpPoints(): UseHelpPoints {
  const [points, setPoints] = useState<HelpPoint[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [missingTable, setMissingTable] = useState(false)
  const [reloadToken, setReloadToken] = useState(0)

  const reload = useCallback(() => setReloadToken((token) => token + 1), [])

  const removeLocally = useCallback((id: string) => {
    setPoints((current) => current.filter((point) => point.id !== id))
  }, [])

  useEffect(() => {
    let cancelled = false

    setLoading(true)
    setError(null)
    setMissingTable(false)

    fetchHelpPoints()
      .then((rows) => {
        if (!cancelled) setPoints(rows)
      })
      .catch((caught: unknown) => {
        if (cancelled) return
        if (caught instanceof HelpPointsTableMissing) {
          setMissingTable(true)
          return
        }
        setError(
          caught instanceof Error ? caught.message : 'Could not load help points. Please try again.',
        )
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [reloadToken])

  return { points, loading, error, missingTable, reload, removeLocally }
}
