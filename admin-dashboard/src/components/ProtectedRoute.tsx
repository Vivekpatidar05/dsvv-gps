import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '@/lib/auth-context'
import { Splash } from './Splash'

/**
 * Wraps every route that is not /login.
 *
 * The `initialising` check is the important part: without it, an admin who
 * refreshes a page is redirected to /login for one frame before the stored
 * session finishes loading, which looks like a random logout.
 *
 * Where the admin was heading is remembered in location state so that after
 * signing in they land there rather than always on the dashboard.
 */
export function ProtectedRoute() {
  const { session, initialising } = useAuth()
  const location = useLocation()

  if (initialising) {
    return <Splash label="Checking your session" />
  }

  if (!session) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  return <Outlet />
}
