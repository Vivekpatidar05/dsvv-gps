import { lazy, Suspense } from 'react'
import { isConfigured, missingCoreEnv } from '@/lib/env'
import { ConfigNeeded } from '@/components/ConfigNeeded'
import { Splash } from '@/components/Splash'

/**
 * Decides whether the dashboard can start at all.
 *
 * App is loaded lazily so that src/lib/supabase.ts — which builds a client and
 * fails outright on empty keys — is never evaluated before we know the keys
 * exist. Without this, a missing .env means a blank page and a console error
 * instead of the setup instructions.
 */
const App = lazy(() => import('./App'))

export function Root() {
  if (!isConfigured) {
    return <ConfigNeeded missing={missingCoreEnv} />
  }

  return (
    <Suspense fallback={<Splash label="Starting the dashboard" />}>
      <App />
    </Suspense>
  )
}
