// Must be first: supabase-js relies on WHATWG URL, which React Native's
// JavaScript engine does not implement completely. Without this polyfill
// queries fail at runtime with an opaque "URL.protocol is not implemented".
import 'react-native-url-polyfill/auto'

import AsyncStorage from '@react-native-async-storage/async-storage'
import { createClient } from '@supabase/supabase-js'
import { env } from './env'
import type { Database } from '@/types/database'

/**
 * The visitor-facing Supabase client.
 *
 * Nobody signs in on this app — visitors are anonymous by design, and the
 * schema's row level security gives the anon role exactly two powers: read
 * published content, and insert a check-in or a building view. So auth is
 * configured off rather than left at its defaults:
 *
 *   persistSession      there is no session to persist
 *   autoRefreshToken    nothing to refresh, and a background timer on a phone
 *                       costs battery for no benefit
 *   detectSessionInUrl  a browser concern; the app opens dsvvgps:// links
 *
 * AsyncStorage is still supplied because supabase-js expects a storage
 * implementation on React Native and warns loudly without one.
 */
export const supabase = createClient<Database>(env.supabase.url, env.supabase.anonKey, {
  auth: {
    storage: AsyncStorage,
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
})
