import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import * as Location from 'expo-location'
import { CloudDownload, Landmark, Locate, QrCode, RefreshCw, TriangleAlert } from 'lucide-react-native'
import Mapbox from '@/lib/mapbox'
import { usePlaces } from '@/hooks/usePlaces'
import { env } from '@/lib/env'
import { colors, fonts, radius, shadow, spacing } from '@/lib/theme'
import type { Place } from '@/lib/places'
import { PlaceMarker } from '@/components/PlaceMarker'
import { PlaceSearch } from '@/components/PlaceSearch'
import { PlaceCard } from '@/components/PlaceCard'
import { OfflineNotice } from '@/components/OfflineNotice'

/** Haridwar, used only if the campus centre is unset — see .env.example. */
const FALLBACK_CENTER: [number, number] = [78.1642, 29.9457]

export default function CampusMapScreen() {
  const router = useRouter()
  const { places, loading, error, stale, cachedAt, reload } = usePlaces()
  const cameraRef = useRef<Mapbox.Camera>(null)

  const [selected, setSelected] = useState<Place | null>(null)
  const [locationGranted, setLocationGranted] = useState(false)
  /**
   * Mapbox fails silently: a rejected token renders a black rectangle, while
   * markers — which are React views drawn on top — keep working. That is a
   * confusing thing to debug, so the failure is surfaced instead.
   */
  const [mapFailed, setMapFailed] = useState(false)

  const hasCampusCentre = env.campus.lat !== 0 && env.campus.lng !== 0
  const center: [number, number] = hasCampusCentre
    ? [env.campus.lng, env.campus.lat]
    : FALLBACK_CENTER

  useEffect(() => {
    // Asked once on open rather than behind the locate button: the blue dot is
    // the first thing that makes a map feel oriented, and a visitor who is lost
    // should not have to find a control to get it.
    Location.requestForegroundPermissionsAsync()
      .then(({ status }) => setLocationGranted(status === 'granted'))
      .catch(() => setLocationGranted(false))
  }, [])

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
      const position = await Location.getCurrentPositionAsync({})
      cameraRef.current?.setCamera({
        centerCoordinate: [position.coords.longitude, position.coords.latitude],
        zoomLevel: 17,
        animationDuration: 700,
      })
    } catch {
      // Location off or unavailable indoors — leave the camera where it is
      // rather than jumping somewhere misleading.
    }
  }, [])

  function openDetail(place: Place) {
    if (!place.slug) return
    // Object form rather than a template string: with typedRoutes on, this is
    // what lets TypeScript check the route exists and that it takes a slug.
    router.push({
      pathname: place.kind === 'building' ? '/building/[slug]' : '/spot/[slug]',
      params: { slug: place.slug },
    })
  }

  return (
    <View style={styles.screen}>
      <Mapbox.MapView
        style={StyleSheet.absoluteFill}
        styleURL={Mapbox.StyleURL.Street}
        scaleBarEnabled={false}
        // Mapbox's terms require the logo and attribution stay visible.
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

        {places.map((place) => (
          <PlaceMarker
            key={place.id}
            place={place}
            selected={selected?.id === place.id}
            onPress={selectPlace}
          />
        ))}
      </Mapbox.MapView>

      <SafeAreaView style={styles.overlay} edges={['top']} pointerEvents="box-none">
        <PlaceSearch places={places} onSelect={selectPlace} />

        {/* Labelled rather than another icon: "Tourist Mode" is a destination
            a visitor is looking for by name, not a control to be recognised. */}
        <View style={styles.modeRow} pointerEvents="box-none">
          <Pressable style={styles.modePill} onPress={() => router.push('/offline')}>
            <CloudDownload size={15} color={colors.indigo} />
            <Text style={styles.modePillText}>Offline</Text>
          </Pressable>
          <Pressable style={styles.modePill} onPress={() => router.push('/tourist')}>
            <Landmark size={15} color={colors.saffron} />
            <Text style={styles.modePillText}>Tourist Mode</Text>
          </Pressable>
        </View>

        {loading && (
          <View style={styles.pill}>
            <ActivityIndicator size="small" color={colors.indigo} />
            <Text style={styles.pillText}>Loading campus…</Text>
          </View>
        )}

        {error && (
          <Pressable style={[styles.pill, styles.errorPill]} onPress={reload}>
            <TriangleAlert size={16} color={colors.clay} />
            <Text style={[styles.pillText, { color: colors.clay }]} numberOfLines={2}>
              {error} Tap to retry.
            </Text>
          </Pressable>
        )}

        {!loading && !error && places.length === 0 && (
          <View style={styles.pill}>
            <Text style={styles.pillText}>
              No places published yet. Add them in the admin dashboard.
            </Text>
          </View>
        )}

        {stale && (
          <View style={styles.noticeWrap}>
            <OfflineNotice cachedAt={cachedAt} />
          </View>
        )}

        {mapFailed && (
          <View style={[styles.pill, styles.errorPill]}>
            <TriangleAlert size={16} color={colors.clay} />
            <Text style={[styles.pillText, { color: colors.clay }]}>
              Map tiles failed to load. Check EXPO_PUBLIC_MAPBOX_TOKEN in mobile-app/.env — a
              token with URL restrictions will not work on a phone.
            </Text>
          </View>
        )}
      </SafeAreaView>

      <SafeAreaView style={styles.bottom} edges={['bottom']} pointerEvents="box-none">
        <View style={styles.controls} pointerEvents="box-none">
          <Pressable style={styles.fab} onPress={goToMyLocation} accessibilityLabel="My location">
            <Locate size={20} color={colors.indigo} />
          </Pressable>
          <Pressable style={styles.fab} onPress={reload} accessibilityLabel="Reload places">
            <RefreshCw size={20} color={colors.indigo} />
          </Pressable>
          {/* Saffron and larger: scanning a signboard is the primary action
              for a visitor standing in front of one. */}
          <Pressable
            style={[styles.fab, styles.scanFab]}
            onPress={() => router.push('/scan')}
            accessibilityLabel="Scan a QR code"
          >
            <QrCode size={24} color={colors.white} />
          </Pressable>
        </View>

        {selected && (
          <View style={styles.cardWrap}>
            <PlaceCard
              place={selected}
              onClose={() => setSelected(null)}
              onOpenDetail={openDetail}
            />
          </View>
        )}
      </SafeAreaView>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.paper,
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingTop: spacing.sm,
  },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  controls: {
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  fab: {
    width: 46,
    height: 46,
    borderRadius: radius.md,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.soft,
  },
  noticeWrap: {
    paddingHorizontal: spacing.lg,
    marginTop: spacing.sm,
  },
  modeRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    marginTop: spacing.sm,
  },
  modePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.white,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
    ...shadow.soft,
  },
  modePillText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.ink,
  },
  scanFab: {
    width: 58,
    height: 58,
    borderRadius: radius.lg,
    backgroundColor: colors.saffron,
    ...shadow.lift,
  },
  cardWrap: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    alignSelf: 'flex-start',
    marginTop: spacing.sm,
    marginHorizontal: spacing.lg,
    backgroundColor: colors.white,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
    ...shadow.soft,
  },
  errorPill: {
    alignSelf: 'stretch',
  },
  pillText: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
})
