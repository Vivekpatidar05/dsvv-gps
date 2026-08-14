import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import * as Location from 'expo-location'
import { SafeAreaView } from 'react-native-safe-area-context'
import {
  Compass,
  Footprints,
  Locate,
  Navigation,
  TriangleAlert,
  X,
} from 'lucide-react-native'
import Mapbox from '@/lib/mapbox'
import { fetchWalkingRoute, type WalkingRoute } from '@/lib/directions'
import { useCampusGraph } from '@/hooks/useCampusGraph'
import { distanceToNetwork, findCampusRoute } from '@/lib/campus-graph'
import { distanceMetres, formatDistance, formatWalkingTime } from '@/lib/geo'
import { isOffRoute, nextStepIndex, type Position } from '@/lib/route-progress'
import { buildCampusSteps } from '@/lib/campus-steps'
import { SmoothPuck } from '@/components/navigate/SmoothPuck'
import { colors, fonts, radius, shadow, spacing } from '@/lib/theme'
import { Button, IconButton } from '@/components/ui/Button'
import { ManeuverBadge, ManeuverIcon } from '@/components/navigate/ManeuverIcon'

const ARRIVED_METRES = 15

/**
 * Consecutive off-route fixes before re-planning.
 *
 * GPS under trees can throw a single reading tens of metres sideways. Acting
 * on one would re-route a walker who never left the path, so three in a row
 * are required — roughly ten seconds of genuinely being elsewhere.
 */
const OFF_ROUTE_STRIKES = 3

/**
 * How close both ends must be to a mapped path for campus routing to apply.
 *
 * Beyond this the walker is somewhere the network does not cover — off campus,
 * or in a corner nobody has traced yet — and Mapbox's roads, imperfect as they
 * are, beat refusing to route at all.
 */
const NETWORK_REACH_METRES = 60

type Mode = 'preview' | 'navigating'

