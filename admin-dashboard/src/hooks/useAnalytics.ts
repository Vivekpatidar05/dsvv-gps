import { useEffect, useState } from 'react'
import { fetchAnalytics, type AnalyticsData, type AnalyticsRange } from '@/lib/analytics'

interface UseAnalytics {
  data: AnalyticsData | null
  loading: boolean
  error: string | null
}

export function useAnalytics(range: AnalyticsRange): UseAnalytics {
  const [data, setData] = useState<AnalyticsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    setLoading(true)
    setError(null)

    fetchAnalytics(range)
      .then((result) => {
        if (!cancelled) setData(result)
      })
      .catch((caught: unknown) => {
        if (cancelled) return
        setError(
          caught instanceof Error ? caught.message : 'Could not load analytics. Please try again.',
        )
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [range])

  return { data, loading, error }
}
