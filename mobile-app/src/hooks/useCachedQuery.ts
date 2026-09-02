import { useCallback, useEffect, useRef, useState } from 'react'
import { readCache, writeCache } from '@/lib/cache'
import { reportNetOutcome } from '@/lib/net-status'
import { useI18n } from '@/lib/i18n'

export interface CachedQuery<T> {
  data: T | null
  /** True only before anything — cached or fresh — is available to show. */
  loading: boolean
  /** A background refresh is running while cached data is already on screen. */
  refreshing: boolean
  /** Set only when there is nothing at all to display. */
  error: string | null
  /** Showing cached data because the refresh failed — i.e. probably offline. */
  stale: boolean
  cachedAt: number | null
  reload: () => void
}

/**
 * Stale-while-revalidate against AsyncStorage.
 *
 * Cached data is shown immediately and a refresh runs behind it. This is what
 * makes the app usable on a 93-acre campus where signal comes and goes: a
 * visitor who loaded the map by the gate still has it at the far end, and the
 * app opens instantly instead of showing a spinner over a dead connection.
 *
 * A failed refresh is not an error if something is already on screen — it is
 * just staleness, reported through `stale` so the UI can say so quietly.
 */
export function useCachedQuery<T>(
  key: string | null,
  fetcher: () => Promise<T>,
): CachedQuery<T> {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [stale, setStale] = useState(false)
  const [cachedAt, setCachedAt] = useState<number | null>(null)
  const [reloadToken, setReloadToken] = useState(0)
  const { t: tr } = useI18n()

  // Held in a ref so the fetch effect does not restart when the language
  // changes — the message is only read at the moment a failure happens.
  const trRef = useRef(tr)
  trRef.current = tr

  // Held in a ref so callers can pass an inline arrow function without
  // restarting the effect on every render.
  const fetcherRef = useRef(fetcher)
  fetcherRef.current = fetcher

  const reload = useCallback(() => setReloadToken((token) => token + 1), [])

  useEffect(() => {
    if (!key) return
    let cancelled = false

    setError(null)

    async function run() {
      const cached = await readCache<T>(key!)

      if (!cancelled && cached) {
        setData(cached.data)
        setCachedAt(cached.cachedAt)
        setLoading(false)
        setRefreshing(true)
      }

      try {
        const fresh = await fetcherRef.current()
        reportNetOutcome(true)
        if (cancelled) return

        setData(fresh)
        setStale(false)
        setCachedAt(Date.now())
        void writeCache(key!, fresh)
      } catch (caught) {
        reportNetOutcome(false)
        if (cancelled) return

        if (cached) {
          // Something is on screen; this is staleness, not failure.
          setStale(true)
        } else {
          setError(
            caught instanceof Error ? caught.message : trRef.current('nothingSavedOffline'),
          )
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    }

    void run()
    return () => {
      cancelled = true
    }
  }, [key, reloadToken])

  return { data, loading, refreshing, error, stale, cachedAt, reload }
}
