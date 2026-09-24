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
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake'
import { SafeAreaView } from 'react-native-safe-area-context'
import {
  Accessibility,
  ChevronDown,
  ChevronUp,
  CloudRain,
  Compass,
  Crosshair,
  DoorOpen,
  Footprints,
  Map as MapIcon,
  MapPinned,
  Navigation,
  Trees,
  TriangleAlert,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react-native'
import Mapbox from '@/lib/mapbox'
import { fetchWalkingRoute, type WalkingRoute } from '@/lib/directions'
import { useCampusGraph } from '@/hooks/useCampusGraph'
import { useFusedNavigation, type FusedPosition } from '@/hooks/useFusedNavigation'
import { useBuildingOutlines, useWeather } from '@/hooks/useCampusExtras'
import { NETWORK_REACH_METRES, distanceToNetwork, findCampusRoute } from '@/lib/campus-graph'
import { comfortAlternative, type ComfortRoute } from '@/lib/cool-route'
import { distanceMetres, formatDistance, type LatLng } from '@/lib/geo'
import { env } from '@/lib/env'
import { isOffRoute, type Position } from '@/lib/route-progress'
import {
  arrivalClock,
  buildRouteGeometry,
  courseAtFix,
  locateOnRoute,
  metresAlongTo,
  splitAtFix,
} from '@/lib/route-tracker'
import { buildCampusSteps } from '@/lib/campus-steps'
import { makeProjection } from '@/lib/particle-filter'
import { shadeMatters, shapesFromOutlines, sunShareFunction } from '@/lib/shade'
import { sunPosition } from '@/lib/sun'
import { clockHour, stepsFor, turnAt } from '@/lib/guidance'
import { useGuidanceMode } from '@/lib/guidance-mode'
import { logJunctions, logReroute, roundForPrivacy } from '@/lib/wayfinding-log'
import { appendPoint, type LngLat } from '@/lib/trace'
import { logPathWalks, setWalkSharing, shareWalkIfAllowed, walkSharingChoice } from '@/lib/walk-share'
import { recordArrival, recordDeparture, type PlaceRef } from '@/lib/visit-learning'
import { recordWalkPace, usePace } from '@/lib/pace-store'
import type { PlaceKind } from '@/types/database'
import { useNavigationVoice } from '@/hooks/useNavigationVoice'
import { useLineReveal } from '@/hooks/useLineReveal'
import { SmoothPuck } from '@/components/navigate/SmoothPuck'
import { GuidanceControls } from '@/components/navigate/GuidanceControls'
import { fonts, radius, spacing, text } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { useI18n } from '@/lib/i18n'
import { Button, IconButton } from '@/components/ui/Button'
import { ManeuverBadge, ManeuverIcon } from '@/components/navigate/ManeuverIcon'

const ARRIVED_METRES = 15

/**
 * With the path filter running, the walker's position is on a path, and a
 * building's pin is usually off it — a door, a courtyard. Reaching the end of
 * the route line is arriving.
 */
const END_OF_ROUTE_METRES = 6

/**
 * Consecutive off-route fixes before re-planning.
 *
 * GPS under trees can throw a single reading tens of metres sideways. Acting
 * on one would re-route a walker who never left the path, so three in a row
 * are required — roughly ten seconds of genuinely being elsewhere. Used only
 * when the path filter is not running (off the mapped paths, or on a road
 * route); on campus paths the filter decides, and far sooner.
 */
const OFF_ROUTE_STRIKES = 3


/** A fix worse than this is too vague to navigate on; say so rather than lie. */
const POOR_ACCURACY_METRES = 30

/** Raw fixes this good are recorded for a shared walk. */
const TRACE_ACCURACY_METRES = 20

type Mode = 'preview' | 'navigating'

/** Named so the lock can be released precisely, without touching other holds. */
const KEEP_AWAKE_TAG = 'dsvv-gps-navigation'

const PLACE_KINDS = new Set<string>(['building', 'spot', 'photo'])

/** A location object for planning from a point that did not come from GPS. */
function locationAt(point: LatLng): Location.LocationObject {
  return {
    coords: {
      latitude: point.latitude,
      longitude: point.longitude,
      altitude: null,
      accuracy: null,
      altitudeAccuracy: null,
      heading: null,
      speed: null,
    },
    timestamp: Date.now(),
  } as Location.LocationObject
}

export default function NavigateScreen() {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const { t: tr } = useI18n()
  // `accessible=1` opens in step-free mode: a visitor who planned a step-free
  // walk should not have to ask for it a second time at every stop.
  // `id` and `kind` name the place being walked to, for the anonymous
  // statistics; `building`, `room`, `roomName` and `entrance` carry a walk
  // that continues indoors to a room.
  const params = useLocalSearchParams<{
    lat: string
    lng: string
    name: string
    accessible?: string
    id?: string
    kind?: string
    building?: string
    room?: string
    roomName?: string
    entrance?: string
  }>()
  const cameraRef = useRef<Mapbox.Camera>(null)

  const [mode, setMode] = useState<Mode>('preview')
  const [position, setPosition] = useState<Location.LocationObject | null>(null)
  const [route, setRoute] = useState<WalkingRoute | null>(null)
  /** Graph nodes of a campus route, for the path filter; null for a road route. */
  const [routeNodes, setRouteNodes] = useState<number[] | null>(null)
  const [stepIndex, setStepIndex] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [rerouting, setRerouting] = useState(false)
  const [source, setSource] = useState<'campus' | 'roads'>('roads')
  /** Step-free routing, for a wheelchair or anyone avoiding stairs. */
  const [accessible, setAccessible] = useState(params.accessible === '1')
  /** False once the walker drags the map — the camera stops chasing them. */
  const [following, setFollowing] = useState(true)
  /** The upcoming-turns list, collapsed by default while walking. */
  const [stepsOpen, setStepsOpen] = useState(false)
  /** True when the route starts at the campus gate rather than the visitor. */
  const [fromGate, setFromGate] = useState(false)
  /** True once locating has taken long enough to deserve an alternative. */
  const [slow, setSlow] = useState(false)
  /** A shadier or drier way, when there is one worth offering. */
  const [comfort, setComfort] = useState<ComfortRoute | null>(null)
  /** Whether the route shown is that way rather than the shortest. */
  const [comfortOn, setComfortOn] = useState(false)
  /** Asking, once, whether to share walks — after a first guided arrival. */
  const [shareAsk, setShareAsk] = useState(false)
  const [shareThanks, setShareThanks] = useState(false)

  const { graph } = useCampusGraph()
  const graphRef = useRef(graph)
  graphRef.current = graph

  const guidance = useGuidanceMode()
  const pace = usePace()
  const paceRef = useRef(pace)
  paceRef.current = pace
  const weather = useWeather()
  const weatherRef = useRef(weather)
  weatherRef.current = weather
  const outlines = useBuildingOutlines()
  const outlinesRef = useRef(outlines)
  outlinesRef.current = outlines

  const offRouteStrikes = useRef(0)
  const routeRef = useRef<WalkingRoute | null>(null)
  routeRef.current = route
  const reroutingRef = useRef(rerouting)
  reroutingRef.current = rerouting
  /** The visitor chose the shadier way; kept across re-plans. */
  const preferShadeRef = useRef(false)

  const destination = params.name ?? tr('yourDestination')
  const destinationId = params.id ?? null
  const place = useMemo<PlaceRef | null>(
    () =>
      params.id && params.kind && PLACE_KINDS.has(params.kind)
        ? { id: params.id, kind: params.kind as PlaceKind }
        : null,
    [params.id, params.kind],
  )

  const target = useMemo(
    () => ({ latitude: Number(params.lat), longitude: Number(params.lng) }),
    [params.lat, params.lng],
  )

  const accessibleRef = useRef(accessible)
  accessibleRef.current = accessible

  /**
   * A shadier way in hot sun, or a drier one in rain, for this walk. Never
   * allowed to break routing: anything that goes wrong means no alternative.
   */
  const comfortFor = useCallback(
    (from: LatLng): ComfortRoute | null => {
      const campus = graphRef.current
      if (!campus) return null
      try {
        const now = new Date()
        const centre =
          env.campus.lat !== 0 && env.campus.lng !== 0
            ? { latitude: env.campus.lat, longitude: env.campus.lng }
            : target
        const sun = sunPosition(now, centre.latitude, centre.longitude)
        const current = weatherRef.current
        const projection = makeProjection(centre.latitude, centre.longitude)
        const buildings = shapesFromOutlines(outlinesRef.current, projection)
        const shade = shadeMatters(sun, current?.temperature ?? null, now)
        return comfortAlternative(campus, from, target, {
          requireAccessible: accessibleRef.current,
          sunShare: shade ? sunShareFunction(campus, projection, buildings, sun) : null,
          raining: current?.raining === true,
        })
      } catch {
        return null
      }
    },
    [target],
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
          const walk = findCampusRoute(campus, origin.coords, target, {
            requireAccessible: accessibleRef.current,
          })
          if (walk && walk.coordinates.length > 1) {
            // In rain the drier way is taken without asking — nobody chooses
            // the unpaved short cut in a downpour. In sun the shadier way is
            // offered, and taken only when the visitor chooses it.
            const alternative = comfortFor(origin.coords)
            const useAlternative =
              alternative !== null && (alternative.kind === 'dry' || preferShadeRef.current)
            const chosen = useAlternative ? alternative.route : walk
            setComfort(alternative)
            setComfortOn(useAlternative)
            setRoute({
              coordinates: chosen.coordinates,
              distanceMetres: chosen.metres,
              durationSeconds: chosen.metres / paceRef.current,
              steps: buildCampusSteps(chosen.coordinates, destination),
              detoursOffCampus: false,
            })
            setRouteNodes(chosen.nodes)
            setSource('campus')
            setStepIndex(0)
            offRouteStrikes.current = 0
            setError(null)
            setLoading(false)
            setRerouting(false)
            return
          }

          if (accessibleRef.current) {
            // Asked for step-free and the network cannot provide it. Saying so
            // is the only honest answer; silently routing over steps would put
            // a wheelchair user in front of a staircase.
            setError(tr('noStepFreeRoute'))
            setRoute(null)
            setRouteNodes(null)
            setComfort(null)
            setLoading(false)
            setRerouting(false)
            return
          }
        }
      }

      try {
        const result = await fetchWalkingRoute(origin.coords, target)
        setRoute(result)
        setRouteNodes(null)
        setComfort(null)
        setComfortOn(false)
        setSource('roads')
        setStepIndex(0)
        offRouteStrikes.current = 0
        setError(null)
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : tr('couldNotPlan'))
      } finally {
        setLoading(false)
        setRerouting(false)
      }
    },
    [target, destination, tr, comfortFor],
  )

  // Location. Navigation mode asks for tighter fixes because the instruction
  // banner depends on knowing which turn you have reached.
  useEffect(() => {
    let subscription: Location.LocationSubscription | null = null
    let cancelled = false

    async function start() {
      try {
        const granted = await Location.requestForegroundPermissionsAsync()
        if (cancelled) return
        if (granted.status !== 'granted') {
          setError(tr('locationNeeded'))
          setLoading(false)
          return
        }

        /*
         * The original call, unbounded and unaltered.
         *
         * Replacing it with a bounded locator is what stopped fixes arriving
         * on real handsets. A slow fix is still a real fix, so this is never
         * cancelled or raced — the `slow` timer below merely offers a way
         * forward while it is still on its way, and if it lands afterwards
         * the route is planned normally.
         */
        const first = await Location.getCurrentPositionAsync({})
        if (cancelled) return

        setPosition(first)
        await plan(first)
        if (cancelled) return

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
      } catch (caught) {
        // An unhandled rejection here used to leave the screen on its loading
        // state with nothing said, which is indistinguishable from a hang.
        if (cancelled) return
        setError(caught instanceof Error ? caught.message : tr('couldNotPlan'))
        setLoading(false)
      }
    }

    void start()
    return () => {
      cancelled = true
      subscription?.remove()
    }
    // Re-subscribing on mode change is deliberate: the accuracy and update
    // interval differ between browsing a route and walking it.
  }, [mode, plan, tr])

  // ---------------------------------------------------------- path filter

  const navigating = mode === 'navigating'

  const onLeftRoute = useCallback(
    (deviation: LatLng, from: FusedPosition) => {
      logReroute(deviation, destinationId)
      if (reroutingRef.current) return
      setRerouting(true)
      void plan(locationAt(from))
    },
    [destinationId, plan],
  )

  const onJunctions = useCallback(
    (outcomes: Parameters<typeof logJunctions>[0]) => logJunctions(outcomes, destinationId),
    [destinationId],
  )

  /**
   * Steps, compass and GPS fused on the campus paths while a campus route is
   * walked — see hooks/useFusedNavigation. Null everywhere else, and then
   * the screen works exactly as it did, on raw GPS.
   */
  const fused = useFusedNavigation({
    active: navigating && source === 'campus',
    graph,
    fix: position,
    routeNodes,
    onLeftRoute,
    onJunctions,
  })
  const fusedPosition = fused.position

  /** Where the walker is: the filter's estimate when it has one, else GPS. */
  const trackPoint = useMemo<LatLng | null>(
    () =>
      fusedPosition
        ? { latitude: fusedPosition.latitude, longitude: fusedPosition.longitude }
        : position
          ? position.coords
          : null,
    [fusedPosition, position],
  )

  // ---------------------------------------------------------------- tracking

  /** Cumulative lengths, rebuilt only when the route itself changes. */
  const geometry = useMemo(
    () => (route && route.coordinates.length > 1 ? buildRouteGeometry(route.coordinates) : null),
    [route],
  )

  /** Where the walker is along the line, rather than how far as the crow flies. */
  const fix = useMemo(
    () => (geometry && trackPoint ? locateOnRoute(geometry, trackPoint) : null),
    [geometry, trackPoint],
  )

  const remainingMetres = fix ? fix.remainingMetres : (route?.distanceMetres ?? null)
  const straightLine = position ? distanceMetres(position.coords, target) : null
  const arrived =
    (straightLine !== null && straightLine <= ARRIVED_METRES) ||
    (navigating && fusedPosition !== null && fix !== null && fix.remainingMetres <= END_OF_ROUTE_METRES)

  const step = route?.steps[stepIndex] ?? null

  /** Distance to the turn, measured along the route rather than through walls. */
  const metresToTurn = useMemo(() => {
    if (!geometry || !fix || !step) return null
    return metresAlongTo(geometry, fix, step.location as Position)
  }, [geometry, fix, step])

  const course = useMemo(
    () => (geometry && fix ? courseAtFix(geometry, fix) : null),
    [geometry, fix],
  )

  /**
   * The line behind the walker and the line ahead, drawn as two layers.
   *
   * This is what makes the route look consumed as it is walked, and it is the
   * detail that tells a visitor the app is tracking them rather than showing a
   * picture.
   */
  const split = useMemo(() => {
    if (!geometry || !fix || !navigating) return null
    return splitAtFix(geometry, fix)
  }, [geometry, fix, navigating])

  // In preview, a newly planned route sweeps onto the map from the walker's
  // end rather than snapping on whole. Once navigation starts the line is
  // owned by the split above and this passes through untouched.
  const sweptRoute = useLineReveal(!navigating && route ? route.coordinates : null, 900)

  // Advance the instruction, and — without the path filter — re-plan if the
  // walker has genuinely left the route.
  useEffect(() => {
    const current = routeRef.current
    if (!position || !current || !navigating || !geometry || !fix) return

    // Advance by progress along the line, not by proximity to the manoeuvre: a
    // walker who cuts a corner passes the turn without ever coming close to
    // the exact point, and a proximity test leaves the banner stuck behind.
    setStepIndex((index) => {
      let next = index
      while (next < current.steps.length - 1) {
        const ahead = metresAlongTo(geometry, fix, current.steps[next].location as Position)
        if (ahead > 4) break
        next += 1
      }
      return next
    })

    // With the path filter running, leaving the route is its decision.
    if (fusedPosition) {
      offRouteStrikes.current = 0
      return
    }

    if (isOffRoute(position.coords, current.coordinates)) {
      offRouteStrikes.current += 1
      if (offRouteStrikes.current >= OFF_ROUTE_STRIKES && !rerouting) {
        setRerouting(true)
        logReroute(
          {
            latitude: roundForPrivacy(position.coords.latitude),
            longitude: roundForPrivacy(position.coords.longitude),
          },
          destinationId,
        )
        void plan(position)
      }
    } else {
      offRouteStrikes.current = 0
    }
  }, [position, navigating, plan, rerouting, geometry, fix, fusedPosition, destinationId])

  // ------------------------------------------------------- the walk itself

  /** The walk's shape, for "Share my walks". */
  const traceRef = useRef<LngLat[]>([])
  /** Set once a walk's statistics have been recorded, so they are recorded once. */
  const finishedRef = useRef(true)

  // Raw GPS, never the fused estimate: the filter keeps its estimate on the
  // mapped paths, so a shortcut across an unmapped lawn would be recorded as
  // the nearest mapped path — and a way nobody has mapped is exactly what a
  // shared walk is for. The dashboard's map matching copes with GPS error.
  useEffect(() => {
    if (!navigating || !position) return
    const { accuracy, latitude, longitude } = position.coords
    if (accuracy != null && accuracy <= TRACE_ACCURACY_METRES) {
      appendPoint(traceRef.current, [longitude, latitude])
    }
  }, [navigating, position])

  /**
   * What a finished walk leaves behind, all anonymous: which mapped paths it
   * used, the visitor's own pace (kept on the phone), the arrival for the
   * planner, and — only if they share walks — its trimmed shape.
   */
  const finishWalk = useCallback(
    (didArrive: boolean) => {
      if (finishedRef.current) return
      finishedRef.current = true

      const campus = graphRef.current
      if (campus && source === 'campus') {
        const ids = fused
          .walkedSegments()
          .map((index) => campus.segments[index]?.id)
          .filter((id): id is string => typeof id === 'string')
        logPathWalks(ids)
        const moved = fused.movement()
        void recordWalkPace(moved.metres, moved.seconds)
      }
      if (didArrive) void recordArrival(place, target)

      const trace = traceRef.current.slice()
      void walkSharingChoice().then((choice) => {
        if (choice === 'on') {
          void shareWalkIfAllowed(trace)
        } else if (choice === 'unasked' && didArrive && trace.length >= 2) {
          setShareAsk(true)
        }
      })
    },
    [fused, place, source, target],
  )

  const finishRef = useRef(finishWalk)
  finishRef.current = finishWalk

  useEffect(() => {
    if (navigating && arrived) finishWalk(true)
  }, [navigating, arrived, finishWalk])

  // Backing out mid-walk still ends the walk.
  useEffect(() => {
    return () => finishRef.current(false)
  }, [])

  // ------------------------------------------------------------------- voice

  /** Guidance without looking: the turn as a clock hour, the distance in steps. */
  const clock = useMemo(() => {
    if (!guidance || !route || !step || step.type === 'arrive' || metresToTurn === null) return null
    const turn = turnAt(route.coordinates, step.location as Position)
    if (turn === null) return null
    return { hour: clockHour(turn), steps: stepsFor(metresToTurn, 0.7) }
  }, [guidance, route, step, metresToTurn])

  const voice = useNavigationVoice({
    active: navigating,
    step,
    stepIndex,
    metresToTurn,
    arrived,
    rerouting,
    destination,
    clock,
  })

  // ------------------------------------------------------------------ camera

  const frameWholeRoute = useCallback(() => {
    const line = routeRef.current?.coordinates
    if (!line || line.length === 0) return

    const lngs = line.map((c) => c[0])
    const lats = line.map((c) => c[1])
    cameraRef.current?.fitBounds(
      [Math.max(...lngs), Math.max(...lats)],
      [Math.min(...lngs), Math.min(...lats)],
      [90, 60, 320, 60],
      800,
    )
  }, [])

  // Frame the whole walk while previewing.
  useEffect(() => {
    if (navigating || !route || route.coordinates.length === 0) return
    frameWholeRoute()
  }, [route, navigating, frameWholeRoute])

  /**
   * Hold the screen on while walking, and only while walking.
   *
   * Android sleeps the display after fifteen or thirty seconds. Without this a
   * visitor following turn-by-turn directions across a 93-acre campus has to
   * wake the phone before every junction — they end up watching the lock
   * screen instead of the path. The lock is released on unmount as well as on
   * leaving navigation, so backing out mid-route cannot strand the phone awake
   * in someone's pocket.
   */
  useEffect(() => {
    if (!navigating) return

    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => undefined)
    return () => {
      deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => undefined)
    }
  }, [navigating])

  /**
   * Re-run the whole attempt, locating again first.
   *
   * The retry used to be `position && plan(position)`, which does nothing at
   * all in the one situation that produces this button most often — the fix
   * never arrived, so there is no position to re-plan from and the tap was
   * silently dropped.
   */
  const retry = useCallback(async () => {
    setError(null)
    setSlow(false)
    setLoading(true)
    try {
      const located = await Location.getCurrentPositionAsync({})
      setPosition(located)
      await plan(located)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : tr('couldNotPlan'))
      setLoading(false)
    }
  }, [plan, tr])

  /**
   * Plan the walk from the campus gate instead of from the visitor.
   *
   * A route needs a starting point, and on a handset that cannot produce a
   * fix there is none — which leaves the screen able only to apologise. The
   * campus centre is a truthful substitute: it shows the path and the
   * distance between two real places, clearly labelled as not starting from
   * you, which is far more use than nothing at all.
   */
  const planFromGate = useCallback(async () => {
    setError(null)
    setLoading(true)
    setFromGate(true)
    try {
      await plan(locationAt({ latitude: env.campus.lat, longitude: env.campus.lng }))
    } catch (caught) {
      // plan() guards its own network call, but the campus-routing branch
      // ahead of it is not inside that guard — and an unhandled rejection
      // here would leave the screen loading with nothing said.
      setError(caught instanceof Error ? caught.message : tr('couldNotPlan'))
      setLoading(false)
    }
  }, [plan, tr])

  /**
   * A way forward while the fix is still coming.
   *
   * This cancels and replaces nothing: the real position request runs on
   * untouched, and if it lands the route is planned as normal. All it does
   * is stop the screen being nothing but a spinner — after fifteen seconds
   * it also offers the gate route and a retry, so the visitor is never left
   * watching it with no way out.
   */
  useEffect(() => {
    if (!loading) {
      setSlow(false)
      return
    }
    const timer = setTimeout(() => setSlow(true), 15000)
    return () => clearTimeout(timer)
  }, [loading])

  const startNavigating = useCallback(() => {
    // Leaving a place the visitor was guided to is how the planner learns how
    // long people stay there.
    void recordDeparture(position ? position.coords : null)
    traceRef.current = []
    finishedRef.current = false
    setShareAsk(false)
    setShareThanks(false)
    setFollowing(true)
    setStepsOpen(false)
    setMode('navigating')
  }, [position])

  const stopNavigating = useCallback(() => {
    finishWalk(false)
    setMode('preview')
    setFollowing(true)
  }, [finishWalk])

  const toggleShade = useCallback(() => {
    preferShadeRef.current = !comfortOn
    setLoading(true)
    if (position) void plan(position)
    else void planFromGate()
  }, [comfortOn, position, plan, planFromGate])

  const answerShare = useCallback(async (yes: boolean) => {
    setShareAsk(false)
    await setWalkSharing(yes)
    if (yes && (await shareWalkIfAllowed(traceRef.current.slice()))) setShareThanks(true)
  }, [])

  // ---------------------------------------------------------------- derived

  const progress =
    geometry && fix && geometry.totalMetres > 0
      ? Math.min(1, fix.travelledMetres / geometry.totalMetres)
      : 0

  const shownMetres = navigating && remainingMetres !== null
    ? remainingMetres
    : (route?.distanceMetres ?? 0)

  const walkMinutes = Math.round(shownMetres / pace / 60)
  const eta = arrivalClock(shownMetres, pace)
  const nextStep = route?.steps[stepIndex + 1] ?? null
  const poorSignal =
    navigating &&
    fusedPosition === null &&
    position?.coords.accuracy != null &&
    position.coords.accuracy > POOR_ACCURACY_METRES

  const continuesInside = Boolean(params.building && params.room)
  const comfortExtraMinutes = comfort ? Math.round(comfort.extraMetres / pace / 60) : 0
  const comfortShadePercent = comfort ? Math.round((1 - comfort.exposed) * 100) : 0

  return (
    <>
      <Stack.Screen options={{ headerShown: !navigating, title: destination }} />

      <View style={styles.screen}>
        <Mapbox.MapView
          style={StyleSheet.absoluteFill}
          // Navigation at night is the main reason dark mode exists on this
          // app: a white map at full brightness on a dark campus path ruins
          // the walker's night vision for the next minute.
          styleURL={t.mode === 'dark' ? Mapbox.StyleURL.Dark : Mapbox.StyleURL.Light}
          scaleBarEnabled={false}
          logoEnabled
          attributionEnabled
          onCameraChanged={(state) => {
            // A drag means the walker wants to look somewhere else. Stop
            // chasing them and offer the way back rather than fighting the
            // gesture, which is the thing that makes a map feel broken.
            if (navigating && state.gestures?.isGestureActive) setFollowing(false)
          }}
        >
          {/*
            One camera for both modes, toggled rather than swapped. Rendering a
            different Camera element per mode remounts it, and a remounted
            camera reapplies `defaultSettings` — so dragging the map during
            navigation would fling the view back to the destination instead of
            simply letting go. Course-up and tilted while following, so the map
            turns as the walker turns and the path ahead fills the screen.
          */}
          <Mapbox.Camera
            ref={cameraRef}
            followUserLocation={navigating && following}
            followUserMode={Mapbox.UserTrackingMode.FollowWithCourse}
            followZoomLevel={18.5}
            followPitch={55}
            defaultSettings={{
              centerCoordinate: [target.longitude, target.latitude],
              zoomLevel: 16,
            }}
          />

          {/* Raw GPS while browsing; a gliding arrow while walking — on the
              path filter's position when it has one, snapped GPS otherwise. */}
          {navigating ? (
            <SmoothPuck
              position={trackPoint}
              routeLine={route?.coordinates ?? []}
              course={fusedPosition?.bearing ?? course}
              snap={fusedPosition === null}
            />
          ) : (
            <Mapbox.UserLocation visible androidRenderMode="compass" showsUserHeadingIndicator />
          )}

          {/* The part already walked, drawn faint and beneath. */}
          {split && split.travelled.length > 1 && (
            <Mapbox.ShapeSource
              id="route-done"
              shape={{
                type: 'Feature',
                properties: {},
                geometry: { type: 'LineString', coordinates: split.travelled },
              }}
            >
              <Mapbox.LineLayer
                id="route-done-line"
                style={{
                  lineColor: t.colors.textSubtle,
                  lineWidth: 7,
                  lineOpacity: 0.45,
                  lineCap: 'round',
                  lineJoin: 'round',
                }}
              />
            </Mapbox.ShapeSource>
          )}

          {/* The part still to walk. */}
          {route && route.coordinates.length > 1 && (
            <Mapbox.ShapeSource
              id="route"
              shape={{
                type: 'Feature',
                properties: {},
                geometry: {
                  type: 'LineString',
                  coordinates: split ? split.remaining : (sweptRoute ?? route.coordinates),
                },
              }}
            >
              <Mapbox.LineLayer
                id="route-casing"
                style={{
                  lineColor: t.colors.onBrand,
                  lineWidth: 12,
                  lineCap: 'round',
                  lineJoin: 'round',
                  lineOpacity: t.mode === 'dark' ? 0.25 : 0.9,
                }}
              />
              <Mapbox.LineLayer
                id="route-line"
                style={{
                  lineColor: t.colors.brand,
                  lineWidth: 6.5,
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
            <View style={styles.destinationWrap}>
              <View style={styles.destinationRing}>
                <View style={styles.destinationCore} />
              </View>
            </View>
          </Mapbox.MarkerView>
        </Mapbox.MapView>

        {/* ---------------------------------------------- instruction banner */}
        {navigating && !arrived && step && (
          <SafeAreaView style={styles.bannerWrap} edges={['top']} pointerEvents="box-none">
            <View style={styles.banner}>
              <View style={styles.bannerMain}>
                <ManeuverBadge type={step.type} modifier={step.modifier} />
                {/* A live region, so a screen reader announces each new turn. */}
                <View style={styles.bannerText} accessibilityLiveRegion="polite">
                  {metresToTurn !== null && (
                    <Text style={styles.bannerDistance}>{formatDistance(metresToTurn)}</Text>
                  )}
                  <Text style={styles.bannerInstruction} numberOfLines={2}>
                    {step.instruction}
                  </Text>
                  {clock && (
                    <Text style={styles.bannerClock}>
                      {tr('guidanceClockLine', { hour: clock.hour, steps: clock.steps })}
                    </Text>
                  )}
                </View>
                <View style={styles.bannerActions}>
                  <Pressable
                    onPress={voice.toggleMuted}
                    hitSlop={8}
                    style={styles.bannerButton}
                    accessibilityRole="button"
                    accessibilityLabel={voice.muted ? 'Turn voice on' : 'Turn voice off'}
                  >
                    {voice.muted ? (
                      <VolumeX size={18} color={t.colors.onBrand} />
                    ) : (
                      <Volume2 size={18} color={t.colors.onBrand} />
                    )}
                  </Pressable>
                  <Pressable
                    onPress={stopNavigating}
                    hitSlop={8}
                    style={styles.bannerButton}
                    accessibilityRole="button"
                    accessibilityLabel="Stop navigating"
                  >
                    <X size={18} color={t.colors.onBrand} />
                  </Pressable>
                </View>
              </View>

              {/* What comes after this turn, so a junction is never a surprise. */}
              {nextStep && (
                <Pressable
                  style={styles.thenRow}
                  onPress={() => setStepsOpen((open) => !open)}
                  accessibilityRole="button"
                  accessibilityLabel="All upcoming turns"
                >
                  <Text style={styles.thenLabel}>{tr('then')}</Text>
                  <ManeuverIcon
                    type={nextStep.type}
                    modifier={nextStep.modifier}
                    size={14}
                    color={t.colors.onBrand}
                  />
                  <Text style={styles.thenText} numberOfLines={1}>
                    {nextStep.instruction}
                  </Text>
                  {stepsOpen ? (
                    <ChevronUp size={15} color={t.colors.onBrand} />
                  ) : (
                    <ChevronDown size={15} color={t.colors.onBrand} />
                  )}
                </Pressable>
              )}

              {stepsOpen && route && (
                <ScrollView style={styles.stepsInline} nestedScrollEnabled>
                  {route.steps.slice(stepIndex).map((entry, offset) => (
                    <View key={stepIndex + offset} style={styles.stepInline}>
                      <ManeuverIcon
                        type={entry.type}
                        modifier={entry.modifier}
                        size={14}
                        color={t.colors.onBrand}
                      />
                      <Text style={styles.stepInlineText} numberOfLines={1}>
                        {entry.instruction}
                      </Text>
                      <Text style={styles.stepInlineDistance}>
                        {formatDistance(entry.distanceMetres)}
                      </Text>
                    </View>
                  ))}
                </ScrollView>
              )}
            </View>

            {rerouting && (
              <View style={styles.strip}>
                <ActivityIndicator size="small" color={t.colors.onBrand} />
                <Text style={styles.stripText}>{tr('leftRouteReplanning')}</Text>
              </View>
            )}

            {!rerouting && poorSignal && (
              <View style={[styles.strip, styles.stripWarn]}>
                <TriangleAlert size={15} color={t.colors.onBrand} />
                <Text style={styles.stripText}>{tr('weakGps')}</Text>
              </View>
            )}
          </SafeAreaView>
        )}

        {/* ---------------------------------------------------- map controls */}
        {navigating && !arrived && (
          <View style={styles.mapControls} pointerEvents="box-none">
            {!following && (
              <IconButton
                onPress={() => setFollowing(true)}
                tone="blur"
                label="Recentre on me"
                size={46}
              >
                <Crosshair size={19} color={t.colors.text} />
              </IconButton>
            )}
            <IconButton
              onPress={() => {
                setFollowing(false)
                frameWholeRoute()
              }}
              tone="blur"
              label="See the whole route"
              size={46}
            >
              <MapIcon size={19} color={t.colors.text} />
            </IconButton>
          </View>
        )}

        {/* ------------------------------------------------------ bottom sheet */}
        <SafeAreaView style={styles.sheetWrap} edges={['bottom']} pointerEvents="box-none">
          <View style={styles.sheet}>
            {navigating && !arrived && route && (
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${Math.round(progress * 100)}%` }]} />
              </View>
            )}

            {loading ? (
              <>
                <View style={styles.centreRow}>
                  <ActivityIndicator color={t.colors.brand} />
                  <Text style={styles.muted}>
                    {slow ? tr('stillFindingYou') : tr('planningWalk')}
                  </Text>
                </View>
                {/* The fix is still coming; this is an alternative, not a
                    replacement for it. */}
                {slow && (
                  <View style={styles.actions}>
                    <Button
                      label={tr('routeFromGate')}
                      variant="primary"
                      onPress={planFromGate}
                      style={styles.grow}
                    />
                  </View>
                )}
              </>
            ) : arrived ? (
              <>
                <View style={styles.arrivedRow}>
                  <View style={styles.arrivedBadge}>
                    <Footprints size={22} color={t.colors.onBrand} />
                  </View>
                  <View style={styles.summaryText}>
                    <Text style={styles.headline}>{tr('youHaveArrived')}</Text>
                    <Text style={styles.muted}>{tr('isRightHere', { name: destination })}</Text>
                  </View>
                </View>

                {shareAsk && (
                  <View style={styles.shareCard}>
                    <View style={styles.shareHead}>
                      <MapPinned size={18} color={t.colors.accent} />
                      <Text style={styles.shareTitle}>{tr('shareWalkTitle')}</Text>
                    </View>
                    <Text style={styles.shareBody}>{tr('shareWalkBody')}</Text>
                    <View style={styles.actions}>
                      <Button
                        label={tr('shareWalkNo')}
                        variant="secondary"
                        onPress={() => void answerShare(false)}
                        style={styles.grow}
                      />
                      <Button
                        label={tr('shareWalkYes')}
                        variant="primary"
                        onPress={() => void answerShare(true)}
                        style={styles.grow}
                      />
                    </View>
                  </View>
                )}
                {shareThanks && <Text style={styles.thanks}>{tr('shareWalkThanks')}</Text>}

                {continuesInside ? (
                  <Button
                    label={tr('continueInside', { room: params.roomName ?? destination })}
                    variant="primary"
                    size="lg"
                    fullWidth
                    icon={<DoorOpen size={18} color={t.colors.onBrand} />}
                    onPress={() =>
                      router.replace({
                        pathname: '/indoor/[slug]',
                        params: {
                          slug: params.building!,
                          room: params.room!,
                          entrance: params.entrance ?? '',
                          accessible: accessible ? '1' : '0',
                          start: '1',
                        },
                      })
                    }
                    style={styles.spaced}
                  />
                ) : (
                  <Button
                    label={tr('done')}
                    variant="primary"
                    size="lg"
                    fullWidth
                    onPress={() => router.back()}
                    style={styles.spaced}
                  />
                )}
              </>
            ) : error ? (
              <>
                <View style={styles.errorRow}>
                  <TriangleAlert size={18} color={t.colors.danger} />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
                <View style={styles.actions}>
                  <Button
                    label={tr('tryAgain')}
                    variant="secondary"
                    fullWidth
                    onPress={retry}
                    style={styles.grow}
                  />
                  {/* Without a fix there is nothing to route from, so offer a
                      real starting point rather than only an apology. */}
                  {!position && (
                    <Button
                      label={tr('routeFromGate')}
                      variant="primary"
                      onPress={planFromGate}
                      style={styles.grow}
                    />
                  )}
                  {accessible && (
                    <Button
                      label={tr('anyRoute')}
                      variant="primary"
                      onPress={() => {
                        setAccessible(false)
                        accessibleRef.current = false
                        setError(null)
                        setLoading(true)
                        if (position) void plan(position)
                      }}
                      style={styles.grow}
                    />
                  )}
                </View>
              </>
            ) : route ? (
              <>
                <View style={styles.summaryRow}>
                  <View style={styles.summaryText}>
                    <Text style={styles.headline}>{formatDistance(shownMetres)}</Text>
                    <Text style={styles.muted}>
                      {tr('arriveAt', {
                        time:
                          walkMinutes < 1
                            ? tr('lessThanMinute')
                            : tr('minWalk', { n: walkMinutes }),
                        clock: eta,
                      })}
                    </Text>
                  </View>
                  {navigating ? (
                    <Pressable
                      onPress={voice.repeat}
                      style={styles.walkBadge}
                      accessibilityRole="button"
                      accessibilityLabel="Repeat the instruction"
                    >
                      <Volume2 size={20} color={t.colors.success} />
                    </Pressable>
                  ) : (
                    <View style={styles.walkBadge}>
                      <Footprints size={20} color={t.colors.success} />
                    </View>
                  )}
                </View>

                {fromGate && !navigating && (
                  <View style={styles.notice}>
                    <TriangleAlert size={14} color={t.colors.accent} />
                    <Text style={styles.noticeText}>{tr('routedFromGate')}</Text>
                  </View>
                )}

                {source === 'campus' && !navigating && (
                  <View style={styles.campusBadge}>
                    <Footprints size={14} color={t.colors.success} />
                    <Text style={styles.campusBadgeText}>{tr('followingCampusPaths')}</Text>
                  </View>
                )}

                {/* In rain the drier way was taken without asking; say so. */}
                {comfort?.kind === 'dry' && comfortOn && !navigating && (
                  <View style={styles.notice}>
                    <CloudRain size={14} color={t.colors.info} />
                    <Text style={styles.noticeText}>
                      {tr(comfort.avoidsUnpaved ? 'dryRouteUnpaved' : 'dryRouteCovered')}
                    </Text>
                  </View>
                )}

                {route.detoursOffCampus && source === 'roads' && !navigating && (
                  <View style={styles.notice}>
                    <TriangleAlert size={14} color={t.colors.accent} />
                    <Text style={styles.noticeText}>{tr('roadsNotice')}</Text>
                  </View>
                )}

                {navigating && guidance && (
                  <GuidanceControls
                    here={trackPoint}
                    line={split?.remaining ?? route.coordinates}
                  />
                )}

                {!navigating && (
                  <>
                    <View style={styles.options}>
                      <Pressable
                        style={[styles.option, accessible && styles.optionOn]}
                        onPress={() => {
                          const next = !accessible
                          setAccessible(next)
                          accessibleRef.current = next
                          setLoading(true)
                          if (position) void plan(position)
                        }}
                        accessibilityRole="switch"
                        accessibilityState={{ checked: accessible }}
                      >
                        <Accessibility
                          size={17}
                          color={accessible ? t.colors.onBrand : t.colors.textMuted}
                        />
                        <Text style={[styles.optionText, accessible && styles.optionTextOn]}>
                          {tr('stepFreeRoute')}
                        </Text>
                      </Pressable>

                      {comfort?.kind === 'shade' && (
                        <Pressable
                          style={[styles.option, comfortOn && styles.optionOn]}
                          onPress={toggleShade}
                          accessibilityRole="switch"
                          accessibilityState={{ checked: comfortOn }}
                          accessibilityHint={
                            comfortExtraMinutes < 1
                              ? tr('shadeRouteSame', { shade: comfortShadePercent })
                              : tr('shadeRouteDetail', {
                                  extra: comfortExtraMinutes,
                                  shade: comfortShadePercent,
                                })
                          }
                        >
                          <Trees
                            size={17}
                            color={comfortOn ? t.colors.onBrand : t.colors.success}
                          />
                          <Text style={[styles.optionText, comfortOn && styles.optionTextOn]}>
                            {tr('shadeRouteOption')}
                          </Text>
                        </Pressable>
                      )}
                    </View>

                    {comfort?.kind === 'shade' && (
                      <Text style={styles.optionDetail}>
                        {comfortExtraMinutes < 1
                          ? tr('shadeRouteSame', { shade: comfortShadePercent })
                          : tr('shadeRouteDetail', {
                              extra: comfortExtraMinutes,
                              shade: comfortShadePercent,
                            })}
                        {weather?.temperature !== null && weather?.temperature !== undefined
                          ? ` · ${tr('temperatureNow', { degrees: Math.round(weather.temperature) })}`
                          : ''}
                      </Text>
                    )}

                    <ScrollView style={styles.steps} nestedScrollEnabled>
                      {route.steps.map((entry, index) => (
                        <View key={index} style={styles.step}>
                          <ManeuverIcon
                            type={entry.type}
                            modifier={entry.modifier}
                            size={16}
                            color={t.colors.textMuted}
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
                        label={tr('start')}
                        variant="primary"
                        size="lg"
                        icon={<Navigation size={18} color={t.colors.onBrand} />}
                        onPress={startNavigating}
                        style={styles.grow}
                      />
                      <Button
                        label={tr('compass')}
                        variant="secondary"
                        size="lg"
                        icon={<Compass size={18} color={t.colors.text} />}
                        onPress={() =>
                          router.replace({
                            pathname: '/ar',
                            params: {
                              name: destination,
                              lat: params.lat,
                              lng: params.lng,
                            },
                          })
                        }
                        style={styles.grow}
                      />
                    </View>
                  </>
                )}
              </>
            ) : (
              // Not loading, no error, no route: unreachable in principle, and
              // an empty sheet with no way out if it ever happens. A button
              // costs nothing and removes the possibility.
              <View style={styles.actions}>
                <Button
                  label={tr('tryAgain')}
                  variant="secondary"
                  fullWidth
                  onPress={retry}
                  style={styles.grow}
                />
              </View>
            )}
          </View>
        </SafeAreaView>
      </View>
    </>
  )
}

const makeStyles = (t: Theme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: t.colors.bg },

  // ------------------------------------------------------------------ banner
  bannerWrap: { position: 'absolute', top: 0, left: 0, right: 0, padding: spacing.md },
  banner: {
    backgroundColor: t.colors.brandDeep,
    borderRadius: radius.lg,
    padding: spacing.md,
    ...t.shadow.hero,
  },
  bannerMain: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  bannerText: { flex: 1 },
  bannerDistance: {
    fontFamily: fonts.display,
    fontSize: 26,
    letterSpacing: -0.8,
    color: t.colors.onBrand,
    fontVariant: ['tabular-nums'],
  },
  bannerInstruction: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13.5,
    lineHeight: 18,
    color: 'rgba(255,255,255,0.82)',
    marginTop: 1,
  },
  bannerClock: {
    fontFamily: fonts.bodySemi,
    fontSize: 13,
    lineHeight: 18,
    color: t.colors.onBrand,
    marginTop: 3,
  },
  bannerActions: { gap: spacing.sm },
  bannerButton: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thenRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.2)',
  },
  thenLabel: {
    ...text.overline,
    color: 'rgba(255,255,255,0.55)',
  },
  thenText: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 12.5,
    color: 'rgba(255,255,255,0.82)',
  },
  stepsInline: { maxHeight: 148, marginTop: spacing.sm },
  stepInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 7,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.13)',
  },
  stepInlineText: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 12,
    color: 'rgba(255,255,255,0.86)',
  },
  stepInlineDistance: {
    fontFamily: fonts.bodySemi,
    fontSize: 11,
    color: 'rgba(255,255,255,0.55)',
    fontVariant: ['tabular-nums'],
  },

  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: t.colors.danger,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginTop: spacing.sm,
  },
  stripWarn: { backgroundColor: t.colors.warning },
  stripText: {
    flex: 1,
    fontFamily: fonts.bodyMedium,
    fontSize: 12.5,
    color: t.colors.onBrand,
  },

  // ---------------------------------------------------------- map controls
  mapControls: {
    position: 'absolute',
    right: spacing.lg,
    bottom: 260,
    gap: spacing.sm,
    alignItems: 'flex-end',
  },

  // ------------------------------------------------------------- destination
  destinationWrap: { alignItems: 'center', justifyContent: 'center' },
  destinationRing: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: t.colors.onBrand,
    alignItems: 'center',
    justifyContent: 'center',
    ...t.shadow.lift,
  },
  destinationCore: {
    width: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: t.colors.accent,
  },

  // ------------------------------------------------------------------- sheet
  sheetWrap: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  sheet: {
    backgroundColor: t.colors.raised,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.sm,
    ...t.shadow.hero,
  },
  progressTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: t.colors.sunken,
    overflow: 'hidden',
    marginBottom: spacing.sm,
  },
  progressFill: { height: '100%', borderRadius: 3, backgroundColor: t.colors.success },

  centreRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  summaryText: { flex: 1 },
  headline: {
    fontFamily: fonts.display,
    fontSize: 25,
    letterSpacing: -0.7,
    color: t.colors.text,
    fontVariant: ['tabular-nums'],
  },
  muted: { fontFamily: fonts.body, fontSize: 13.5, color: t.colors.textMuted, marginTop: 2 },
  walkBadge: {
    width: 46,
    height: 46,
    borderRadius: radius.md,
    backgroundColor: t.colors.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrivedRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  arrivedBadge: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: t.colors.success,
    alignItems: 'center',
    justifyContent: 'center',
  },

  shareCard: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: t.colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: t.colors.border,
  },
  shareHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  shareTitle: { ...text.h3, color: t.colors.text },
  shareBody: { ...text.small, color: t.colors.textMuted, marginTop: 6 },
  thanks: { ...text.small, color: t.colors.success, marginTop: spacing.sm },

  campusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    alignSelf: 'flex-start',
    backgroundColor: t.colors.successSoft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  campusBadgeText: { fontFamily: fonts.bodySemi, fontSize: 12, color: t.colors.success },

  notice: {
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: t.colors.accentSoft,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  noticeText: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 17,
    color: t.colors.text,
  },

  options: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: t.colors.border,
    paddingHorizontal: spacing.md,
    height: 36,
  },
  optionOn: { backgroundColor: t.colors.brand, borderColor: t.colors.brand },
  optionText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: t.colors.textMuted },
  optionTextOn: { fontFamily: fonts.bodySemi, color: t.colors.onBrand },
  optionDetail: { ...text.caption, color: t.colors.textMuted },

  steps: { maxHeight: 132 },
  step: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: t.colors.border,
  },
  stepText: { flex: 1, fontFamily: fonts.body, fontSize: 13, color: t.colors.text },
  stepDistance: {
    fontFamily: fonts.bodySemi,
    fontSize: 12,
    color: t.colors.textMuted,
    fontVariant: ['tabular-nums'],
  },

  errorRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  errorText: { flex: 1, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 19, color: t.colors.text },

  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  grow: { flex: 1 },
  spaced: { marginTop: spacing.md },
})
