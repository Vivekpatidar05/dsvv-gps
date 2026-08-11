import { useEffect, useRef, useState } from 'react'
import mapboxgl from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import { Layers, MapPin, TriangleAlert } from 'lucide-react'
import { env, missingMapEnv } from '@/lib/env'
import { resolveCssColor } from '@/lib/colors'

/**
 * Fallback viewport only — where the map opens before a pin exists. This is
 * Haridwar town, not DSVV: setting VITE_CAMPUS_CENTER_LAT/LNG in .env replaces
 * it with the real campus centre. No campus data is invented here.
 */
const FALLBACK_CENTER = { lat: 29.9457, lng: 78.1642 }

const STYLES = {
  streets: 'mapbox://styles/mapbox/streets-v12',
  satellite: 'mapbox://styles/mapbox/satellite-streets-v12',
} as const

interface MapPickerProps {
  latitude: number | null
  longitude: number | null
  /** Marker colour, so the pin matches the chosen category. */
  markerColor: string
  onChange: (latitude: number, longitude: number) => void
}

/**
 * Click the map to place the building's pin; drag it to fine-tune.
 *
 * Coordinates are never typed. Staff entering this data know where a building
 * is on a map but not its decimal degrees, and a mistyped digit puts a hostel
 * in the Bay of Bengal with nothing to flag it.
 */
export function MapPicker({ latitude, longitude, markerColor, onChange }: MapPickerProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<mapboxgl.Map | null>(null)
  const markerRef = useRef<mapboxgl.Marker | null>(null)
  /** Resolved colour of the pin currently on the map. */
  const markerColorRef = useRef<string | null>(null)
  // Held in a ref so the map's click handler, bound once, always calls the
  // latest callback without needing to rebuild the map.
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  const [style, setStyle] = useState<keyof typeof STYLES>('satellite')

  const tokenMissing = missingMapEnv.length > 0

  useEffect(() => {
    if (tokenMissing || !containerRef.current) return

    mapboxgl.accessToken = env.mapbox.token

    // Both, not either: half-configured coordinates are worse than none. With
    // only a latitude set, the map would open at longitude 0 — the Atlantic,
    // off West Africa — which looks like a broken map rather than a missing
    // setting. Falling back to Haridwar is at least recognisable.
    const hasCampusCentre = env.campus.lat !== 0 && env.campus.lng !== 0
    const centre =
      latitude !== null && longitude !== null
        ? { lat: latitude, lng: longitude }
        : hasCampusCentre
          ? { lat: env.campus.lat, lng: env.campus.lng }
          : FALLBACK_CENTER

    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: STYLES[style],
      center: [centre.lng, centre.lat],
      zoom: latitude !== null ? 18 : env.campus.zoom,
    })

    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right')
    map.addControl(new mapboxgl.GeolocateControl({ trackUserLocation: false }), 'top-right')

    map.on('click', (event) => {
      onChangeRef.current(event.lngLat.lat, event.lngLat.lng)
    })

    mapRef.current = map

    return () => {
      map.remove()
      mapRef.current = null
      markerRef.current = null
    }
    // Rebuilding on every coordinate change would fight the user's panning, so
    // the pin is synced by the effects below instead.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tokenMissing])

  // Swap basemap without tearing down the map, so the view stays put.
  useEffect(() => {
    mapRef.current?.setStyle(STYLES[style])
  }, [style])

  // Create, move, recolour or remove the pin as the form changes.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    if (latitude === null || longitude === null) {
      markerRef.current?.remove()
      markerRef.current = null
      markerColorRef.current = null
      return
    }

    const colour = resolveCssColor(markerColor)

    // Moving an existing pin of the same colour is just a coordinate update.
    if (markerRef.current && markerColorRef.current === colour) {
      markerRef.current.setLngLat([longitude, latitude])
      return
    }

    // A Marker bakes its colour into a generated SVG at construction, so
    // changing category means building a new pin rather than restyling one.
    const isFirstPin = markerRef.current === null
    markerRef.current?.remove()

    const marker = new mapboxgl.Marker({ color: colour, draggable: true })
      .setLngLat([longitude, latitude])
      .addTo(map)

    marker.on('dragend', () => {
      const { lat, lng } = marker.getLngLat()
      onChangeRef.current(lat, lng)
    })

    markerRef.current = marker
    markerColorRef.current = colour

    // Zoom in the first time a pin appears, but never afterwards — doing it on
    // every change would yank the view while the admin is placing it.
    if (isFirstPin) {
      map.easeTo({ center: [longitude, latitude], zoom: Math.max(map.getZoom(), 17) })
    }
  }, [latitude, longitude, markerColor])

  if (tokenMissing) {
    return (
      <div className="flex items-start gap-2.5 rounded-card border border-saffron/25 bg-saffron-lt px-4 py-3.5 text-sm">
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-saffron" aria-hidden />
        <div>
          <p className="font-medium">Map unavailable</p>
          <p className="mt-0.5 text-muted">
            Add <code className="font-mono text-xs">VITE_MAPBOX_TOKEN</code> to{' '}
            <code className="font-mono text-xs">admin-dashboard/.env</code> and restart the dev
            server to place pins.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div>
      <div className="relative overflow-hidden rounded-card border border-line">
        <div ref={containerRef} className="h-80 w-full sm:h-96" />

        <button
          type="button"
          onClick={() => setStyle((current) => (current === 'streets' ? 'satellite' : 'streets'))}
          className="absolute bottom-3 left-3 flex items-center gap-2 rounded-xl bg-white/95 px-3 py-2 text-xs font-medium shadow-soft backdrop-blur transition hover:bg-white"
        >
          <Layers className="size-3.5" aria-hidden />
          {style === 'streets' ? 'Satellite' : 'Street map'}
        </button>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <MapPin className="size-3.5" aria-hidden />
          {latitude !== null && longitude !== null
            ? 'Pin placed — click elsewhere or drag it to adjust.'
            : 'Click the map to place this building’s pin.'}
        </span>
        {latitude !== null && longitude !== null && (
          <span className="tabular font-mono">
            {latitude.toFixed(6)}, {longitude.toFixed(6)}
          </span>
        )}
      </div>
    </div>
  )
}
