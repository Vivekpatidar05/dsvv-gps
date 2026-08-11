import { useCallback, useEffect, useState } from 'react'
import { fetchDashboardData, type DashboardData } from '@/lib/dashboard'

interface UseDashboardData {
  data: DashboardData | null
  loading: boolean
  error: string | null
  reload: () => void
}

/**
 * Loads the dashboard once on mount, and again when `reload()` is called.
 *
 * The `cancelled` flag stops a response that arrives after the component has
 * unmounted from setting state on a dead component — which happens routinely
 * in development, because StrictMode mounts every component twice.
 */
export function useDashboardData(): UseDashboardData {
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)

  const reload = useCallback(() => setReloadToken((token) => token + 1), [])

  useEffect(() => {
    let cancelled = false

    setLoading(true)
    setError(null)

    fetchDashboardData()
      .then((result) => {
        if (cancelled) return
        setData(result)
      })
      .catch((caught: unknown) => {
        if (cancelled) return
        setError(
          caught instanceof Error
            ? caught.message
            : 'Could not load the dashboard. Please try again.',
        )
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [reloadToken])

  return { data, loading, error, reload }
}
