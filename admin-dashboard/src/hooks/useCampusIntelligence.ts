import { useEffect, useState } from 'react'
import { hasCampusIntelligence } from '@/lib/migration'

export type MigrationState = 'checking' | 'ready' | 'missing' | 'error'

/** Whether migration 0007 has been run — see lib/migration.ts. */
export function useCampusIntelligence(): MigrationState {
  const [state, setState] = useState<MigrationState>('checking')

  useEffect(() => {
    let cancelled = false
    hasCampusIntelligence()
      .then((ready) => {
        if (!cancelled) setState(ready ? 'ready' : 'missing')
      })
      .catch(() => {
        if (!cancelled) setState('error')
      })
    return () => {
      cancelled = true
    }
  }, [])

  return state
}
