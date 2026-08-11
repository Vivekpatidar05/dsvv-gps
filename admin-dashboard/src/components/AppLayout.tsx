import { Suspense, useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { LogOut, Menu, X } from 'lucide-react'
import { useAuth } from '@/lib/auth-context'
import { Logo } from './Logo'
import { Skeleton, SkeletonGroup } from './Skeleton'
import { SidebarNav } from './Sidebar'

/**
 * Stands in while a lazily loaded page chunk downloads. Only the content area
 * is replaced — the sidebar and header stay put, so navigating never blanks
 * the whole screen.
 */
function PageLoading() {
  return (
    <SkeletonGroup label="Loading page">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="mt-3 h-4 w-72" />
      <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((index) => (
          <Skeleton key={index} className="h-28 rounded-card" />
        ))}
      </div>
    </SkeletonGroup>
  )
}

/**
 * Shell for every signed-in page.
 *
 * One sidebar component, rendered twice: pinned open from `lg` up, and inside
 * a slide-over drawer below that. Sharing SidebarNav means the navigation
 * cannot drift between the two.
 */
export function AppLayout() {
  const { user, signOut } = useAuth()
  const location = useLocation()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)

  // Close the drawer whenever the route changes, or it stays open on top of
  // the page the admin just navigated to.
  useEffect(() => setDrawerOpen(false), [location.pathname])

  // Escape closes the drawer, and the page behind it must not scroll while it
  // is open.
  useEffect(() => {
    if (!drawerOpen) return

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setDrawerOpen(false)
    }

    document.addEventListener('keydown', handleKeyDown)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [drawerOpen])

  async function handleSignOut() {
    setSigningOut(true)
    try {
      await signOut()
      // ProtectedRoute sees the cleared session and redirects to /login.
    } catch {
      // The local session is gone either way; let the admin try again.
      setSigningOut(false)
    }
  }

  return (
    <div className="min-h-dvh bg-paper">
      {/* Pinned sidebar — large screens only */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-white lg:flex">
        <div className="px-5 py-5">
          <Logo size="sm" />
        </div>
        <div className="flex-1 overflow-y-auto px-3 pb-4">
          <SidebarNav />
        </div>
      </aside>

      {/* Drawer — small screens only */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close navigation"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
            className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-white shadow-lift"
          >
            <div className="flex items-center justify-between px-5 py-5">
              <Logo size="sm" />
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="grid size-9 place-items-center rounded-lg text-muted transition hover:bg-paper hover:text-ink"
                aria-label="Close navigation"
              >
                <X className="size-5" aria-hidden />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 pb-4">
              <SidebarNav onNavigate={() => setDrawerOpen(false)} />
            </div>
          </div>
        </div>
      )}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 border-b border-line bg-white/85 backdrop-blur">
          <div className="flex items-center justify-between gap-4 px-5 py-3 sm:px-8">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="grid size-9 place-items-center rounded-lg text-muted transition hover:bg-paper hover:text-ink lg:hidden"
                aria-label="Open navigation"
              >
                <Menu className="size-5" aria-hidden />
              </button>
              <span className="lg:hidden">
                <Logo size="sm" />
              </span>
            </div>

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
                <span className="hidden sm:inline">
                  {signingOut ? 'Signing out…' : 'Sign out'}
                </span>
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8">
          <Suspense fallback={<PageLoading />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  )
}
