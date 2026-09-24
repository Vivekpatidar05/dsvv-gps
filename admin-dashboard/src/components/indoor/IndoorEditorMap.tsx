import { useEffect, useRef, useState } from 'react'
import mapboxgl from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import { env } from '@/lib/env'
import { resolveCssColor } from '@/lib/colors'
import { cornersOf, withTopRightAt, type Placement } from '@/lib/plan-placement'
import type { LngLat } from '@/lib/geo'
import type { IndoorPlaceKind, PathPoints } from '@/types/database'

export type EditorMode = 'idle' | 'corridor' | 'place'

export interface MapPlace {
  id: string
  kind: IndoorPlaceKind
  label: string
  lngLat: LngLat
  hidden: boolean
}

export interface MapCorridor {
  id: string
  points: PathPoints
  accessible: boolean
}

interface IndoorEditorMapProps {
  centre: LngLat
  outline: LngLat[] | null
  plan: { url: string; placement: Placement } | null
  planOpacity: number
  /** Handles to move, turn and resize the plan. */
  aligning: boolean
  onPlacementChange: (placement: Placement) => void
  corridors: MapCorridor[]
  selectedCorridorId: string | null
  onSelectCorridor: (id: string) => void
  places: MapPlace[]
  selectedPlaceId: string | null
  onSelectPlace: (id: string) => void
  mode: EditorMode
  /** The corridor being drawn. */
  draft: PathPoints
  /** Where a new place will go. */
  pending: LngLat | null
  onMapClick: (lngLat: LngLat) => void
  focus: { key: string; points: LngLat[] } | null
}

const PLACE_GROUP: Record<IndoorPlaceKind, 'door' | 'connector' | 'amenity' | 'room'> = {
  entrance: 'door',
  stairs: 'connector',
  lift: 'connector',
  ramp: 'connector',
  toilet: 'amenity',
  water: 'amenity',
  room: 'room',
  office: 'room',
  lab: 'room',
  classroom: 'room',
  hall: 'room',
  library: 'room',
}

/**
 * The indoor map editor's map: satellite imagery with the floor plan laid
 * over it, and the floor's corridors and places on top.
 *
 * Created once; everything on it is updated in place, so the view stays put
 * while someone works through a building room by room.
 */
