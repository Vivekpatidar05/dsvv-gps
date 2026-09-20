import { useEffect, useRef } from 'react'
import mapboxgl from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import { env } from '@/lib/env'
import type { CampusPath, PathPoints } from '@/types/database'

interface PathMapProps {
  paths: CampusPath[]
  /** The line currently being drawn, if any. */
  draft: PathPoints
  selectedId: string | null
  drawing: boolean
  onMapClick: (point: [number, number]) => void
  onSelectPath: (id: string) => void
  buildings: { id: string; name: string; latitude: number; longitude: number }[]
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
 */
export function PathMap({
  paths,
  draft,
  selectedId,
  drawing,
  onMapClick,
  onSelectPath,
  buildings,
}: PathMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<mapboxgl.Map | null>(null)
  const readyRef = useRef(false)

  // Handlers live in refs so the map's listeners, bound once, always call the
  // current versions without rebinding.
  const clickRef = useRef(onMapClick)
  clickRef.current = onMapClick
  const selectRef = useRef(onSelectPath)
  selectRef.current = onSelectPath
  const drawingRef = useRef(drawing)
  drawingRef.current = drawing

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    mapboxgl.accessToken = env.mapbox.token
    const hasCentre = env.campus.lat !== 0 && env.campus.lng !== 0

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
          'line-color': ['case', ['get', 'selected'], '#9C5416', '#8C682C'],
          'line-width': ['case', ['get', 'selected'], 6, 4],
          'line-opacity': 0.95,
        },
      })

      map.addSource('draft', { type: 'geojson', data: emptyCollection() })
      map.addLayer({
        id: 'draft-line',
        type: 'line',
        source: 'draft',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#9C5416', 'line-width': 4, 'line-dasharray': [2, 1.5] },
      })
      map.addLayer({
        id: 'draft-points',
        type: 'circle',
        source: 'draft',
        filter: ['==', '$type', 'Point'],
        paint: {
          'circle-radius': 5,
          'circle-color': '#FFFFFF',
          'circle-stroke-color': '#9C5416',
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
          'circle-color': '#0F7A5F',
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
          'text-halo-color': '#282D24',
          'text-halo-width': 1.5,
        },
      })

      readyRef.current = true
    })

    map.on('click', (event) => {
      // Clicking an existing line selects it, unless a new one is being drawn.
      if (!drawingRef.current) {
        const hits = map.queryRenderedFeatures(event.point, { layers: ['paths-line'] })
        // Feature properties are untyped at runtime; narrow rather than assume.
        const id = (hits[0] as unknown as { properties?: Record<string, unknown> } | undefined)
          ?.properties?.id
        if (typeof id === 'string') {
          selectRef.current(id)
          return
        }
      }
      clickRef.current([event.lngLat.lng, event.lngLat.lat])
    })

    map.on('mouseenter', 'paths-line', () => {
      if (!drawingRef.current) map.getCanvas().style.cursor = 'pointer'
    })
    map.on('mouseleave', 'paths-line', () => {
      map.getCanvas().style.cursor = drawingRef.current ? 'crosshair' : ''
    })

    mapRef.current = map
    return () => {
      map.remove()
      mapRef.current = null
      readyRef.current = false
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    map.getCanvas().style.cursor = drawing ? 'crosshair' : ''
  }, [drawing])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !readyRef.current) return

    const source = map.getSource('paths') as mapboxgl.GeoJSONSource | undefined
    source?.setData({
      type: 'FeatureCollection',
      features: paths
        .filter((path) => path.points.length > 1)
        .map((path) => ({
          type: 'Feature' as const,
          properties: { id: path.id, selected: path.id === selectedId },
          geometry: { type: 'LineString' as const, coordinates: path.points },
        })),
    })
  }, [paths, selectedId])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !readyRef.current) return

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
  }, [draft])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !readyRef.current) return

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
  }, [buildings])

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
