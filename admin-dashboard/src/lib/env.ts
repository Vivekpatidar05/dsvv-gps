/**
 * Reads and validates environment variables once, at startup.
 *
 * Why bother: a missing key otherwise shows up much later as a confusing
 * runtime error ("Invalid API key", a blank map). Failing here names the exact
 * variable and the file to put it in.
 */

function required(name: keyof ImportMetaEnv): string {
  const value = import.meta.env[name]
  if (!value) {
    throw new Error(
      `Missing environment variable ${name}.\n\n` +
        `Copy admin-dashboard/.env.example to admin-dashboard/.env, fill in ` +
        `${name}, then restart the dev server (Vite only reads .env at startup).`,
    )
  }
  return value
}

function optionalNumber(name: keyof ImportMetaEnv, fallback: number): number {
  const raw = import.meta.env[name]
  if (!raw) return fallback
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const env = {
  supabase: {
    url: required('VITE_SUPABASE_URL'),
    anonKey: required('VITE_SUPABASE_ANON_KEY'),
  },
  mapbox: {
    token: required('VITE_MAPBOX_TOKEN'),
  },
  /** Where the pin-drop map opens before a building has coordinates. */
  campus: {
    lat: optionalNumber('VITE_CAMPUS_CENTER_LAT', 0),
    lng: optionalNumber('VITE_CAMPUS_CENTER_LNG', 0),
    zoom: optionalNumber('VITE_CAMPUS_DEFAULT_ZOOM', 16),
  },
} as const
