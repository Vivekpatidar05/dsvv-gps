import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import * as Location from 'expo-location'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Compass, Footprints, Locate, TriangleAlert } from 'lucide-react-native'
import Mapbox from '@/lib/mapbox'
import { fetchWalkingRoute, type WalkingRoute } from '@/lib/directions'
import { distanceMetres, formatDistance, formatWalkingTime } from '@/lib/geo'
import { colors, fonts, radius, shadow, spacing } from '@/lib/theme'

/** Stop re-routing once the walker is essentially there. */
const ARRIVED_METRES = 15

export default function NavigateScreen() {
  const router = useRouter()
  const params = useLocalSearchParams<{ lat: string; lng: string; name: string }>()
  const cameraRef = useRef<Mapbox.Camera>(null)

  const [position, setPosition] = useState<Location.LocationObject | null>(null)
  const [route, setRoute] = useState<WalkingRoute | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const target = useMemo(
    () => ({ latitude: Number(params.lat), longitude: Number(params.lng) }),
    [params.lat, params.lng],
  )

  useEffect(() => {
    let subscription: Location.LocationSubscription | null = null

    async function start() {
      const { status } = await Location.requestForegroundPermissionsAsync()
      if (status !== 'granted') {
        setError('Location permission is needed to draw a route from where you are.')
        setLoading(false)
        return
      }

      subscription = await Location.watchPositionAsync(
        // Re-route every 15 m rather than continuously: a walking route does
        // not change meaningfully more often, and each update is an API call.
        { accuracy: Location.Accuracy.Balanced, distanceInterval: 15 },
        setPosition,
      )
    }

    void start()
    return () => subscription?.remove()
  }, [])

  const load = useCallback(
    async (origin: Location.LocationObject) => {
      const controller = new AbortController()
      try {
        const result = await fetchWalkingRoute(origin.coords, target, controller.signal)
        setRoute(result)
        setError(null)
      } catch (caught) {
        if (controller.signal.aborted) return
        setError(caught instanceof Error ? caught.message : 'Could not plan a route.')
      } finally {
        setLoading(false)
      }
    },
    [target],
  )

  useEffect(() => {
    if (!position) return
    if (distanceMetres(position.coords, target) <= ARRIVED_METRES) {
      setLoading(false)
      return
    }
    void load(position)
  }, [position, target, load])

  // Frame both ends of the walk once the line is known.
  useEffect(() => {
    if (!route || route.coordinates.length === 0) return
    const lngs = route.coordinates.map((c) => c[0])
    const lats = route.coordinates.map((c) => c[1])

    cameraRef.current?.fitBounds(
      [Math.max(...lngs), Math.max(...lats)],
      [Math.min(...lngs), Math.min(...lats)],
      [90, 60, 260, 60],
      800,
    )
  }, [route])

  const remaining = position ? distanceMetres(position.coords, target) : null
  const arrived = remaining !== null && remaining <= ARRIVED_METRES

  const routeGeoJson = useMemo(
    () =>
      ({
        type: 'Feature' as const,
        properties: {},
        geometry: { type: 'LineString' as const, coordinates: route?.coordinates ?? [] },
      }),
    [route],
  )

  return (
    <>
      <Stack.Screen options={{ title: params.name ?? 'Directions' }} />

      <View style={styles.screen}>
        <Mapbox.MapView
          style={StyleSheet.absoluteFill}
          styleURL={Mapbox.StyleURL.Street}
          scaleBarEnabled={false}
          logoEnabled
          attributionEnabled
        >
          <Mapbox.Camera
            ref={cameraRef}
            defaultSettings={{
              centerCoordinate: [target.longitude, target.latitude],
              zoomLevel: 16,
            }}
          />
          <Mapbox.UserLocation visible androidRenderMode="normal" />

          {route && route.coordinates.length > 1 && (
            <Mapbox.ShapeSource id="route" shape={routeGeoJson}>
              {/* Casing under the line so it stays readable over any basemap. */}
              <Mapbox.LineLayer
                id="route-casing"
                style={{
                  lineColor: colors.white,
                  lineWidth: 9,
                  lineCap: 'round',
                  lineJoin: 'round',
                }}
              />
              <Mapbox.LineLayer
                id="route-line"
                style={{
                  lineColor: colors.indigo,
                  lineWidth: 5,
                  lineCap: 'round',
                  lineJoin: 'round',
                }}
              />
            </Mapbox.ShapeSource>
          )}

          <Mapbox.MarkerView
            id="destination"
            coordinate={[target.longitude, target.latitude]}
            anchor={{ x: 0.5, y: 0.5 }}
          >
            <View style={styles.destination} />
          </Mapbox.MarkerView>
        </Mapbox.MapView>

        <SafeAreaView style={styles.sheetWrap} edges={['bottom']} pointerEvents="box-none">
          <View style={styles.sheet}>
            {loading ? (
              <View style={styles.centreRow}>
                <ActivityIndicator color={colors.indigo} />
                <Text style={styles.muted}>Planning your walk…</Text>
              </View>
            ) : arrived ? (
              <>
                <Text style={styles.headline}>You have arrived</Text>
                <Text style={styles.muted}>{params.name} is right here.</Text>
              </>
            ) : error ? (
              <View style={styles.errorRow}>
                <TriangleAlert size={18} color={colors.clay} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : route ? (
              <>
                <View style={styles.summaryRow}>
                  <View>
                    <Text style={styles.headline}>
                      {formatDistance(route.distanceMetres)}
                    </Text>
                    <Text style={styles.muted}>
                      {formatWalkingTime(route.distanceMetres)} · to {params.name}
                    </Text>
                  </View>
                  <View style={styles.walkBadge}>
                    <Footprints size={18} color={colors.teal} />
                  </View>
                </View>

                {route.detoursOffCampus && (
                  <View style={styles.notice}>
                    <TriangleAlert size={14} color={colors.saffron} />
                    <Text style={styles.noticeText}>
                      This route follows mapped roads. Campus footpaths are not in the map data,
                      so the direct walk is shorter — use the compass guide if you can see your
                      way.
                    </Text>
                  </View>
                )}

                <ScrollView style={styles.steps} nestedScrollEnabled>
                  {route.steps.map((step, index) => (
                    <View key={index} style={styles.step}>
                      <Text style={styles.stepIndex}>{index + 1}</Text>
                      <Text style={styles.stepText}>{step.instruction}</Text>
                      <Text style={styles.stepDistance}>
                        {formatDistance(step.distanceMetres)}
                      </Text>
                    </View>
                  ))}
                </ScrollView>
              </>
            ) : null}

            <Pressable
              style={styles.compassButton}
              onPress={() =>
                router.replace({
                  pathname: '/ar',
                  params: { name: params.name, lat: params.lat, lng: params.lng },
                })
              }
            >
              <Compass size={16} color={colors.white} />
              <Text style={styles.compassText}>Point me there with the camera</Text>
            </Pressable>
          </View>
        </SafeAreaView>

        <Pressable
          style={styles.locate}
          onPress={() => {
            if (!position) return
            cameraRef.current?.setCamera({
              centerCoordinate: [position.coords.longitude, position.coords.latitude],
              zoomLevel: 17,
              animationDuration: 600,
            })
          }}
          accessibilityLabel="Centre on me"
        >
          <Locate size={20} color={colors.indigo} />
        </Pressable>
      </View>
    </>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  destination: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.clay,
    borderWidth: 3,
    borderColor: colors.white,
    ...shadow.soft,
  },
  sheetWrap: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  sheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.lg,
    ...shadow.lift,
  },
  centreRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headline: { fontFamily: fonts.heading, fontSize: 24, color: colors.ink },
  muted: { fontFamily: fonts.body, fontSize: 13, color: colors.muted, marginTop: 2 },
  walkBadge: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: '#0F7A5F1A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  notice: {
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: colors.saffronLight,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  noticeText: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 17,
    color: colors.ink,
  },
  steps: { maxHeight: 150, marginTop: spacing.md },
  step: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  stepIndex: {
    fontFamily: fonts.heading,
    fontSize: 12,
    color: colors.muted,
    width: 18,
  },
  stepText: { flex: 1, fontFamily: fonts.body, fontSize: 13, color: colors.ink },
  stepDistance: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  errorRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  errorText: { flex: 1, fontFamily: fonts.body, fontSize: 13, color: colors.clay },
  compassButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    height: 46,
    borderRadius: radius.md,
    backgroundColor: colors.indigo,
    marginTop: spacing.lg,
  },
  compassText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.white },
  locate: {
    position: 'absolute',
    right: spacing.lg,
    top: spacing.lg,
    width: 46,
    height: 46,
    borderRadius: radius.md,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.soft,
  },
})
