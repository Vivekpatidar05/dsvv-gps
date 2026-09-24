import { useEffect, useRef, useState } from 'react'
import mapboxgl from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import { Check, Hand, MousePointerClick, PenLine, Trash2, TriangleAlert, Undo2, X } from 'lucide-react'
import { env, missingMapEnv } from '@/lib/env'
import { resolveCssColor } from '@/lib/colors'
import { footprintFromGeometries, type FootprintGeometry } from '@/lib/footprint'
import { outlineArea, outlineProblem, roundOutline } from '@/lib/outline'
import type { LngLat } from '@/lib/geo'

/** Fallback viewport, as in MapPicker: Haridwar town, never presented as data. */
const FALLBACK_CENTER: LngLat = [78.1642, 29.9457]

type Mode = 'view' | 'trace' | 'pick' | 'adjust'

interface OutlineEditorProps {
  /** The building's pin, to open the map on it. */
  latitude: number | null
  longitude: number | null
  outline: LngLat[] | null
  onChange: (outline: LngLat[] | null) => void
}

/**
 * The shape of a building seen from above, for the app's 3D campus and the
 * shade on its paths.
 *
 * Two ways in. "Copy from map" takes the footprint Mapbox already has —
 * most DSVV buildings are in its data — in one click. "Trace the roof" is
 * for the rest: click round the roof on the satellite image. Either can be
 * fine-tuned by dragging corners.
 */
