import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import * as Location from 'expo-location'
import { Layers, Locate, RefreshCw, TriangleAlert } from 'lucide-react-native'
import Mapbox from '@/lib/mapbox'
import { usePlaces } from '@/hooks/usePlaces'
import { env } from '@/lib/env'
import { distanceMetres } from '@/lib/geo'
import { fonts, radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import type { Place, PlaceKind } from '@/lib/places'
import { PlaceMarker } from '@/components/PlaceMarker'
import { PlaceCard } from '@/components/PlaceCard'
import { OfflineNotice } from '@/components/OfflineNotice'
import { FilterChips } from '@/components/ui/Chips'
import { SearchField } from '@/components/ui/SearchField'
import { SlideUp } from '@/components/ui/Motion'
import { GradientView } from '@/components/ui/Gradient'

/** Haridwar, used only if the campus centre is unset — see .env.example. */
const FALLBACK_CENTER: [number, number] = [78.1642, 29.9457]

type MapFilter = 'all' | PlaceKind | 'academic' | 'hostel' | 'temple'

const FILTERS: { value: MapFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'academic', label: 'Academic' },
  { value: 'hostel', label: 'Hostel' },
  { value: 'temple', label: 'Temple' },
  { value: 'spot', label: 'Tourist' },
  { value: 'photo', label: 'Photo' },
]

export default function CampusMapScreen() {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { places, loading, error, stale, cachedAt, reload } = usePlaces()
  const cameraRef = useRef<Mapbox.Camera>(null)

  const [selected, setSelected] = useState<Place | null>(null)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<MapFilter>('all')
  const [here, setHere] = useState<Location.LocationObject | null>(null)
  const [locationGranted, setLocationGranted] = useState(false)
  const [mapFailed, setMapFailed] = useState(false)
  // Satellite is not decoration here: DSVV's own footpaths are missing from
  // every vector basemap, so the aerial view is the only way to see where the
  // paths actually run.
  const [satellite, setSatellite] = useState(false)

  const hasCampusCentre = env.campus.lat !== 0 && env.campus.lng !== 0
  const center: [number, number] = hasCampusCentre
    ? [env.campus.lng, env.campus.lat]
    : FALLBACK_CENTER

  useEffect(() => {
    let subscription: Location.LocationSubscription | null = null

    Location.requestForegroundPermissionsAsync()
      .then(async ({ status }) => {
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
        (place.shortDesc ?? '').toLowerCase().includes(term) ||
        (place.category ?? '').toLowerCase().includes(term)
      )
    })
  }, [places, search, filter])

  const flyTo = useCallback((place: Place) => {
    cameraRef.current?.setCamera({
      centerCoordinate: [place.longitude, place.latitude],
      zoomLevel: 18,
      animationDuration: 700,
    })
  }, [])

  const selectPlace = useCallback(
    (place: Place) => {
      setSelected(place)
      flyTo(place)
    },
    [flyTo],
  )

  const goToMyLocation = useCallback(async () => {
    try {
      const position = here ?? (await Location.getCurrentPositionAsync({}))
      cameraRef.current?.setCamera({
        centerCoordinate: [position.coords.longitude, position.coords.latitude],
        zoomLevel: 17,
        animationDuration: 700,
      })
    } catch {
      // Indoors or location off — leave the camera rather than jumping
      // somewhere misleading.
    }
  }, [here])

  return (
    <View style={styles.screen}>
      <Mapbox.MapView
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
        onPress={() => setSelected(null)}
        onDidFailLoadingMap={() => setMapFailed(true)}
      >
        <Mapbox.Camera
          ref={cameraRef}
          defaultSettings={{ centerCoordinate: center, zoomLevel: env.campus.zoom }}
        />

        {locationGranted && <Mapbox.UserLocation visible androidRenderMode="normal" />}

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
          placeholder="Search any building…"
        />
        <FilterChips options={FILTERS} value={filter} onChange={setFilter} />

        {stale && (
          <View style={styles.noticeWrap}>
            <OfflineNotice cachedAt={cachedAt} />
          </View>
        )}

        {loading && places.length === 0 && (
          <View style={styles.pill}>
            <ActivityIndicator size="small" color={t.colors.brand} />
            <Text style={styles.pillText}>Loading campus…</Text>
          </View>
        )}

        {error && (
          <Pressable style={[styles.pill, styles.wide]} onPress={reload}>
            <TriangleAlert size={16} color={t.colors.danger} />
            <Text style={[styles.pillText, { color: t.colors.danger }]} numberOfLines={2}>
              {error} Tap to retry.
            </Text>
          </Pressable>
        )}

        {mapFailed && (
          <View style={[styles.pill, styles.wide]}>
            <TriangleAlert size={16} color={t.colors.danger} />
            <Text style={[styles.pillText, { color: t.colors.danger }]}>
              Map tiles failed to load — check EXPO_PUBLIC_MAPBOX_TOKEN.
            </Text>
          </View>
        )}

        {!loading && !error && visible.length === 0 && places.length > 0 && (
          <View style={styles.pill}>
            <Text style={styles.pillText}>Nothing matches that filter.</Text>
          </View>
        )}
      </SafeAreaView>

      <View style={styles.bottom} pointerEvents="box-none">
        {!selected && (
          <View style={styles.controls}>
            <Pressable style={styles.fab} onPress={reload} accessibilityLabel="Reload">
              <RefreshCw size={19} color={t.colors.brand} />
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
            <Pressable onPress={goToMyLocation} accessibilityLabel="My location">
              <GradientView colors={t.gradients.brand} style={styles.fabPrimary}>
                <Locate size={20} color={t.colors.onBrand} />
              </GradientView>
            </Pressable>
          </View>
        )}

        {selected && (
          <SlideUp key={selected.id}>
            <PlaceCard
              place={selected}
              metres={here ? distanceMetres(here.coords, selected) : null}
              onClose={() => setSelected(null)}
            />
          </SlideUp>
        )}
      </View>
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
  pillText: { flex: 1, fontFamily: fonts.body, fontSize: 13, color: t.colors.textMuted },
})