export default function NavigateScreen() {
  const router = useRouter()
  const params = useLocalSearchParams<{ lat: string; lng: string; name: string }>()
  const cameraRef = useRef<Mapbox.Camera>(null)

  const [mode, setMode] = useState<Mode>('preview')
  const [position, setPosition] = useState<Location.LocationObject | null>(null)
  const [route, setRoute] = useState<WalkingRoute | null>(null)
  const [stepIndex, setStepIndex] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [rerouting, setRerouting] = useState(false)
  const [source, setSource] = useState<'campus' | 'roads'>('roads')

  const { graph } = useCampusGraph()
  const graphRef = useRef(graph)
  graphRef.current = graph

  const offRouteStrikes = useRef(0)
  const routeRef = useRef<WalkingRoute | null>(null)
  routeRef.current = route

  const target = useMemo(
    () => ({ latitude: Number(params.lat), longitude: Number(params.lng) }),
    [params.lat, params.lng],
  )

  const plan = useCallback(
    async (origin: Location.LocationObject) => {
      /*
       * Campus paths first.
       *
       * OpenStreetMap has no footways inside DSVV, so Mapbox routes a visitor
       * out to the public road and back — 1.7 km to cross a courtyard. When
       * both ends sit on the traced network we route on that instead: shorter,
       * correct, and it needs no network connection.
       */
      const campus = graphRef.current
      if (campus) {
        const startsOnNetwork = distanceToNetwork(campus, origin.coords) <= NETWORK_REACH_METRES
        const endsOnNetwork = distanceToNetwork(campus, target) <= NETWORK_REACH_METRES

        if (startsOnNetwork && endsOnNetwork) {
          const walk = findCampusRoute(campus, origin.coords, target)
          if (walk && walk.coordinates.length > 1) {
            setRoute({
              coordinates: walk.coordinates,
              distanceMetres: walk.metres,
              // 1.35 m/s, the usual average walking pace.
              durationSeconds: walk.metres / 1.35,
              // Read the turns out of the geometry. The graph always knew
              // where the bends were; it simply had no way to say so, which
              // left our own network sounding less capable than the road
              // fallback it exists to replace.
              steps: buildCampusSteps(
                walk.coordinates,
                params.name ?? 'your destination',
              ),
              detoursOffCampus: false,
            })
            setSource('campus')
            setStepIndex(0)
            offRouteStrikes.current = 0
            setError(null)
            setLoading(false)
            setRerouting(false)
            return
          }
        }
      }

      try {
        const result = await fetchWalkingRoute(origin.coords, target)
        setRoute(result)
        setSource('roads')
        setStepIndex(0)
        offRouteStrikes.current = 0
        setError(null)
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'Could not plan a route.')
      } finally {
        setLoading(false)
        setRerouting(false)
      }
    },
    [target, params.name],
  )

  // Location. Navigation mode asks for tighter fixes because the instruction
  // banner depends on knowing which turn you have reached.
  useEffect(() => {
    let subscription: Location.LocationSubscription | null = null
    let cancelled = false

    async function start() {
      const granted = await Location.requestForegroundPermissionsAsync()
      if (granted.status !== 'granted') {
        setError('Location permission is needed to draw a route from where you are.')
        setLoading(false)
        return
      }

      const first = await Location.getCurrentPositionAsync({})
      if (cancelled) return
      setPosition(first)
      await plan(first)

      subscription = await Location.watchPositionAsync(
        mode === 'navigating'
          ? {
              // Time-based, not distance-based: a distance threshold starves
              // the smoother of updates whenever the walker slows down, and
              // the dot stalls exactly when it is being watched most closely.
              accuracy: Location.Accuracy.BestForNavigation,
              timeInterval: 1000,
              distanceInterval: 0,
            }
          : { accuracy: Location.Accuracy.Balanced, distanceInterval: 15 },
        setPosition,
      )
    }

    void start()
    return () => {
      cancelled = true
      subscription?.remove()
    }
    // Re-subscribing on mode change is deliberate: the accuracy and update
    // interval differ between browsing a route and walking it.
  }, [mode, plan])

  // Advance the instruction, and re-plan if the walker has genuinely left it.
  useEffect(() => {
    const current = routeRef.current
    if (!position || !current || mode !== 'navigating') return

    const maneuvers: Position[] = current.steps.map((step) => step.location)
    setStepIndex((index) => nextStepIndex(position.coords, maneuvers, index))

    if (isOffRoute(position.coords, current.coordinates)) {
      offRouteStrikes.current += 1
      if (offRouteStrikes.current >= OFF_ROUTE_STRIKES && !rerouting) {
        setRerouting(true)
        void plan(position)
      }
    } else {
      offRouteStrikes.current = 0
    }
  }, [position, mode, plan, rerouting])

  // Frame the whole walk while previewing.
  useEffect(() => {
    if (mode !== 'preview' || !route || route.coordinates.length === 0) return
    const lngs = route.coordinates.map((c) => c[0])
    const lats = route.coordinates.map((c) => c[1])

    cameraRef.current?.fitBounds(
      [Math.max(...lngs), Math.max(...lats)],
      [Math.min(...lngs), Math.min(...lats)],
      [90, 60, 300, 60],
      800,
    )
  }, [route, mode])

  const remaining = position ? distanceMetres(position.coords, target) : null
  const arrived = remaining !== null && remaining <= ARRIVED_METRES
  const step = route?.steps[stepIndex] ?? null
  const metresToTurn =
    position && step ? distanceMetres(position.coords, {
      latitude: step.location[1],
      longitude: step.location[0],
    }) : null

  const routeGeoJson = useMemo(
    () => ({
      type: 'Feature' as const,
      properties: {},
      geometry: { type: 'LineString' as const, coordinates: route?.coordinates ?? [] },
    }),
    [route],
  )

  const navigating = mode === 'navigating'

  return (
    <>
      <Stack.Screen
        options={{ headerShown: !navigating, title: params.name ?? 'Directions' }}
      />

      <View style={styles.screen}>
        <Mapbox.MapView
          style={StyleSheet.absoluteFill}
          styleURL={Mapbox.StyleURL.Street}
          scaleBarEnabled={false}
          logoEnabled
          attributionEnabled
        >
          {navigating ? (
            /* Course-up and tilted, so the map turns as the walker turns and
               the road ahead occupies most of the screen. */
            <Mapbox.Camera
              followUserLocation
              followUserMode={Mapbox.UserTrackingMode.FollowWithCourse}
              followZoomLevel={18}
              followPitch={55}
            />
          ) : (
            <Mapbox.Camera
              ref={cameraRef}
              defaultSettings={{
                centerCoordinate: [target.longitude, target.latitude],
                zoomLevel: 16,
              }}
            />
          )}

          {/* Raw GPS while browsing; a snapped, gliding puck while walking. */}
          {navigating ? (
            <SmoothPuck
              position={position?.coords ?? null}
              routeLine={route?.coordinates ?? []}
            />
          ) : (
            <Mapbox.UserLocation visible androidRenderMode="normal" showsUserHeadingIndicator />
          )}

          {route && route.coordinates.length > 1 && (
            <Mapbox.ShapeSource id="route" shape={routeGeoJson}>
              <Mapbox.LineLayer
                id="route-casing"
                style={{ lineColor: colors.white, lineWidth: 11, lineCap: 'round', lineJoin: 'round' }}
              />
              <Mapbox.LineLayer
                id="route-line"
                style={{ lineColor: colors.indigo, lineWidth: 6, lineCap: 'round', lineJoin: 'round' }}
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

        {/* Instruction banner — only while walking. */}
        {navigating && !arrived && step && (
          <SafeAreaView style={styles.bannerWrap} edges={['top']}>
            <View style={styles.banner}>
              <ManeuverBadge type={step.type} modifier={step.modifier} />
              <View style={styles.bannerText}>
                {metresToTurn !== null && (
                  <Text style={styles.bannerDistance}>{formatDistance(metresToTurn)}</Text>
                )}
                <Text style={styles.bannerInstruction} numberOfLines={2}>
                  {step.instruction}
                </Text>
              </View>
              <IconButton
                onPress={() => setMode('preview')}
                tone="blur"
                label="Stop navigating"
                size={38}
              >
                <X size={18} color={colors.ink} />
              </IconButton>
            </View>

            {rerouting && (
              <View style={styles.reroute}>
                <ActivityIndicator size="small" color={colors.white} />
                <Text style={styles.rerouteText}>You have left the route — replanning…</Text>
              </View>
            )}
          </SafeAreaView>
        )}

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
                <Button
                  label="Done"
                  variant="primary"
                  fullWidth
                  onPress={() => router.back()}
                  style={styles.spaced}
                />
              </>
            ) : error ? (
              <>
                <View style={styles.errorRow}>
                  <TriangleAlert size={18} color={colors.clay} />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
                <Button
                  label="Try again"
                  variant="secondary"
                  fullWidth
                  onPress={() => position && plan(position)}
                  style={styles.spaced}
                />
              </>
            ) : route ? (
              <>
                <View style={styles.summaryRow}>
                  <View style={styles.summaryText}>
                    <Text style={styles.headline}>
                      {formatDistance(navigating && remaining !== null ? remaining : route.distanceMetres)}
                    </Text>
                    <Text style={styles.muted}>
                      {formatWalkingTime(
                        navigating && remaining !== null ? remaining : route.distanceMetres,
                      )}{' '}
                      · {params.name}
                    </Text>
                  </View>
                  <View style={styles.walkBadge}>
                    <Footprints size={20} color={colors.teal} />
                  </View>
                </View>

                {source === 'campus' && !navigating && (
                  <View style={styles.campusBadge}>
                    <Footprints size={14} color={colors.teal} />
                    <Text style={styles.campusBadgeText}>
                      Following DSVV campus paths
                    </Text>
                  </View>
                )}

                {route.detoursOffCampus && source === 'roads' && !navigating && (
                  <View style={styles.notice}>
                    <TriangleAlert size={14} color={colors.saffron} />
                    <Text style={styles.noticeText}>
                      This route follows mapped roads. Campus footpaths are not in the map data,
                      so the direct walk is shorter — the compass guide may serve you better.
                    </Text>
                  </View>
                )}

                {!navigating && (
                  <>
                    <ScrollView style={styles.steps} nestedScrollEnabled>
                      {route.steps.map((entry, index) => (
                        <View key={index} style={styles.step}>
                          <ManeuverIcon
                            type={entry.type}
                            modifier={entry.modifier}
                            size={16}
                            color={colors.muted}
                          />
                          <Text style={styles.stepText}>{entry.instruction}</Text>
                          <Text style={styles.stepDistance}>
                            {formatDistance(entry.distanceMetres)}
                          </Text>
                        </View>
                      ))}
                    </ScrollView>

                    <View style={styles.actions}>
                      <Button
                        label="Start"
                        variant="primary"
                        size="lg"
                        icon={<Navigation size={18} color={colors.white} />}
                        onPress={() => setMode('navigating')}
                        style={styles.grow}
                      />
                      <Button
                        label="Compass"
                        variant="secondary"
                        size="lg"
                        icon={<Compass size={18} color={colors.ink} />}
                        onPress={() =>
                          router.replace({
                            pathname: '/ar',
                            params: {
                              name: params.name,
                              lat: params.lat,
                              lng: params.lng,
                            },
                          })
                        }
                      />
                    </View>
                  </>
                )}
              </>
            ) : null}
          </View>
        </SafeAreaView>

        {!navigating && (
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
        )}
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
  bannerWrap: { position: 'absolute', top: 0, left: 0, right: 0, padding: spacing.md },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.indigo,
    borderRadius: radius.lg,
    padding: spacing.md,
    ...shadow.lift,
  },
  bannerText: { flex: 1 },
  bannerDistance: { fontFamily: fonts.heading, fontSize: 24, color: colors.white },
  bannerInstruction: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 19,
    color: 'rgba(255,255,255,0.9)',
    marginTop: 1,
  },
  reroute: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    alignSelf: 'center',
    backgroundColor: colors.clay,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    marginTop: spacing.sm,
  },
  rerouteText: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.white },
  sheetWrap: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  sheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    padding: spacing.lg,
    ...shadow.lift,
  },
  centreRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  summaryText: { flex: 1 },
  headline: { fontFamily: fonts.heading, fontSize: 26, color: colors.ink },
  muted: { fontFamily: fonts.body, fontSize: 13, color: colors.muted, marginTop: 2 },
  spaced: { marginTop: spacing.lg },
  walkBadge: {
    width: 46,
    height: 46,
    borderRadius: radius.md,
    backgroundColor: '#0F7A5F1A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  campusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    alignSelf: 'flex-start',
    backgroundColor: '#0F7A5F1A',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    marginTop: spacing.md,
  },
  campusBadgeText: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.teal },
  notice: {
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: colors.saffronLight,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  noticeText: { flex: 1, fontFamily: fonts.body, fontSize: 12, lineHeight: 17, color: colors.ink },
  steps: { maxHeight: 132, marginTop: spacing.md },
  step: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  stepText: { flex: 1, fontFamily: fonts.body, fontSize: 13, color: colors.ink },
  stepDistance: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  grow: { flex: 1 },
  errorRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  errorText: { flex: 1, fontFamily: fonts.body, fontSize: 13, color: colors.clay },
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
