import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import { useAuth } from '@/lib/auth-context'
import { Logo } from './Logo'

/**
 * Shell for every signed-in page. Only the top bar for now — the sidebar
 * navigation arrives with the dashboard, once there are pages to navigate to.
 */
export function AppLayout() {
  const { user, signOut } = useAuth()
  const [signingOut, setSigningOut] = useState(false)

  async function handleSignOut() {
    setSigningOut(true)
    try {
      await signOut()
      // ProtectedRoute sees the cleared session and redirects to /login.
    } catch {
      // Signing out locally is what matters; if the network call failed the
      // session is already gone from this browser.
      setSigningOut(false)
    }
  }

  return (
    <div className="min-h-dvh bg-paper">
      <header className="sticky top-0 z-10 border-b border-line bg-white/85 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-5 py-3 sm:px-8">
          <Logo size="sm" />

          <div className="flex items-center gap-3">
            {user?.email && (
              <span className="hidden text-sm text-muted sm:inline" title={user.email}>
                {user.email}
              </span>
            )}
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm font-medium transition hover:border-clay/30 hover:bg-clay/8 hover:text-clay disabled:opacity-55"
            >
              <LogOut className="size-4" aria-hidden />
              <span className="hidden sm:inline">{signingOut ? 'Signing out…' : 'Sign out'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8">
        <Outlet />
      </main>
    </div>
  )
}
