/// <reference types="vite/client" />

/**
 * Typing the environment gives autocomplete on `import.meta.env.` and turns a
 * misspelt variable name into a compile error instead of a blank screen.
 * Keep this list in sync with .env.example.
 */
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string
  readonly VITE_SUPABASE_ANON_KEY: string

  readonly VITE_MAPBOX_TOKEN: string

  readonly VITE_CAMPUS_CENTER_LAT: string
  readonly VITE_CAMPUS_CENTER_LNG: string
  readonly VITE_CAMPUS_DEFAULT_ZOOM: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
