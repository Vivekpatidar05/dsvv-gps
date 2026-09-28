import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import * as Location from 'expo-location'
import * as Haptics from 'expo-haptics'
import type BottomSheet from '@gorhom/bottom-sheet'
import { Box, Compass, Expand, Layers, Locate, TriangleAlert } from 'lucide-react-native'
import { useRouter } from 'expo-router'
import Mapbox from '@/lib/mapbox'
import { usePlaces } from '@/hooks/usePlaces'
import { useCampusGraph } from '@/hooks/useCampusGraph'
import { useLineReveal } from '@/hooks/useLineReveal'
import { useBuildingOutlines } from '@/hooks/useCampusExtras'
import { findCampusRoute } from '@/lib/campus-graph'
import { env } from '@/lib/env'
import { distanceMetres, formatDistance } from '@/lib/geo'
import { fromLocal, makeProjection } from '@/lib/particle-filter'
import { shadowShapes, shapesFromOutlines } from '@/lib/shade'
import { sunPosition } from '@/lib/sun'
import { formatClock } from '@/lib/visit-planner'
import { fonts, radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { useI18n, useLocalised, type StrKey } from '@/lib/i18n'
import { useOffline } from '@/lib/net-status'
import type { Place, PlaceKind } from '@/lib/places'
import { PlaceMarker } from '@/components/PlaceMarker'
import { PlaceSheet } from '@/components/map/PlaceSheet'
import { deleteCampusPacks, hasCampusPacks } from '@/lib/offlineMap'
import { OfflineNotice } from '@/components/OfflineNotice'
import { FilterChips } from '@/components/ui/Chips'
import { SearchField } from '@/components/ui/SearchField'
import { GradientView } from '@/components/ui/Gradient'

/** Haridwar, used only if the campus centre is unset — see .env.example. */
const FALLBACK_CENTER: [number, number] = [78.1642, 29.9457]

type MapFilter = 'all' | PlaceKind | 'academic' | 'hostel' | 'temple'

/** Hours the 3D view can show shadows for, besides "now". */
const SHADOW_HOURS = [9, 12, 15, 18]
/** How often "now" shadows are redrawn. */
const SHADOW_TICK_MS = 4 * 60_000

const FILTER_KEYS: { value: MapFilter; labelKey: StrKey }[] = [
  { value: 'all', labelKey: 'catAll' },
  { value: 'academic', labelKey: 'catAcademic' },
  { value: 'hostel', labelKey: 'catHostel' },
  { value: 'temple', labelKey: 'catTemple' },
  { value: 'spot', labelKey: 'filterTourist' },
  { value: 'photo', labelKey: 'filterPhoto' },
]

export default function CampusMapScreen() {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const { t: tr } = useI18n()
  const localised = useLocalised()
  const offline = useOffline()
  const { places, loading, error, stale, cachedAt, reload } = usePlaces()
  const { graph } = useCampusGraph()
  const cameraRef = useRef<Mapbox.Camera>(null)
  const sheetRef = useRef<BottomSheet>(null)

  const [selected, setSelected] = useState<Place | null>(null)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<MapFilter>('all')
  const [here, setHere] = useState<Location.LocationObject | null>(null)
  const [locationGranted, setLocationGranted] = useState(false)
  const [mapFailed, setMapFailed] = useState(false)
  /** Set once the downloaded map has been cleared, so the pill can say so. */
  const [recovered, setRecovered] = useState(false)
  /** Bumped to remount the map view, forcing the style to load again. */
  const [mapKey, setMapKey] = useState(0)
  /** True once the map has actually painted a frame. */
  const [mapDrew, setMapDrew] = useState(false)
  /**
   * True once Mapbox has parsed the style document. Separating this from
   * "painted a frame" is what distinguishes the two ways a map goes blank:
   * a style that never loads means the token or the style URL is the problem,
   * whereas a style that loads but never paints means the tiles are not
   * arriving. Guessing between those two remotely is what cost a whole round
   * of fixes, so the map now states which one it is.
   */
  const [styleLoaded, setStyleLoaded] = useState(false)
  /** Set when My Location could not find the visitor, so the tap says so. */
  const [locateFailed, setLocateFailed] = useState(false)
  /** True while a fix is being sought, so the button shows it is working. */
  const [locating, setLocating] = useState(false)
  /**
   * Whether a map has been downloaded at all. The watchdog below only offers
   * to remove a download when there is one — on a slow connection a map can
   * legitimately take a while to paint, and telling someone to delete
   * something they never downloaded would be both wrong and destructive.
   */
  const [hasPack, setHasPack] = useState(false)

  useEffect(() => {
    let cancelled = false
    hasCampusPacks()
      .then((present) => {
        if (!cancelled) setHasPack(present)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [mapKey])
  // Satellite is not decoration here: DSVV's own footpaths are missing from
  // every vector basemap, so the aerial view is the only way to see where the
  // paths actually run.
  const [satellite, setSatellite] = useState(false)
  // True once the map has been rotated away from north — shows the reset.
  const [rotated, setRotated] = useState(false)
  /** The 3D campus: buildings raised to their heights, with their shadows. */
  const [threeD, setThreeD] = useState(false)
  /** The hour whose shadows are drawn; null for now. */
  const [shadowHour, setShadowHour] = useState<number | null>(null)
  const outlines = useBuildingOutlines()
  /**
   * The time "now" means, moved on every few minutes while the 3D view shows
   * it: this tab stays mounted all visit, and shadows worked out once would
   * still show the morning's in the afternoon. The sun moves about a degree
   * in SHADOW_TICK_MS.
   */
  const [shadowClock, setShadowClock] = useState(() => Date.now())
  useEffect(() => {
    if (!threeD || shadowHour !== null) return
    setShadowClock(Date.now())
    const timer = setInterval(() => setShadowClock(Date.now()), SHADOW_TICK_MS)
    return () => clearInterval(timer)
  }, [threeD, shadowHour])

  const hasCampusCentre = env.campus.lat !== 0 && env.campus.lng !== 0
  const center: [number, number] = hasCampusCentre
    ? [env.campus.lng, env.campus.lat]
    : FALLBACK_CENTER

  /**
   * The buildings as solids and the shadows they cast, for the 3D view.
   * Outlines are drawn or copied by staff on the dashboard and heights are
   * theirs or estimated from floor counts; nothing is drawn for a building
   * without one. The sun's position is computed on the phone.
   */
  const solids = useMemo(() => {
    if (!threeD || outlines.length === 0) return null
    const when = new Date(shadowClock)
    if (shadowHour !== null) when.setHours(shadowHour, 0, 0, 0)
    const sun = sunPosition(when, center[1], center[0])
    const projection = makeProjection(center[1], center[0])
    const shapes = shapesFromOutlines(outlines, projection)
    const shadows = shadowShapes(shapes, sun).map((polygon) =>
      polygon.map((ring) =>
        ring.map(([x, y]) => {
          const point = fromLocal(projection, x, y)
          return [point.longitude, point.latitude]
        }),
      ),
    )
    return {
      sunUp: sun.elevation > 0.5,
      estimated: outlines.some((outline) => outline.estimated),
      buildings: {
        type: 'FeatureCollection' as const,
        features: outlines.map((outline) => ({
          type: 'Feature' as const,
          properties: { height: outline.height },
          geometry: {
            type: 'Polygon' as const,
            coordinates: [[...outline.ring, outline.ring[0]]],
          },
        })),
      },
      shadows: {
        type: 'Feature' as const,
        properties: {},
        geometry: { type: 'MultiPolygon' as const, coordinates: shadows },
      },
    }
    // The centre never changes while the app runs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [threeD, outlines, shadowHour, shadowClock])

  const toggleThreeD = useCallback(() => {
    const next = !threeD
    setThreeD(next)
    cameraRef.current?.setCamera({ pitch: next ? 55 : 0, animationDuration: 700 })
  }, [threeD])

  useEffect(() => {
    let subscription: Location.LocationSubscription | null = null

    Location.requestForegroundPermissionsAsync()
      .then(async ({ status }) => {
        /*
         * Deliberately identical to the version that works in the field.
         *
         * Everything location-dependent hangs off this one subscription: the
         * blue dot, every distance, the nearby list, the route preview. It
         * has been broken twice by additions placed in front of it — an
         * awaited enableNetworkProviderAsync that never resolved, and a
         * replacement locator that behaved differently on real handsets. So
         * nothing is awaited before it and nothing is added to it. Anything
         * else that wants a position goes after this line, or elsewhere.
         */
        const granted = status === 'granted'
        setLocationGranted(granted)
        if (!granted) return
        subscription = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, distanceInterval: 10 },
          setHere,
        )
      })
      .catch(() => setLocationGranted(false))

    return () => subscription?.remove()
  }, [])

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase()

    return places.filter((place) => {
      if (filter === 'spot' && place.kind !== 'spot') return false
      if (filter === 'photo' && place.kind !== 'photo') return false
      if (
        (filter === 'academic' || filter === 'hostel' || filter === 'temple') &&
        place.category !== filter
      ) {
        return false
      }
      if (!term) return true
      return (
        place.name.toLowerCase().includes(term) ||
        (place.nameHi ?? '').toLowerCase().includes(term) ||
        place.altNames.some((alias) => alias.toLowerCase().includes(term)) ||
        (place.shortDesc ?? '').toLowerCase().includes(term) ||
        (place.shortDescHi ?? '').toLowerCase().includes(term) ||
        (place.category ?? '').toLowerCase().includes(term)
      )
    })
  }, [places, search, filter])

  /**
   * The walking route from the visitor to the selected pin, previewed before
   * they commit to navigating — the map answers "how would I get there?" the
   * moment the pin is tapped, which is what the big map apps taught everyone
   * to expect.
   *
   * The origin is read through a ref and the memo keyed on the selection, so
   * the preview is computed once per tap rather than re-planned on every GPS
   * fix while the sheet is open.
   *
   * `hasHere` is in the dependencies for one reason: tapping a pin before the
   * first fix arrives used to compute a null preview and then never
   * reconsider it, because neither the selection nor the graph had changed.
   * The route line and the walk-time chip stayed missing for as long as the
   * card was open, even once the position was known. This recomputes exactly
   * once, when location first becomes available — not on every fix after.
   */
  const hereRef = useRef(here)
  hereRef.current = here
  const hasHere = here !== null

  const preview = useMemo(() => {
    const origin = hereRef.current
    if (!selected || !hasHere || !origin || !graph) return null

    const route = findCampusRoute(graph, origin.coords, selected)
    if (!route) return null

    return {
      metres:
        route.metres +
        distanceMetres(origin.coords, {
          latitude: route.coordinates[0][1],
          longitude: route.coordinates[0][0],
        }) +
        distanceMetres(selected, {
          latitude: route.coordinates[route.coordinates.length - 1][1],
          longitude: route.coordinates[route.coordinates.length - 1][0],
        }),
      // Touch both endpoints: the graph route runs node to node, and a dashed
      // line that stops short of the pin reads as broken.
      coordinates: [
        [origin.coords.longitude, origin.coords.latitude] as [number, number],
        ...route.coordinates,
        [selected.longitude, selected.latitude] as [number, number],
      ],
    }
  }, [selected, graph, hasHere])

  const revealed = useLineReveal(preview?.coordinates ?? null)

  // Frame the selection: the whole route when one exists, otherwise the pin
  // lifted above the sheet.
  useEffect(() => {
    if (!selected) return

    if (preview && preview.coordinates.length > 1) {
      const lngs = preview.coordinates.map((position) => position[0])
      const lats = preview.coordinates.map((position) => position[1])
      cameraRef.current?.fitBounds(
        [Math.max(...lngs), Math.max(...lats)],
        [Math.min(...lngs), Math.min(...lats)],
        [110, 70, 380, 70],
        800,
      )
    } else {
      cameraRef.current?.setCamera({
        centerCoordinate: [selected.longitude, selected.latitude],
        zoomLevel: 17.6,
        padding: { paddingTop: 0, paddingLeft: 0, paddingRight: 0, paddingBottom: 320 },
        animationDuration: 700,
      })
    }
  }, [selected, preview])

  const selectPlace = useCallback((place: Place) => {
    Haptics.selectionAsync().catch(() => undefined)
    setSelected(place)
  }, [])

  /** Chosen from the search list: clear the query, fly there, open its card. */
  const goToPlace = useCallback(
    (place: Place) => {
      setSearch('')
      selectPlace(place)
    },
    [selectPlace],
  )

  const closeSheet = useCallback(() => {
    // close() runs the exit animation; onClose then clears the selection.
    sheetRef.current?.close()
  }, [])

  const goToMyLocation = useCallback(async () => {
    // Bounded, because getCurrentPositionAsync can hang forever on Android —
    // and a My Location button that silently never responds is worse than one
    // that admits it cannot find you.
    // The original call, unchanged — it is what works on these handsets.
    // The spinner and the message are additions around it, never in place
    // of it: if the fix arrives late, it is still honoured.
    setLocating(true)
    setLocateFailed(false)
    try {
      const position = here ?? (await Location.getCurrentPositionAsync({}))
      cameraRef.current?.setCamera({
        centerCoordinate: [position.coords.longitude, position.coords.latitude],
        zoomLevel: 17,
        animationDuration: 700,
      })
    } catch {
      setLocateFailed(true)
    } finally {
      setLocating(false)
    }
  }, [here])

  /**
   * A blank map that reports no error at all.
   *
   * A corrupt style pack does not fail loudly — the style resolves and then
   * paints nothing, so no error callback fires and the screen just sits
   * empty. Waiting for a painted frame is the only way to notice, so if none
   * arrives the recovery is offered anyway.
   */
  useEffect(() => {
    if (mapDrew || mapFailed || !hasPack) return
    // Twenty seconds, not ten. The offer this leads to deletes a download the
    // visitor deliberately made, so it must not appear merely because a cold
    // map took a while to paint on campus wifi.
    const timer = setTimeout(() => setMapFailed(true), 20000)
    return () => clearTimeout(timer)
  }, [mapDrew, mapFailed, hasPack, mapKey])

  /**
   * Clear a downloaded map that is stopping the live one from drawing, then
   * remount the map so it retries against the network.
   */
  const recoverMap = useCallback(async () => {
    await deleteCampusPacks()
    setRecovered(true)
    setMapFailed(false)
    setMapDrew(false)
    setMapKey((key) => key + 1)
  }, [])

  // Frame every pin at once — the way back after wandering off across the
  // river, and the first thing a newcomer wants: "show me all of it".
  const frameCampus = useCallback(() => {
    if (places.length === 0) return
    const lngs = places.map((place) => place.longitude)
    const lats = places.map((place) => place.latitude)
    cameraRef.current?.fitBounds(
      [Math.max(...lngs), Math.max(...lats)],
      [Math.min(...lngs), Math.min(...lats)],
      [140, 60, 120, 60],
      700,
    )
  }, [places])

  return (
    <View style={styles.screen}>
      <Mapbox.MapView
        key={mapKey}
        style={StyleSheet.absoluteFill}
        // Light basemap rather than the default streets style: the markers
        // are the information here, and a busy grey-and-yellow map competes
        // with them for attention.
        styleURL={
          satellite
            ? Mapbox.StyleURL.SatelliteStreet
            : t.mode === 'dark'
              ? Mapbox.StyleURL.Dark
              : Mapbox.StyleURL.Light
        }
        scaleBarEnabled={false}
        logoEnabled
        attributionEnabled
        onPress={closeSheet}
        // onMapLoadingError is the v10 event; onDidFailLoadingMap is kept
        // because it is what older SDK paths still emit, and neither is
        // guaranteed on its own.
        onMapLoadingError={() => setMapFailed(true)}
        onDidFailLoadingMap={() => setMapFailed(true)}
        onDidFinishLoadingStyle={() => setStyleLoaded(true)}
        onDidFinishRenderingMapFully={() => setMapDrew(true)}
        onCameraChanged={(state) => {
          const heading = ((state.properties.heading % 360) + 360) % 360
          const away = Math.min(heading, 360 - heading)
          // A boolean flip, not the raw heading: this fires on every frame of
          // every gesture, and the screen must not re-render along with it.
          setRotated((current) => (away > 5 ? true : current && away > 0.5))
        }}
      >
        <Mapbox.Camera
          ref={cameraRef}
          defaultSettings={{ centerCoordinate: center, zoomLevel: env.campus.zoom }}
        />

        {/* Compass mode: the dot grows a heading arrow and turns with the
            visitor, which is the difference between "you are here" and "you
            are facing the library". */}
        {locationGranted && (
          <Mapbox.UserLocation visible androidRenderMode="compass" showsUserHeadingIndicator />
        )}

        {solids && solids.sunUp && solids.shadows.geometry.coordinates.length > 0 && (
          <Mapbox.ShapeSource id="shadows" shape={solids.shadows}>
            <Mapbox.FillLayer
              id="shadows-fill"
              style={{ fillColor: '#10120E', fillOpacity: t.mode === 'dark' ? 0.4 : 0.24 }}
            />
          </Mapbox.ShapeSource>
        )}

        {solids && (
          <Mapbox.ShapeSource id="solids" shape={solids.buildings}>
            <Mapbox.FillExtrusionLayer
              id="solids-extrusion"
              minZoomLevel={0}
              maxZoomLevel={24}
              style={{
                fillExtrusionColor: t.mode === 'dark' ? '#8C7A5A' : '#C9B48A',
                fillExtrusionHeight: ['get', 'height'],
                fillExtrusionBase: 0,
                fillExtrusionOpacity: 0.88,
              }}
            />
          </Mapbox.ShapeSource>
        )}

        {revealed && revealed.length > 1 && (
          <Mapbox.ShapeSource
            id="route-preview"
            shape={{
              type: 'Feature',
              properties: {},
              geometry: { type: 'LineString', coordinates: revealed },
            }}
          >
            {/* Dotted, in the walking-directions grammar every map app uses. */}
            <Mapbox.LineLayer
              id="route-preview-line"
              style={{
                lineColor: t.colors.brand,
                lineWidth: 4.5,
                lineCap: 'round',
                lineJoin: 'round',
                lineDasharray: [0.1, 1.8],
              }}
            />
          </Mapbox.ShapeSource>
        )}

        {visible.map((place) => (
          <PlaceMarker
            key={place.id}
            place={place}
            selected={selected?.id === place.id}
            onPress={selectPlace}
          />
        ))}
      </Mapbox.MapView>

      <SafeAreaView style={styles.top} edges={['top']} pointerEvents="box-none">
        <SearchField
          value={search}
          onChange={setSearch}
          placeholder={tr('searchBuilding')}
        />
        <FilterChips
          options={FILTER_KEYS.map((entry) => ({ value: entry.value, label: tr(entry.labelKey) }))}
          value={filter}
          onChange={setFilter}
        />

        {/*
          Search used only to thin the pins out, which is no help at all when
          the building you typed is off the edge of the screen — the one case
          where someone searches a map. Matches are now listed, and choosing
          one flies the camera to it and opens its card.
        */}
        {search.trim().length > 0 && visible.length > 0 && (
          <View style={styles.results}>
            {visible.slice(0, 5).map((place) => (
              <Pressable
                key={place.id}
                style={({ pressed }) => [styles.result, pressed && styles.resultPressed]}
                onPress={() => goToPlace(place)}
                accessibilityRole="button"
              >
                <View
                  style={[
                    styles.resultDot,
                    { backgroundColor: t.categoryColor(place.category) },
                  ]}
                />
                <View style={styles.pillBody}>
                  <Text style={styles.resultName} numberOfLines={1}>
                    {localised(place.name, place.nameHi)}
                  </Text>
                  {here && (
                    <Text style={styles.resultMeta}>
                      {formatDistance(distanceMetres(here.coords, place))}
                    </Text>
                  )}
                </View>
              </Pressable>
            ))}
          </View>
        )}

        {/* Tappable: this is the one place a visitor who has just walked back
            into signal can ask for fresh data, now that the map's standing
            reload button is gone. */}
        {stale && (
          <Pressable style={styles.noticeWrap} onPress={reload} accessibilityRole="button">
            <OfflineNotice cachedAt={cachedAt} />
          </Pressable>
        )}

        {loading && places.length === 0 && (
          <View style={styles.pill}>
            <ActivityIndicator size="small" color={t.colors.brand} />
            <Text style={styles.pillText}>{tr('loadingCampus')}</Text>
          </View>
        )}

        {error && (
          <Pressable style={[styles.pill, styles.wide]} onPress={reload}>
            <TriangleAlert size={16} color={t.colors.danger} />
            <Text style={[styles.pillText, { color: t.colors.danger }]} numberOfLines={2}>
              {error} {tr('tapToRetry')}
            </Text>
          </Pressable>
        )}

        {/*
          A blank map is nearly always a downloaded pack that did not finish:
          the packs cover the very styles drawn here, so a partial one leaves
          the map with nothing to render. The recovery is one tap, and it
          belongs on this screen — a visitor staring at an empty map will not
          think to look for it under "Go offline".
        */}
        {mapFailed && (
          <Pressable
            style={[styles.pill, styles.wide]}
            onPress={recoverMap}
            accessibilityRole="button"
            accessibilityLabel={tr('removeDownloadedMap')}
          >
            <TriangleAlert size={16} color={t.colors.danger} />
            <View style={styles.pillBody}>
              <Text style={[styles.pillText, { color: t.colors.danger }]}>
                {recovered ? tr('downloadedMapRemoved') : tr('mapBlankTitle')}
              </Text>
              {!recovered && <Text style={styles.pillSub}>{tr('mapBlankBody')}</Text>}
              {/* Names which half failed, so a blank map can be diagnosed from
                  a photograph of the screen instead of by elimination. */}
              {/* Names which half failed, so a blank map can be diagnosed
                  from a photograph of the screen. No part of the access token
                  appears here — this can surface in front of an audience. */}
              <Text style={styles.pillDiag}>
                {styleLoaded ? 'style ok' : 'style failed'} ·{' '}
                {mapDrew ? 'drew' : 'no tiles'} · {hasPack ? 'pack saved' : 'no pack'} ·{' '}
                {env.mapbox.token ? 'key set' : 'key missing'}
              </Text>
            </View>
          </Pressable>
        )}

        {/* The downloaded map covers the plain styles only — satellite imagery
            is far heavier and is deliberately left online-only, so say so
            rather than leaving a visitor staring at empty tiles. */}
        {offline && satellite && (
          <View style={[styles.pill, styles.wide]}>
            <TriangleAlert size={16} color={t.colors.accent} />
            <Text style={styles.pillText}>{tr('satelliteNeedsNet')}</Text>
          </View>
        )}

        {locateFailed && (
          <Pressable
            style={[styles.pill, styles.wide]}
            onPress={() => setLocateFailed(false)}
          >
            <TriangleAlert size={16} color={t.colors.accent} />
            <Text style={styles.pillText}>{tr('noFixYet')}</Text>
          </Pressable>
        )}

        {!loading && !error && visible.length === 0 && places.length > 0 && (
          <View style={styles.pill}>
            <Text style={styles.pillText}>{tr('nothingMatchesFilter')}</Text>
          </View>
        )}
      </SafeAreaView>

      <View style={styles.bottom} pointerEvents="box-none">
        {!selected && threeD && (
          <View style={styles.shadowPanel}>
            <Text style={styles.shadowTitle}>
              {outlines.length === 0
                ? tr('noOutlines')
                : solids && !solids.sunUp
                  ? tr('sunDown')
                  : tr('shadowsAt', {
                      time:
                        shadowHour === null ? tr('shadowNow') : formatClock(shadowHour * 60),
                    })}
            </Text>
            {outlines.length > 0 && (
              <View style={styles.shadowChips}>
                {[null, ...SHADOW_HOURS].map((hour) => (
                  <Pressable
                    key={hour ?? 'now'}
                    onPress={() => setShadowHour(hour)}
                    style={[styles.shadowChip, shadowHour === hour && styles.shadowChipOn]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: shadowHour === hour }}
                  >
                    <Text
                      style={[styles.shadowChipText, shadowHour === hour && styles.shadowChipTextOn]}
                    >
                      {hour === null ? tr('shadowNow') : formatClock(hour * 60)}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
            {solids?.estimated && <Text style={styles.shadowNote}>{tr('heightsEstimated')}</Text>}
          </View>
        )}
        {!selected && (
          <View style={styles.controls}>
            <Pressable
              style={[styles.fab, threeD && styles.fabOn]}
              onPress={toggleThreeD}
              accessibilityLabel={threeD ? tr('map3dOff') : tr('map3dOn')}
              accessibilityState={{ selected: threeD }}
            >
              <Box size={19} color={threeD ? t.colors.accent : t.colors.brandDeep} />
            </Pressable>

            {rotated && (
              <Pressable
                style={styles.fab}
                onPress={() =>
                  cameraRef.current?.setCamera({ heading: 0, animationDuration: 400 })
                }
                accessibilityLabel="Point the map north"
              >
                <Compass size={19} color={t.colors.danger} />
              </Pressable>
            )}

            <Pressable
              style={styles.fab}
              onPress={frameCampus}
              accessibilityLabel={tr('wholeCampus')}
            >
              <Expand size={19} color={t.colors.brandDeep} />
            </Pressable>

            <Pressable
              style={[styles.fab, satellite && styles.fabOn]}
              onPress={() => setSatellite((on) => !on)}
              accessibilityLabel={satellite ? 'Switch to plain map' : 'Switch to satellite'}
              accessibilityState={{ selected: satellite }}
            >
              <Layers size={19} color={satellite ? t.colors.accent : t.colors.brandDeep} />
            </Pressable>

            {/* The one control a visitor reaches for while walking, so it is
                the only one painted in the brand gradient. */}
            <Pressable
              onPress={goToMyLocation}
              accessibilityLabel="My location"
              disabled={locating}
            >
              <GradientView colors={t.gradients.brand} style={styles.fabPrimary}>
                {/* A spinner while the fix is sought: this button used to
                    look inert for as long as it took, which is how it read
                    as broken. */}
                {locating ? (
                  <ActivityIndicator size="small" color={t.colors.onBrand} />
                ) : (
                  <Locate size={20} color={t.colors.onBrand} />
                )}
              </GradientView>
            </Pressable>
          </View>
        )}
      </View>

      {selected && (
        <PlaceSheet
          ref={sheetRef}
          place={selected}
          metres={here ? distanceMetres(here.coords, selected) : null}
          routeMetres={preview?.metres ?? null}
          onClose={() => setSelected(null)}
          onNavigate={() =>
            router.push({
              pathname: '/navigate',
              params: {
                name: selected.name,
                lat: String(selected.latitude),
                lng: String(selected.longitude),
                id: selected.id,
                kind: selected.kind,
              },
            })
          }
          onDetails={() => {
            if (!selected.slug) return
            router.push({
              pathname: selected.kind === 'building' ? '/building/[slug]' : '/spot/[slug]',
              params: { slug: selected.slug },
            })
          }}
        />
      )}
    </View>
  )
}

const makeStyles = (t: Theme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: t.colors.bg },
  top: { position: 'absolute', top: 0, left: 0, right: 0, paddingTop: spacing.sm },
  noticeWrap: { paddingHorizontal: spacing.lg, marginTop: spacing.xs },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  controls: {
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
  fab: {
    width: 46,
    height: 46,
    borderRadius: radius.md,
    backgroundColor: t.colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...t.shadow.soft,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    alignSelf: 'flex-start',
    marginTop: spacing.xs,
    marginHorizontal: spacing.lg,
    backgroundColor: t.colors.surface,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
    ...t.shadow.soft,
  },
  fabOn: { backgroundColor: t.colors.accentSoft },
  fabPrimary: {
    width: 52,
    height: 52,
    borderRadius: radius.lg,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    ...t.shadow.lift,
  },
  wide: { alignSelf: 'stretch' },
  shadowPanel: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: t.colors.surface,
    gap: spacing.sm,
    ...t.shadow.soft,
  },
  shadowTitle: { fontFamily: fonts.bodySemi, fontSize: 13, color: t.colors.text },
  shadowChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  shadowChip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: t.colors.border,
    paddingHorizontal: spacing.md,
    height: 32,
    justifyContent: 'center',
  },
  shadowChipOn: { backgroundColor: t.colors.brand, borderColor: t.colors.brand },
  shadowChipText: { fontFamily: fonts.bodyMedium, fontSize: 12.5, color: t.colors.text },
  shadowChipTextOn: { color: t.colors.onBrand },
  shadowNote: { fontFamily: fonts.body, fontSize: 11.5, color: t.colors.textMuted },
  pillBody: { flex: 1 },
  pillText: { flex: 1, fontFamily: fonts.body, fontSize: 13, color: t.colors.textMuted },
  pillSub: {
    fontFamily: fonts.body,
    fontSize: 11.5,
    lineHeight: 16,
    color: t.colors.textMuted,
    marginTop: 1,
  },
  pillDiag: {
    fontFamily: fonts.body,
    fontSize: 10.5,
    color: t.colors.textSubtle,
    marginTop: 3,
  },
  results: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.xs,
    backgroundColor: t.colors.surface,
    borderRadius: radius.lg,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: t.colors.border,
    ...t.shadow.lift,
  },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: t.colors.border,
  },
  resultPressed: { backgroundColor: t.colors.surfaceAlt },
  resultDot: { width: 9, height: 9, borderRadius: 5 },
  resultName: { fontFamily: fonts.bodySemi, fontSize: 14, color: t.colors.text },
  resultMeta: { fontFamily: fonts.body, fontSize: 11.5, color: t.colors.textMuted, marginTop: 1 },
})