export function IndoorEditorMap(props: IndoorEditorMapProps) {
  const {
    centre,
    outline,
    plan,
    planOpacity,
    aligning,
    corridors,
    selectedCorridorId,
    places,
    selectedPlaceId,
    mode,
    draft,
    pending,
    focus,
  } = props
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<mapboxgl.Map | null>(null)
  const [ready, setReady] = useState(false)
  const handlers = useRef(props)
  handlers.current = props
  const planUrlRef = useRef<string | null>(null)
  const centreRef = useRef(centre)

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return
    mapboxgl.accessToken = env.mapbox.token
    const colour = {
      corridor: resolveCssColor('var(--color-brand-2)'),
      steps: resolveCssColor('var(--color-clay)'),
      selected: resolveCssColor('var(--color-accent)'),
      door: resolveCssColor('var(--color-teal)'),
      connector: resolveCssColor('var(--color-sky)'),
      amenity: resolveCssColor('var(--color-leaf)'),
      room: resolveCssColor('var(--color-accent)'),
      pending: resolveCssColor('var(--color-hostel)'),
      ink: resolveCssColor('var(--color-ink)'),
      muted: resolveCssColor('var(--color-muted)'),
    }

    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: 'mapbox://styles/mapbox/satellite-streets-v12',
      center: centreRef.current,
      zoom: 19,
      maxZoom: 22,
    })
    map.addControl(new mapboxgl.NavigationControl({ showCompass: true }), 'top-right')
    map.addControl(new mapboxgl.ScaleControl({ unit: 'metric' }), 'bottom-left')

    map.on('load', () => {
      map.addSource('outline', { type: 'geojson', data: emptyCollection() })
      map.addLayer({
        id: 'outline-line',
        type: 'line',
        source: 'outline',
        paint: { 'line-color': '#FFFFFF', 'line-width': 1.5, 'line-dasharray': [2, 2], 'line-opacity': 0.8 },
      })

      map.addSource('corridors', { type: 'geojson', data: emptyCollection() })
      map.addLayer({
        id: 'corridors-line',
        type: 'line',
        source: 'corridors',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': [
            'case',
            ['get', 'selected'],
            colour.selected,
            ['get', 'accessible'],
            colour.corridor,
            colour.steps,
          ],
          'line-width': ['case', ['get', 'selected'], 7, 5],
          'line-opacity': 0.9,
        },
      })

      map.addSource('draft', { type: 'geojson', data: emptyCollection() })
      map.addLayer({
        id: 'draft-line',
        type: 'line',
        source: 'draft',
        filter: ['==', '$type', 'LineString'],
        paint: { 'line-color': colour.selected, 'line-width': 4, 'line-dasharray': [2, 1.5] },
      })
      map.addLayer({
        id: 'draft-points',
        type: 'circle',
        source: 'draft',
        filter: ['==', '$type', 'Point'],
        paint: {
          'circle-radius': 4.5,
          'circle-color': '#FFFFFF',
          'circle-stroke-color': colour.selected,
          'circle-stroke-width': 2,
        },
      })

      map.addSource('places', { type: 'geojson', data: emptyCollection() })
      map.addLayer({
        id: 'places-circle',
        type: 'circle',
        source: 'places',
        paint: {
          'circle-radius': ['case', ['get', 'selected'], 9, 7],
          'circle-color': [
            'case',
            ['get', 'hidden'],
            colour.muted,
            [
              'match',
              ['get', 'group'],
              'door',
              colour.door,
              'connector',
              colour.connector,
              'amenity',
              colour.amenity,
              colour.room,
            ],
          ],
          'circle-stroke-color': '#FFFFFF',
          'circle-stroke-width': ['case', ['get', 'selected'], 3, 2],
        },
      })
      map.addLayer({
        id: 'places-label',
        type: 'symbol',
        source: 'places',
        layout: {
          'text-field': ['get', 'label'],
          'text-size': 11,
          'text-offset': [0, 1.3],
          'text-anchor': 'top',
          'text-allow-overlap': false,
        },
        paint: { 'text-color': '#FFFFFF', 'text-halo-color': colour.ink, 'text-halo-width': 1.5 },
      })

      map.addSource('pending', { type: 'geojson', data: emptyCollection() })
      map.addLayer({
        id: 'pending',
        type: 'circle',
        source: 'pending',
        paint: {
          'circle-radius': 8,
          'circle-color': colour.pending,
          'circle-stroke-color': '#FFFFFF',
          'circle-stroke-width': 3,
        },
      })
      setReady(true)
    })

    map.on('click', (event) => {
      const current = handlers.current
      const lngLat: LngLat = [event.lngLat.lng, event.lngLat.lat]
      if (current.aligning) return
      if (current.mode !== 'idle') {
        current.onMapClick(lngLat)
        return
      }
      const hits = map.queryRenderedFeatures(event.point, { layers: ['places-circle', 'corridors-line'] })
      for (const hit of hits as unknown as { layer?: { id?: string }; properties?: Record<string, unknown> }[]) {
        const id = hit.properties?.id
        if (typeof id !== 'string') continue
        if (hit.layer?.id === 'places-circle') current.onSelectPlace(id)
        else current.onSelectCorridor(id)
        return
      }
    })
    for (const layer of ['places-circle', 'corridors-line']) {
      map.on('mouseenter', layer, () => {
        if (handlers.current.mode === 'idle' && !handlers.current.aligning) map.getCanvas().style.cursor = 'pointer'
      })
      map.on('mouseleave', layer, () => {
        map.getCanvas().style.cursor = handlers.current.mode === 'idle' ? '' : 'crosshair'
      })
    }

    mapRef.current = map
    return () => {
      map.remove()
      mapRef.current = null
      planUrlRef.current = null
      setReady(false)
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    map.getCanvas().style.cursor = mode === 'idle' ? '' : 'crosshair'
    if (mode === 'corridor') map.doubleClickZoom.disable()
    else map.doubleClickZoom.enable()
  }, [ready, mode])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    ;(map.getSource('outline') as mapboxgl.GeoJSONSource | undefined)?.setData(
      outline && outline.length >= 3
        ? {
            type: 'Feature',
            properties: {},
            geometry: { type: 'LineString', coordinates: [...outline, outline[0]] },
          }
        : emptyCollection(),
    )
  }, [ready, outline])

  // The plan image: added, replaced, moved or removed as it changes.
  const planUrl = plan?.url ?? null
  const planCorners = plan ? cornersOf(plan.placement) : null
  const cornersKey = planCorners ? JSON.stringify(planCorners) : ''
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const source = map.getSource('plan') as mapboxgl.ImageSource | undefined
    if (!planUrl || !planCorners) {
      if (map.getLayer('plan')) map.removeLayer('plan')
      if (source) map.removeSource('plan')
      planUrlRef.current = null
      return
    }
    if (!source) {
      map.addSource('plan', { type: 'image', url: planUrl, coordinates: planCorners })
      map.addLayer(
        { id: 'plan', type: 'raster', source: 'plan', paint: { 'raster-opacity': planOpacity, 'raster-fade-duration': 0 } },
        'corridors-line',
      )
    } else if (planUrlRef.current !== planUrl) {
      source.updateImage({ url: planUrl, coordinates: planCorners })
    } else {
      source.setCoordinates(planCorners)
    }
    planUrlRef.current = planUrl
    // cornersKey stands for planCorners, which is a new array every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, planUrl, cornersKey])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready || !map.getLayer('plan')) return
    map.setPaintProperty('plan', 'raster-opacity', planOpacity)
  }, [ready, planOpacity, planUrl])

  // Handles for placing the plan: the middle moves it, the top-right corner
  // turns and resizes it about the middle.
  const aligningPlacement = aligning && plan ? plan.placement : null
  const placementRef = useRef(aligningPlacement)
  placementRef.current = aligningPlacement
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready || !aligning || !placementRef.current) return
    const make = (className: string, label: string) => {
      const element = document.createElement('div')
      element.className = className
      element.setAttribute('aria-label', label)
      element.title = label
      return element
    }
    const start = placementRef.current
    const middle = new mapboxgl.Marker({
      element: make('size-5 cursor-move rounded-full border-[3px] border-white bg-brand shadow-lift', 'Drag to move the plan'),
      draggable: true,
    })
      .setLngLat(start.centre)
      .addTo(map)
    const corner = new mapboxgl.Marker({
      element: make('size-5 cursor-grab rounded-md border-[3px] border-white bg-hostel shadow-lift', 'Drag to turn and resize the plan'),
      draggable: true,
    })
      .setLngLat(cornersOf(start)[1])
      .addTo(map)

    middle.on('drag', () => {
      const current = placementRef.current
      if (!current) return
      const { lng, lat } = middle.getLngLat()
      const next = { ...current, centre: [lng, lat] as LngLat }
      corner.setLngLat(cornersOf(next)[1])
      handlers.current.onPlacementChange(next)
    })
    corner.on('drag', () => {
      const current = placementRef.current
      if (!current) return
      const { lng, lat } = corner.getLngLat()
      handlers.current.onPlacementChange(withTopRightAt(current, [lng, lat]))
    })
    corner.on('dragend', () => {
      const current = placementRef.current
      if (current) corner.setLngLat(cornersOf(current)[1])
    })
    return () => {
      middle.remove()
      corner.remove()
    }
  }, [ready, aligning])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    ;(map.getSource('corridors') as mapboxgl.GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: corridors
        .filter((corridor) => corridor.points.length > 1)
        .map((corridor) => ({
          type: 'Feature' as const,
          properties: {
            id: corridor.id,
            accessible: corridor.accessible,
            selected: corridor.id === selectedCorridorId,
          },
          geometry: { type: 'LineString' as const, coordinates: corridor.points },
        })),
    })
  }, [ready, corridors, selectedCorridorId])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    ;(map.getSource('draft') as mapboxgl.GeoJSONSource | undefined)?.setData({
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
    ;(map.getSource('places') as mapboxgl.GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: places.map((place) => ({
        type: 'Feature' as const,
        properties: {
          id: place.id,
          label: place.label,
          group: PLACE_GROUP[place.kind],
          hidden: place.hidden,
          selected: place.id === selectedPlaceId,
        },
        geometry: { type: 'Point' as const, coordinates: place.lngLat },
      })),
    })
  }, [ready, places, selectedPlaceId])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    ;(map.getSource('pending') as mapboxgl.GeoJSONSource | undefined)?.setData(
      pending
        ? { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: pending } }
        : emptyCollection(),
    )
  }, [ready, pending])

  const focusKey = focus?.key ?? null
  const focusRef = useRef(focus)
  focusRef.current = focus
  useEffect(() => {
    const map = mapRef.current
    const target = focusRef.current
    if (!map || !ready || !target || target.points.length === 0) return
    if (target.points.length === 1) {
      map.easeTo({ center: target.points[0], zoom: Math.max(map.getZoom(), 20), duration: 500 })
      return
    }
    const bounds = new mapboxgl.LngLatBounds(target.points[0], target.points[0])
    for (const point of target.points) bounds.extend(point)
    map.fitBounds(bounds, { padding: 60, maxZoom: 21, duration: 500 })
  }, [ready, focusKey])

  return <div ref={containerRef} className="h-full w-full" />
}

type FeatureCollection = { type: 'FeatureCollection'; features: unknown[] }

function emptyCollection(): FeatureCollection {
  return { type: 'FeatureCollection', features: [] }
}
