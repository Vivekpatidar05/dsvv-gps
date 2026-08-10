import { useId, useState } from 'react'
import type { FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { AlertCircle, Eye, EyeOff, Loader2, Lock, LogIn, Mail } from 'lucide-react'
import { useAuth } from '@/lib/auth-context'
import { Logo } from '@/components/Logo'

/** Shape react-router puts in location.state when ProtectedRoute redirects. */
interface RedirectState {
  from?: { pathname?: string }
}

const FIELD_CLASSES =
  'w-full rounded-xl border border-line bg-white py-3 pr-4 pl-11 text-sm ' +
  'placeholder:text-muted/70 outline-none transition ' +
  'focus:border-indigo focus:ring-4 focus:ring-indigo/10 ' +
  'disabled:cursor-not-allowed disabled:bg-paper'

export default function LoginPage() {
  const { session, signIn } = useAuth()
  const location = useLocation()

  const emailId = useId()
  const passwordId = useId()
  const errorId = useId()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  // Send the admin back to wherever they were headed before being redirected.
  const destination = (location.state as RedirectState | null)?.from?.pathname ?? '/'

  // Covers both a successful sign-in and someone opening /login in a tab where
  // they are already signed in.
  if (session) {
    return <Navigate to={destination} replace />
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setSubmitting(true)

    try {
      await signIn(email, password)
      // Success unmounts this page via the <Navigate> above, so `submitting`
      // is deliberately left true — it keeps the button disabled during the
      // hand-off instead of flickering back to its normal state.
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Something went wrong. Please try again.')
      setSubmitting(false)
    }
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-paper px-5 py-10">
      <main className="w-full max-w-md">
        <div className="overflow-hidden rounded-panel bg-white shadow-soft">
          <header className="bg-linear-to-r from-indigo to-indigo-2 px-6 py-7 sm:px-8">
            <Logo subtitle="Admin Dashboard" onDark />
          </header>

          <div className="px-6 py-7 sm:px-8">
            <h1 className="text-xl">Sign in</h1>
            <p className="mt-1 text-sm text-muted">
              Manage campus buildings, tourist spots and QR codes.
            </p>

            <form onSubmit={handleSubmit} className="mt-7 space-y-5" noValidate>
              {error && (
                <div
                  id={errorId}
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-clay/20 bg-clay/8 px-4 py-3 text-sm text-clay"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label htmlFor={emailId} className="mb-1.5 block text-sm font-medium">
                  Email
                </label>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted"
                    aria-hidden
                  />
                  <input
                    id={emailId}
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className={FIELD_CLASSES}
                    placeholder="you@dsvv.ac.in"
                    autoComplete="email"
                    autoFocus
                    required
                    disabled={submitting}
                    aria-invalid={error !== null}
                    aria-describedby={error ? errorId : undefined}
                  />
                </div>
              </div>

              <div>
                <label htmlFor={passwordId} className="mb-1.5 block text-sm font-medium">
                  Password
                </label>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted"
                    aria-hidden
                  />
                  <input
                    id={passwordId}
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className={`${FIELD_CLASSES} pr-12`}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    required
                    disabled={submitting}
                    aria-invalid={error !== null}
                    aria-describedby={error ? errorId : undefined}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((visible) => !visible)}
                    className="absolute top-1/2 right-2 grid size-9 -translate-y-1/2 place-items-center rounded-lg text-muted transition hover:bg-paper hover:text-ink"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    tabIndex={-1}
                  >
                    {showPassword ? (
                      <EyeOff className="size-4" aria-hidden />
                    ) : (
                      <Eye className="size-4" aria-hidden />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || !email || !password}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo px-4 py-3 text-sm font-medium text-white shadow-soft transition hover:bg-indigo-2 disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:bg-indigo"
              >
                {submitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                    Signing in…
                  </>
                ) : (
                  <>
                    <LogIn className="size-4" aria-hidden />
                    Sign in
                  </>
                )}
              </button>
            </form>
          </div>

          <footer className="border-t border-line bg-paper/60 px-6 py-4 sm:px-8">
            <p className="text-xs text-muted">
              Admin accounts are created in Supabase by the project owner. There is no public
              sign-up — if you need access, ask for an account to be added.
            </p>
          </footer>
        </div>

        <p className="mt-6 text-center text-xs text-muted">
          Dev Sanskriti Vishwavidyalaya, Haridwar
        </p>
      </main>
    </div>
  )
}
