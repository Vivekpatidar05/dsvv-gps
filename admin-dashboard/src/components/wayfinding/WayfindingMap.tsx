import { useEffect, useRef, useState } from 'react'
import mapboxgl from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import { env } from '@/lib/env'
import { resolveCssColor } from '@/lib/colors'
import type { LngLat } from '@/lib/geo'
import type { Junction } from '@/lib/wayfinding-analysis'
import type { EventPoint } from '@/lib/wayfinding'
import type { PathPoints } from '@/types/database'

interface WayfindingMapProps {
  paths: PathPoints[]
  junctions: Junction[]
  selectedKey: string | null
  onSelect: (key: string) => void
  help: EventPoint[]
  reroutes: EventPoint[]
  signs: { id: string; position: LngLat }[]
  focus: { key: string; position: LngLat } | null
}

/**
 * The campus paths with what the navigation screen saw on them: a circle per
 * junction — bigger for more walks, redder for more wrong turns, ringed when
 * flagged — a heat haze where the Help screen was opened, and the signs put up.
 */
export function WayfindingMap({
  paths,
  junctions,
  selectedKey,
  onSelect,
  help,
  reroutes,
  signs,
  focus,
}: WayfindingMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<mapboxgl.Map | null>(null)
  const [ready, setReady] = useState(false)
  const selectRef = useRef(onSelect)
  selectRef.current = onSelect

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return
    mapboxgl.accessToken = env.mapbox.token
    const hasCentre = env.campus.lat !== 0 && env.campus.lng !== 0
    const colour = {
      good: resolveCssColor('var(--color-leaf)'),
      middling: resolveCssColor('var(--color-hostel)'),
      bad: resolveCssColor('var(--color-clay)'),
      sky: resolveCssColor('var(--color-sky)'),
      sign: resolveCssColor('var(--color-teal)'),
      ink: resolveCssColor('var(--color-ink)'),
    }

    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: 'mapbox://styles/mapbox/satellite-streets-v12',
      center: hasCentre ? [env.campus.lng, env.campus.lat] : [78.1642, 29.9457],
      zoom: hasCentre ? 16.5 : 15,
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
        paint: { 'line-color': '#FFFFFF', 'line-width': 2, 'line-opacity': 0.55 },
      })

      map.addSource('help', { type: 'geojson', data: emptyCollection() })
      map.addLayer({
        id: 'help-heat',
        type: 'heatmap',
        source: 'help',
        paint: {
          'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 14, 12, 19, 45],
          'heatmap-intensity': 0.8,
          'heatmap-opacity': 0.75,
          'heatmap-color': [
            'interpolate',
            ['linear'],
            ['heatmap-density'],
            0,
            'rgba(0,0,0,0)',
            0.3,
            colour.middling,
            1,
            colour.bad,
          ],
        },
      })

      map.addSource('reroutes', { type: 'geojson', data: emptyCollection() })
      map.addLayer({
        id: 'reroutes-dot',
        type: 'circle',
        source: 'reroutes',
        paint: {
          'circle-radius': 3.5,
          'circle-color': colour.sky,
          'circle-stroke-color': '#FFFFFF',
          'circle-stroke-width': 1,
          'circle-opacity': 0.85,
        },
      })

      map.addSource('junctions', { type: 'geojson', data: emptyCollection() })
      map.addLayer({
        id: 'junctions-ring',
        type: 'circle',
        source: 'junctions',
        filter: ['==', ['get', 'flagged'], true],
        paint: {
          'circle-radius': ['+', ['get', 'radius'], 5],
          'circle-color': 'rgba(0,0,0,0)',
          'circle-stroke-color': colour.bad,
          'circle-stroke-width': 2.5,
        },
      })
      map.addLayer({
        id: 'junctions-circle',
        type: 'circle',
        source: 'junctions',
        paint: {
          'circle-radius': ['get', 'radius'],
          'circle-color': [
            'interpolate',
            ['linear'],
            ['get', 'rate'],
            0,
            colour.good,
            0.15,
            colour.middling,
            0.3,
            colour.bad,
          ],
          'circle-stroke-color': ['case', ['get', 'selected'], colour.ink, '#FFFFFF'],
          'circle-stroke-width': ['case', ['get', 'selected'], 3, 1.5],
        },
      })

      map.addSource('signs', { type: 'geojson', data: emptyCollection() })
      map.addLayer({
        id: 'signs',
        type: 'symbol',
        source: 'signs',
        layout: { 'text-field': '▲ sign', 'text-size': 11, 'text-offset': [0, -1.4], 'text-allow-overlap': true },
        paint: { 'text-color': '#FFFFFF', 'text-halo-color': colour.sign, 'text-halo-width': 2 },
      })

      setReady(true)
    })

    map.on('click', 'junctions-circle', (event) => {
      const key = (event.features?.[0] as unknown as { properties?: { key?: unknown } } | undefined)?.properties?.key
      if (typeof key === 'string') selectRef.current(key)
    })
    map.on('mouseenter', 'junctions-circle', () => {
      map.getCanvas().style.cursor = 'pointer'
    })
    map.on('mouseleave', 'junctions-circle', () => {
      map.getCanvas().style.cursor = ''
    })

    mapRef.current = map
    return () => {
      map.remove()
      mapRef.current = null
      setReady(false)
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    ;(map.getSource('paths') as mapboxgl.GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: paths
        .filter((points) => points.length > 1)
        .map((points) => ({
          type: 'Feature' as const,
          properties: {},
          geometry: { type: 'LineString' as const, coordinates: points },
        })),
    })
  }, [ready, paths])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const busiest = Math.max(1, ...junctions.map((junction) => junction.passes))
    ;(map.getSource('junctions') as mapboxgl.GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: junctions.map((junction) => ({
        type: 'Feature' as const,
        properties: {
          key: junction.key,
          rate: junction.interval.rate,
          // Area, not radius, in proportion to walks: 5 px to 16 px.
          radius: 5 + 11 * Math.sqrt(junction.passes / busiest),
          flagged: junction.flagged,
          selected: junction.key === selectedKey,
        },
        geometry: { type: 'Point' as const, coordinates: junction.position },
      })),
    })
  }, [ready, junctions, selectedKey])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const toCollection = (points: EventPoint[]) => ({
      type: 'FeatureCollection' as const,
      features: points.map((point) => ({
        type: 'Feature' as const,
        properties: {},
        geometry: { type: 'Point' as const, coordinates: [point.longitude, point.latitude] },
      })),
    })
    ;(map.getSource('help') as mapboxgl.GeoJSONSource | undefined)?.setData(toCollection(help))
    ;(map.getSource('reroutes') as mapboxgl.GeoJSONSource | undefined)?.setData(toCollection(reroutes))
  }, [ready, help, reroutes])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    ;(map.getSource('signs') as mapboxgl.GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: signs.map((sign) => ({
        type: 'Feature' as const,
        properties: { id: sign.id },
        geometry: { type: 'Point' as const, coordinates: sign.position },
      })),
    })
  }, [ready, signs])

  const focusKey = focus?.key ?? null
  const focusRef = useRef(focus)
  focusRef.current = focus
  useEffect(() => {
    const map = mapRef.current
    const target = focusRef.current
    if (!map || !ready || !target) return
    map.easeTo({ center: target.position, zoom: Math.max(map.getZoom(), 18.5), duration: 500 })
  }, [ready, focusKey])

  return <div ref={containerRef} className="h-full w-full" />
}

type FeatureCollection = { type: 'FeatureCollection'; features: unknown[] }

function emptyCollection(): FeatureCollection {
  return { type: 'FeatureCollection', features: [] }
}
