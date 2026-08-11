import { useCallback, useEffect, useState } from 'react'
import { fetchBuildings } from '@/lib/buildings'
import { fetchTouristSpots } from '@/lib/tourist-spots'
import { buildDeepLink, type QrTarget } from '@/lib/qr'

interface UseQrTargets {
  targets: QrTarget[]
  loading: boolean
  error: string | null
  reload: () => void
}

/**
 * Buildings and tourist spots merged into one list, since both get printed on
 * the same sheets and an admin thinks of them as "everything that needs a
 * sign" rather than as two tables.
 */
export function useQrTargets(): UseQrTargets {
  const [targets, setTargets] = useState<QrTarget[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)

  const reload = useCallback(() => setReloadToken((token) => token + 1), [])

  useEffect(() => {
    let cancelled = false

    setLoading(true)
    setError(null)

    Promise.all([fetchBuildings(), fetchTouristSpots()])
      .then(([buildings, spots]) => {
        if (cancelled) return

        const merged: QrTarget[] = [
          ...buildings.map((building) => ({
            id: building.id,
            kind: 'building' as const,
            name: building.name,
            slug: building.slug,
            category: building.category,
            isActive: building.is_active,
            deepLink: buildDeepLink('building', building.slug),
          })),
          ...spots.map((spot) => ({
            id: spot.id,
            kind: 'spot' as const,
            name: spot.name,
            slug: spot.slug,
            category: spot.category,
            isActive: spot.is_active,
            deepLink: buildDeepLink('spot', spot.slug),
          })),
        ]

        merged.sort((a, b) => a.name.localeCompare(b.name))
        setTargets(merged)
      })
      .catch((caught: unknown) => {
        if (cancelled) return
        setError(
          caught instanceof Error ? caught.message : 'Could not load QR codes. Please try again.',
        )
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [reloadToken])

  return { targets, loading, error, reload }
}