export function OutlineEditor({ latitude, longitude, outline, onChange }: OutlineEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<mapboxgl.Map | null>(null)
  const cornerMarkers = useRef<mapboxgl.Marker[]>([])
  const [ready, setReady] = useState(false)
  const [mode, setMode] = useState<Mode>('view')
  const [draft, setDraft] = useState<LngLat[]>([])
  const [notice, setNotice] = useState<string | null>(null)

  const modeRef = useRef(mode)
  modeRef.current = mode
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange
  const outlineRef = useRef(outline)
  outlineRef.current = outline

  const tokenMissing = missingMapEnv.length > 0
  const pinRef = useRef<LngLat | null>(
    latitude !== null && longitude !== null ? [longitude, latitude] : null,
  )

  useEffect(() => {
    if (tokenMissing || !containerRef.current || mapRef.current) return
    mapboxgl.accessToken = env.mapbox.token
    const hasCampusCentre = env.campus.lat !== 0 && env.campus.lng !== 0
    const start =
      outlineRef.current?.[0] ??
      pinRef.current ??
      (hasCampusCentre ? ([env.campus.lng, env.campus.lat] as LngLat) : FALLBACK_CENTER)
    const colour = {
      outline: resolveCssColor('var(--color-accent)'),
      draft: resolveCssColor('var(--color-hostel)'),
      pin: resolveCssColor('var(--color-teal)'),
    }

    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: 'mapbox://styles/mapbox/satellite-streets-v12',
      center: start,
      zoom: 18,
    })
    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right')
    map.addControl(new mapboxgl.ScaleControl({ unit: 'metric' }), 'bottom-left')

    map.on('load', () => {
      // The map's own building footprints, shown only while picking one.
      map.addLayer({
        id: 'footprints-fill',
        type: 'fill',
        source: 'composite',
        'source-layer': 'building',
        minzoom: 15,
        layout: { visibility: 'none' },
        paint: { 'fill-color': '#FFFFFF', 'fill-opacity': 0.12 },
      })
      map.addLayer({
        id: 'footprints-line',
        type: 'line',
        source: 'composite',
        'source-layer': 'building',
        minzoom: 15,
        layout: { visibility: 'none' },
        paint: { 'line-color': '#FFFFFF', 'line-width': 1.2, 'line-opacity': 0.85 },
      })

      map.addSource('outline', { type: 'geojson', data: emptyCollection() })
      map.addLayer({
        id: 'outline-fill',
        type: 'fill',
        source: 'outline',
        paint: { 'fill-color': colour.outline, 'fill-opacity': 0.25 },
      })
      map.addLayer({
        id: 'outline-line',
        type: 'line',
        source: 'outline',
        paint: { 'line-color': colour.outline, 'line-width': 2.5 },
      })

      map.addSource('draft', { type: 'geojson', data: emptyCollection() })
      map.addLayer({
        id: 'draft-line',
        type: 'line',
        source: 'draft',
        filter: ['==', '$type', 'LineString'],
        paint: { 'line-color': colour.draft, 'line-width': 2.5, 'line-dasharray': [2, 1.5] },
      })
      map.addLayer({
        id: 'draft-points',
        type: 'circle',
        source: 'draft',
        filter: ['==', '$type', 'Point'],
        paint: {
          'circle-radius': 4.5,
          'circle-color': '#FFFFFF',
          'circle-stroke-color': colour.draft,
          'circle-stroke-width': 2,
        },
      })

      map.addSource('pin', {
        type: 'geojson',
        data: pinRef.current
          ? { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: pinRef.current } }
          : emptyCollection(),
      })
      map.addLayer({
        id: 'pin',
        type: 'circle',
        source: 'pin',
        paint: {
          'circle-radius': 5,
          'circle-color': colour.pin,
          'circle-stroke-color': '#FFFFFF',
          'circle-stroke-width': 2,
        },
      })
      setReady(true)
    })

    map.on('click', (event) => {
      if (modeRef.current === 'trace') {
        setDraft((current) => [...current, [event.lngLat.lng, event.lngLat.lat]])
        return
      }
      if (modeRef.current !== 'pick') return

      const hit = map.queryRenderedFeatures(event.point, { layers: ['footprints-fill'] })[0] as
        | { id?: string | number; geometry?: { type?: string } }
        | undefined
      if (!hit || !hit.geometry) {
        setNotice('There is no building in the map’s data there. Trace it instead.')
        return
      }
      // A tile holds only its part of a building: gather every piece of this
      // one that is loaded and merge them (see lib/footprint.ts).
      const pieces =
        hit.id !== undefined
          ? map.querySourceFeatures('composite', {
              sourceLayer: 'building',
              filter: ['==', ['id'], hit.id],
            })
          : [hit]
      const geometries = pieces
        .map((piece) => (piece as { geometry?: unknown }).geometry)
        .filter((geometry): geometry is FootprintGeometry => {
          const type = (geometry as { type?: string } | undefined)?.type
          return type === 'Polygon' || type === 'MultiPolygon'
        })
      const ring = footprintFromGeometries(geometries)
      if (!ring) {
        setNotice('That shape could not be used as an outline. Trace it instead.')
        return
      }
      onChangeRef.current(ring)
      setNotice(null)
      setMode('view')
    })

    mapRef.current = map
    return () => {
      for (const marker of cornerMarkers.current) marker.remove()
      cornerMarkers.current = []
      map.remove()
      mapRef.current = null
      setReady(false)
    }
  }, [tokenMissing])

  // Footprint layers only while picking; crosshair while tracing.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const visibility = mode === 'pick' ? 'visible' : 'none'
    map.setLayoutProperty('footprints-fill', 'visibility', visibility)
    map.setLayoutProperty('footprints-line', 'visibility', visibility)
    map.getCanvas().style.cursor = mode === 'trace' || mode === 'pick' ? 'crosshair' : ''
    if (mode === 'trace') map.doubleClickZoom.disable()
    else map.doubleClickZoom.enable()
  }, [ready, mode])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const source = map.getSource('outline') as mapboxgl.GeoJSONSource | undefined
    source?.setData(
      outline && outline.length >= 3
        ? {
            type: 'Feature',
            properties: {},
            geometry: { type: 'Polygon', coordinates: [[...outline, outline[0]]] },
          }
        : emptyCollection(),
    )
  }, [ready, outline])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const source = map.getSource('draft') as mapboxgl.GeoJSONSource | undefined
    source?.setData({
      type: 'FeatureCollection',
      features: [
        ...(draft.length > 1
          ? [
              {
                type: 'Feature' as const,
                properties: {},
                geometry: {
                  type: 'LineString' as const,
                  coordinates: draft.length > 2 ? [...draft, draft[0]] : draft,
                },
              },
            ]
          : []),
        ...draft.map((point) => ({
          type: 'Feature' as const,
          properties: {},
          geometry: { type: 'Point' as const, coordinates: point },
        })),
      ],
    })
  }, [ready, draft])

  // Draggable corners while adjusting.
  useEffect(() => {
    const map = mapRef.current
    for (const marker of cornerMarkers.current) marker.remove()
    cornerMarkers.current = []
    if (!map || !ready || mode !== 'adjust' || !outline) return
    cornerMarkers.current = outline.map((corner, index) => {
      const element = document.createElement('div')
      element.className =
        'size-3.5 cursor-grab rounded-full border-2 border-white bg-accent shadow-soft'
      element.setAttribute('aria-label', `Corner ${index + 1}`)
      const marker = new mapboxgl.Marker({ element, draggable: true }).setLngLat(corner).addTo(map)
      marker.on('dragend', () => {
        const current = outlineRef.current
        if (!current) return
        const { lng, lat } = marker.getLngLat()
        const next = current.slice()
        next[index] = [lng, lat]
        onChangeRef.current(roundOutline(next))
      })
      return marker
    })
  }, [ready, mode, outline])

  if (tokenMissing) {
    return (
      <p className="rounded-card border border-accent/25 bg-accent-lt px-4 py-3 text-sm text-muted">
        Add <code className="font-mono text-xs">VITE_MAPBOX_TOKEN</code> to{' '}
        <code className="font-mono text-xs">admin-dashboard/.env</code> to draw outlines.
      </p>
    )
  }

  const draftProblem = draft.length >= 3 ? outlineProblem(draft) : null
  const outlineIssue = outline ? outlineProblem(outline) : null
  const button =
    'flex items-center gap-1.5 rounded-xl border border-line bg-white px-3 py-2 text-sm font-medium transition hover:border-brand/30 hover:text-brand disabled:opacity-50 disabled:hover:border-line disabled:hover:text-ink'

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2">
        {mode === 'trace' ? (
          <>
            <button
              type="button"
              className={button}
              onClick={() => setDraft((current) => current.slice(0, -1))}
              disabled={draft.length === 0}
            >
              <Undo2 className="size-4" aria-hidden />
              Undo corner
            </button>
            <button
              type="button"
              className={button}
              onClick={() => {
                setDraft([])
                setMode('view')
              }}
            >
              <X className="size-4" aria-hidden />
              Cancel
            </button>
            <button
              type="button"
              className="flex items-center gap-1.5 rounded-xl bg-brand px-3 py-2 text-sm font-medium text-white shadow-soft transition hover:bg-brand-2 disabled:opacity-55"
              disabled={draft.length < 3 || draftProblem !== null}
              onClick={() => {
                onChange(roundOutline(draft))
                setDraft([])
                setMode('view')
              }}
            >
              <Check className="size-4" aria-hidden />
              Finish outline ({draft.length} corners)
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className={`${button} ${mode === 'pick' ? 'border-brand text-brand' : ''}`}
              onClick={() => {
                setNotice(null)
                setMode(mode === 'pick' ? 'view' : 'pick')
              }}
              aria-pressed={mode === 'pick'}
            >
              <MousePointerClick className="size-4" aria-hidden />
              {mode === 'pick' ? 'Click a building…' : 'Copy from map'}
            </button>
            <button
              type="button"
              className={button}
              onClick={() => {
                setNotice(null)
                setDraft([])
                setMode('trace')
              }}
            >
              <PenLine className="size-4" aria-hidden />
              {outline ? 'Trace again' : 'Trace the roof'}
            </button>
            {outline && (
              <>
                <button
                  type="button"
                  className={`${button} ${mode === 'adjust' ? 'border-brand text-brand' : ''}`}
                  onClick={() => setMode(mode === 'adjust' ? 'view' : 'adjust')}
                  aria-pressed={mode === 'adjust'}
                >
                  <Hand className="size-4" aria-hidden />
                  {mode === 'adjust' ? 'Done adjusting' : 'Adjust corners'}
                </button>
                <button
                  type="button"
                  className={`${button} hover:border-clay/30 hover:text-clay`}
                  onClick={() => {
                    setMode('view')
                    onChange(null)
                  }}
                >
                  <Trash2 className="size-4" aria-hidden />
                  Remove outline
                </button>
              </>
            )}
          </>
        )}
      </div>

      <div className="overflow-hidden rounded-card border border-line">
        <div ref={containerRef} className="h-80 w-full sm:h-96" />
      </div>

      <div className="mt-2 space-y-1 text-xs text-muted">
        {mode === 'trace' && (
          <p>
            Click each corner of the roof in turn, then Finish — the outline closes itself.
            {draftProblem && <span className="ml-1 text-clay">{draftProblem}</span>}
          </p>
        )}
        {mode === 'pick' && <p>Buildings the map knows are outlined in white. Click one to copy it.</p>}
        {mode === 'adjust' && <p>Drag any corner to where the roof really is.</p>}
        {notice && (
          <p role="alert" className="flex items-center gap-1.5 text-clay">
            <TriangleAlert className="size-3.5 shrink-0" aria-hidden />
            {notice}
          </p>
        )}
        {outline && mode !== 'trace' && (
          <p className="tabular">
            {outline.length} corners · {Math.round(outlineArea(outline)).toLocaleString('en-IN')} m²
            {outlineIssue && <span className="ml-1 text-clay">— {outlineIssue}</span>}
          </p>
        )}
        {!outline && mode === 'view' && (
          <p>No outline yet. The building still shows on the map as a pin; the outline adds it to the 3D campus and its shadow to the shade routes.</p>
        )}
      </div>
    </div>
  )
}

type FeatureCollection = { type: 'FeatureCollection'; features: unknown[] }

function emptyCollection(): FeatureCollection {
  return { type: 'FeatureCollection', features: [] }
}
