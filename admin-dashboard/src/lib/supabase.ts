import { createClient } from '@supabase/supabase-js'
import { env } from './env'
import type { Database } from '@/types/database'

/**
 * The one Supabase client for the whole dashboard.
 *
 * Passing <Database> is what makes queries type-safe — `.from('buildings')`
 * then knows its columns, and `.select('naem')` fails to compile.
 *
 * We use the anon (publishable) key, never the service_role key. The anon key
 * is safe to ship to the browser because Row Level Security in schema.sql
 * decides what it is allowed to do: read published content, and nothing more
 * until an admin signs in.
 */
export const supabase = createClient<Database>(env.supabase.url, env.supabase.anonKey, {
  auth: {
    // Keep the admin signed in across page reloads and refresh the token
    // silently so a long data-entry session never gets kicked out.
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    storageKey: 'dsvv-gps-admin-auth',
  },
})
