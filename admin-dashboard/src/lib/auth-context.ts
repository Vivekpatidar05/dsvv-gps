import { createContext, useContext } from 'react'
import type { Session, User } from '@supabase/supabase-js'

/**
 * Split from AuthProvider.tsx on purpose: a file that exports both a component
 * and a plain function breaks React Fast Refresh, so the provider component
 * lives in src/components/AuthProvider.tsx and the context and hook live here.
 */
export interface AuthContextValue {
  session: Session | null
  user: User | null
  /**
   * True only until we have checked storage for an existing session. Routes
   * must wait for this, otherwise a signed-in admin who refreshes the page is
   * bounced to /login for a frame before the session loads.
   */
  initialising: boolean
  signIn: (email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth() must be called inside <AuthProvider>.')
  }
  return context
}
