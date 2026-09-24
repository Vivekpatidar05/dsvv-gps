import { useEffect, useRef, useState } from 'react'
import mapboxgl from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import { env } from '@/lib/env'
import { resolveCssColor } from '@/lib/colors'
import type { CampusPath, PathPoints } from '@/types/database'

export interface MapSuggestion {
  id: string
  points: PathPoints
}

export interface MapLooseEnd {
  key: string
  /** Where the line stops. */
  from: [number, number]
  /** Where it could join. */
  to: [number, number]
}

interface PathMapProps {
  paths: CampusPath[]
  /** The line currently being drawn, if any. */
  draft: PathPoints
  selectedId: string | null
  drawing: boolean
  onMapClick: (point: [number, number]) => void
  onSelectPath: (id: string) => void
  buildings: { id: string; name: string; latitude: number; longitude: number }[]
  /** Paths nobody has walked lately, drawn with a dashed core. */
  staleIds?: ReadonlySet<string>
  /** Paths offered from shared walks, not yet published. */
  suggestions?: MapSuggestion[]
  selectedSuggestionId?: string | null
  onSelectSuggestion?: (id: string) => void
  looseEnds?: MapLooseEnd[]
  /** The view fits these points whenever `key` changes. */
  focus?: { key: string; points: PathPoints } | null
}

/**
 * Satellite map for tracing campus paths.
 *
 * Satellite rather than the street style, because the whole point is to draw
 * paths that no street map knows about — you are copying what is visible on
 * the ground, so the imagery has to be the ground.
 *
 * The map is created once and its layers are updated in place. Rebuilding it
 * when a path is added would throw away the view, and tracing a campus means
 * staying zoomed into one corner for minutes at a time.
 *
 * Line colours say what staff have marked: roofed walkways blue, tree-lined
 * green — the shade and shelter the app's cool and dry routes look for.
 */
