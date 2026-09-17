/**
 * Environment for the mobile app.
 *
 * EVERY variable below is read through a literal `process.env.EXPO_PUBLIC_X`
 * expression. This is not a style choice — it is the only form that works in a
 * release build.
 *
 * babel-preset-expo replaces these at compile time by matching the property
 * name on the member expression (see its inline-env-vars plugin). A computed
 * read such as `process.env[name]` does not match, so it survives into the
 * bundle unchanged — and a standalone APK has no populated `process.env`, so it
 * quietly evaluates to undefined.
 *
 * That is exactly what broke the first preview builds: the development build
 * loads JavaScript from Metro, which does provide a real `process.env`, so a
 * dynamic lookup worked there and failed only once the app was standalone.
 *
 * If you add a variable, add it as its own literal reference. Do not refactor
 * these into a loop or a lookup helper.
 */

const SUPABASE_URL = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').trim()
const SUPABASE_ANON_KEY = (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '').trim()
const MAPBOX_TOKEN = (process.env.EXPO_PUBLIC_MAPBOX_TOKEN ?? '').trim()
const CAMPUS_CENTER_LAT = (process.env.EXPO_PUBLIC_CAMPUS_CENTER_LAT ?? '').trim()
const CAMPUS_CENTER_LNG = (process.env.EXPO_PUBLIC_CAMPUS_CENTER_LNG ?? '').trim()
const CAMPUS_DEFAULT_ZOOM = (process.env.EXPO_PUBLIC_CAMPUS_DEFAULT_ZOOM ?? '').trim()
const CAMPUS_360_URL = (process.env.EXPO_PUBLIC_CAMPUS_360_URL ?? '').trim()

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
    lat: Number(CAMPUS_CENTER_LAT) || 0,
    lng: Number(CAMPUS_CENTER_LNG) || 0,
    zoom: Number(CAMPUS_DEFAULT_ZOOM) || 15,
    // Deliberately absent from `missingEnv`: the 360 tour is an extra the
    // university hosts, not something the app needs in order to work. With no
    // value set the entry point simply does not appear.
    tourUrl: CAMPUS_360_URL,
  },
} as const
