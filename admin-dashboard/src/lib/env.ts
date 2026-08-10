/**
 * Reads the environment once, at startup.
 *
 * This module deliberately never throws. A missing key used to mean a blank
 * white page and a stack trace in the console; instead we report what is
 * missing and let main.tsx show a screen that names the variables and the file
 * to put them in.
 */

// Extract<..., string> because Vite's ImportMetaEnv carries a string index
// signature, which makes a bare `keyof` include `number` as well.
type EnvVar = Extract<keyof ImportMetaEnv, string>

/** Without these there is no database and no login — the app cannot start. */
const CORE_VARS = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY'] as const

/** The app boots fine without this; only the map screens need it. */
const MAP_VARS = ['VITE_MAPBOX_TOKEN'] as const

function read(name: EnvVar): string {
  const value = import.meta.env[name]
  return typeof value === 'string' ? value.trim() : ''
}

function findMissing(names: readonly EnvVar[]): string[] {
  return names.filter((name) => !read(name))
}

function readNumber(name: EnvVar, fallback: number): number {
  const parsed = Number(read(name))
  return Number.isFinite(parsed) && read(name) !== '' ? parsed : fallback
}

export const missingCoreEnv = findMissing(CORE_VARS)
export const missingMapEnv = findMissing(MAP_VARS)

/** False means main.tsx shows the setup screen instead of the app. */
export const isConfigured = missingCoreEnv.length === 0

export const env = {
  supabase: {
    url: read('VITE_SUPABASE_URL'),
    anonKey: read('VITE_SUPABASE_ANON_KEY'),
  },
  mapbox: {
    token: read('VITE_MAPBOX_TOKEN'),
  },
  /** Where the pin-drop map opens before a building has coordinates. */
  campus: {
    lat: readNumber('VITE_CAMPUS_CENTER_LAT', 0),
    lng: readNumber('VITE_CAMPUS_CENTER_LNG', 0),
    zoom: readNumber('VITE_CAMPUS_DEFAULT_ZOOM', 16),
  },
} as const
