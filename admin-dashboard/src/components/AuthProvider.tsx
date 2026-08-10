import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { AuthContext, type AuthContextValue } from '@/lib/auth-context'

/**
 * Turns Supabase's raw error strings into something a university staff member
 * can act on. Supabase says "Invalid login credentials" for both a wrong
 * password and an email that does not exist — deliberately, so an attacker
 * cannot discover which admin emails are real. We keep that ambiguity.
 */
function describeAuthError(message: string): string {
  const text = message.toLowerCase()

  if (text.includes('invalid login credentials')) {
    return 'That email and password do not match an admin account.'
  }
  if (text.includes('email not confirmed')) {
    return 'This account has not been confirmed yet. In Supabase, open Authentication → Users, delete the account and add it again with "Auto Confirm User" ticked.'
  }
  if (text.includes('too many requests') || text.includes('rate limit')) {
    return 'Too many attempts. Please wait a minute and try again.'
  }
  if (text.includes('failed to fetch') || text.includes('network')) {
    return 'Could not reach Supabase. Check your internet connection, and that VITE_SUPABASE_URL in .env is correct and the project is not paused.'
  }
  return message
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [initialising, setInitialising] = useState(true)

  useEffect(() => {
    let active = true

    // Reads the token already in localStorage — no network round trip, so the
    // page does not flash the login screen on refresh.
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setSession(data.session)
      setInitialising(false)
    })

    // Fires on sign in, sign out, and on every silent token refresh, which is
    // what keeps a long data-entry session from expiring underneath the admin.
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setInitialising(false)
    })

    return () => {
      active = false
      subscription.subscription.unsubscribe()
    }
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      initialising,
      async signIn(email, password) {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        })
        // onAuthStateChange sets the session; the caller only handles failure.
        if (error) throw new Error(describeAuthError(error.message))
      },
      async signOut() {
        const { error } = await supabase.auth.signOut()
        if (error) throw new Error(describeAuthError(error.message))
      },
    }),
    [session, initialising],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
