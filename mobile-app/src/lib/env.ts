/**
 * Environment for the mobile app.
 *
 * Expo exposes variables prefixed EXPO_PUBLIC_ to the bundle — the same
 * bargain as Vite's VITE_ prefix on the dashboard. Both keys here are
 * publishable: the Supabase anon key is governed by row level security, and a
 * Mapbox public token is meaningless without one. Never put a service_role key
 * in this file; it would ship inside an APK that anyone can unpack.
 */

function read(name: string): string {
  const value = process.env[name]
  return typeof value === 'string' ? value.trim() : ''
}

const SUPABASE_URL = read('EXPO_PUBLIC_SUPABASE_URL')
const SUPABASE_ANON_KEY = read('EXPO_PUBLIC_SUPABASE_ANON_KEY')
const MAPBOX_TOKEN = read('EXPO_PUBLIC_MAPBOX_TOKEN')

/** Named so a missing value fails with an instruction rather than a blank map. */
export const missingEnv = [
  ['EXPO_PUBLIC_SUPABASE_URL', SUPABASE_URL],
  ['EXPO_PUBLIC_SUPABASE_ANON_KEY', SUPABASE_ANON_KEY],
  ['EXPO_PUBLIC_MAPBOX_TOKEN', MAPBOX_TOKEN],
]
  .filter(([, value]) => !value)
  .map(([name]) => name as string)

export const isConfigured = missingEnv.length === 0

export const env = {
  supabase: {
    url: SUPABASE_URL,
    anonKey: SUPABASE_ANON_KEY,
  },
  mapbox: {
    token: MAPBOX_TOKEN,
  },
  campus: {
    lat: Number(read('EXPO_PUBLIC_CAMPUS_CENTER_LAT')) || 0,
    lng: Number(read('EXPO_PUBLIC_CAMPUS_CENTER_LNG')) || 0,
    zoom: Number(read('EXPO_PUBLIC_CAMPUS_DEFAULT_ZOOM')) || 15,
  },
} as const