export function PathMap({
  paths,
  draft,
  selectedId,
  drawing,
  onMapClick,
  onSelectPath,
  buildings,
  staleIds,
  suggestions = [],
  selectedSuggestionId = null,
  onSelectSuggestion,
  looseEnds = [],
  focus = null,
}: PathMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<mapboxgl.Map | null>(null)
  // State, not a ref: the layers below are filled by effects, and an effect
  // that ran before the style finished loading has to run again once it has.
  // (Held in a ref, data that arrived first stayed invisible until the next
  // unrelated change.)
  const [ready, setReady] = useState(false)

  // Handlers live in refs so the map's listeners, bound once, always call the
  // current versions without rebinding.
  const clickRef = useRef(onMapClick)
  clickRef.current = onMapClick
  const selectRef = useRef(onSelectPath)
  selectRef.current = onSelectPath
  const selectSuggestionRef = useRef(onSelectSuggestion)
  selectSuggestionRef.current = onSelectSuggestion
  const drawingRef = useRef(drawing)
  drawingRef.current = drawing

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    mapboxgl.accessToken = env.mapbox.token
    const hasCentre = env.campus.lat !== 0 && env.campus.lng !== 0
    const colour = {
      path: resolveCssColor('var(--color-brand-2)'),
      selected: resolveCssColor('var(--color-accent)'),
      covered: resolveCssColor('var(--color-sky)'),
      trees: resolveCssColor('var(--color-leaf)'),
      suggestion: resolveCssColor('var(--color-hostel)'),
      loose: resolveCssColor('var(--color-clay)'),
      building: resolveCssColor('var(--color-teal)'),
      ink: resolveCssColor('var(--color-ink)'),
    }

    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: 'mapbox://styles/mapbox/satellite-streets-v12',
      center: hasCentre ? [env.campus.lng, env.campus.lat] : [78.1642, 29.9457],
      zoom: hasCentre ? 17 : 15,
    })

    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right')
    map.addControl(new mapboxgl.ScaleControl({ unit: 'metric' }), 'bottom-left')

    map.on('load', () => {
      map.addSource('paths', { type: 'geojson', data: emptyCollection() })
      map.addLayer({
        id: 'paths-line',
        type: 'line',
        source: 'paths',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': [
            'case',
            ['get', 'selected'],
            colour.selected,
            ['get', 'covered'],
            colour.covered,
            ['get', 'trees'],
            colour.trees,
            colour.path,
          ],
          'line-width': ['case', ['get', 'selected'], 6, 4],
          'line-opacity': 0.95,
        },
      })
      map.addLayer({
        id: 'paths-stale',
        type: 'line',
        source: 'paths',
        filter: ['==', ['get', 'stale'], true],
        layout: { 'line-cap': 'butt', 'line-join': 'round' },
        paint: { 'line-color': '#FFFFFF', 'line-width': 2, 'line-dasharray': [1.5, 1.5] },
      })

      map.addSource('suggestions', { type: 'geojson', data: emptyCollection() })
      map.addLayer({
        id: 'suggestions-line',
        type: 'line',
        source: 'suggestions',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': colour.suggestion,
          'line-width': ['case', ['get', 'selected'], 6, 4],
          'line-dasharray': [1.2, 1],
          'line-opacity': 0.95,
        },
      })

      map.addSource('loose', { type: 'geojson', data: emptyCollection() })
      map.addLayer({
        id: 'loose-gap',
        type: 'line',
        source: 'loose',
        filter: ['==', '$type', 'LineString'],
        paint: { 'line-color': colour.loose, 'line-width': 2.5, 'line-dasharray': [1, 1] },
      })
      map.addLayer({
        id: 'loose-end',
        type: 'circle',
        source: 'loose',
        filter: ['==', '$type', 'Point'],
        paint: {
          'circle-radius': 5,
          'circle-color': '#FFFFFF',
          'circle-stroke-color': colour.loose,
          'circle-stroke-width': 2.5,
        },
      })

      map.addSource('draft', { type: 'geojson', data: emptyCollection() })
      map.addLayer({
        id: 'draft-line',
        type: 'line',
        source: 'draft',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': colour.selected, 'line-width': 4, 'line-dasharray': [2, 1.5] },
      })
      map.addLayer({
        id: 'draft-points',
        type: 'circle',
        source: 'draft',
        filter: ['==', '$type', 'Point'],
        paint: {
          'circle-radius': 5,
          'circle-color': '#FFFFFF',
          'circle-stroke-color': colour.selected,
          'circle-stroke-width': 2.5,
        },
      })

      map.addSource('buildings', { type: 'geojson', data: emptyCollection() })
      map.addLayer({
        id: 'buildings-points',
        type: 'circle',
        source: 'buildings',
        paint: {
          'circle-radius': 6,
          'circle-color': colour.building,
          'circle-stroke-color': '#FFFFFF',
          'circle-stroke-width': 2,
        },
      })
      map.addLayer({
        id: 'buildings-labels',
        type: 'symbol',
        source: 'buildings',
        layout: {
          'text-field': ['get', 'name'],
          'text-size': 11,
          'text-offset': [0, 1.2],
          'text-anchor': 'top',
        },
        paint: {
          'text-color': '#FFFFFF',
          'text-halo-color': colour.ink,
          'text-halo-width': 1.5,
        },
      })

      setReady(true)
    })

    map.on('click', (event) => {
      // Clicking a line selects it, unless a new one is being drawn.
      if (!drawingRef.current) {
        const hits = map.queryRenderedFeatures(event.point, {
          layers: ['suggestions-line', 'paths-line'],
        })
        // Feature properties are untyped at runtime; narrow rather than assume.
        for (const hit of hits as unknown as { layer?: { id?: string }; properties?: Record<string, unknown> }[]) {
          const id = hit.properties?.id
          if (typeof id !== 'string') continue
          if (hit.layer?.id === 'suggestions-line') {
            selectSuggestionRef.current?.(id)
          } else {
            selectRef.current(id)
          }
          return
        }
      }
      clickRef.current([event.lngLat.lng, event.lngLat.lat])
    })

    for (const layer of ['paths-line', 'suggestions-line']) {
      map.on('mouseenter', layer, () => {
        if (!drawingRef.current) map.getCanvas().style.cursor = 'pointer'
      })
      map.on('mouseleave', layer, () => {
        map.getCanvas().style.cursor = drawingRef.current ? 'crosshair' : ''
      })
    }

    mapRef.current = map
    return () => {
      map.remove()
      mapRef.current = null
      setReady(false)
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    map.getCanvas().style.cursor = drawing ? 'crosshair' : ''
  }, [drawing])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return

    const source = map.getSource('paths') as mapboxgl.GeoJSONSource | undefined
    source?.setData({
      type: 'FeatureCollection',
      features: paths
        .filter((path) => path.points.length > 1)
        .map((path) => ({
          type: 'Feature' as const,
          properties: {
            id: path.id,
            selected: path.id === selectedId,
            covered: path.is_covered === true,
            trees: path.is_tree_lined === true,
            stale: staleIds?.has(path.id) === true,
          },
          geometry: { type: 'LineString' as const, coordinates: path.points },
        })),
    })
  }, [ready, paths, selectedId, staleIds])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return

    const source = map.getSource('suggestions') as mapboxgl.GeoJSONSource | undefined
    source?.setData({
      type: 'FeatureCollection',
      features: suggestions.map((suggestion) => ({
        type: 'Feature' as const,
        properties: { id: suggestion.id, selected: suggestion.id === selectedSuggestionId },
        geometry: { type: 'LineString' as const, coordinates: suggestion.points },
      })),
    })
  }, [ready, suggestions, selectedSuggestionId])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return

    const source = map.getSource('loose') as mapboxgl.GeoJSONSource | undefined
    source?.setData({
      type: 'FeatureCollection',
      features: looseEnds.flatMap((end) => [
        {
          type: 'Feature' as const,
          properties: { key: end.key },
          geometry: { type: 'LineString' as const, coordinates: [end.from, end.to] },
        },
        {
          type: 'Feature' as const,
          properties: { key: end.key },
          geometry: { type: 'Point' as const, coordinates: end.from },
        },
      ]),
    })
  }, [ready, looseEnds])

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
                geometry: { type: 'LineString' as const, coordinates: draft },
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

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return

    const source = map.getSource('buildings') as mapboxgl.GeoJSONSource | undefined
    source?.setData({
      type: 'FeatureCollection',
      features: buildings.map((building) => ({
        type: 'Feature' as const,
        properties: { name: building.name },
        geometry: {
          type: 'Point' as const,
          coordinates: [building.longitude, building.latitude],
        },
      })),
    })
  }, [ready, buildings])

  const focusKey = focus?.key ?? null
  const focusRef = useRef(focus)
  focusRef.current = focus
  useEffect(() => {
    const map = mapRef.current
    const target = focusRef.current
    if (!map || !ready || !target || target.points.length === 0) return
    const bounds = new mapboxgl.LngLatBounds(target.points[0], target.points[0])
    for (const point of target.points) bounds.extend(point)
    map.fitBounds(bounds, { padding: 80, maxZoom: 19, duration: 600 })
  }, [ready, focusKey])

  return <div ref={containerRef} className="h-full w-full" />
}

/**
 * Minimal local shape rather than the GeoJSON namespace, which is not exposed
 * globally by mapbox-gl v3. setData only needs the collection to be
 * structurally valid.
 */
type FeatureCollection = {
  type: 'FeatureCollection'
  features: unknown[]
}

function emptyCollection(): FeatureCollection {
  return { type: 'FeatureCollection', features: [] }
}
