import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as Location from 'expo-location'
import { Accelerometer } from 'expo-sensors'
import type { CampusGraph } from '@/lib/campus-graph'
import {
  CompassTrust,
  GraphParticleFilter,
  buildFilterGraph,
  toLocal,
} from '@/lib/particle-filter'
import { RouteWatcher, type JunctionOutcome } from '@/lib/route-watch'
import { StepDetector } from '@/lib/step-detector'

/**
 * Steps, compass and GPS fused on the campus paths while a campus route is
 * walked — see lib/particle-filter.ts for the method and
 * scripts/test-positioning.mjs for what it achieves.
 *
 * Runs only while `active`. Off the mapped network, without an accelerometer,
 * or before the first usable fix, `position` stays null and the navigation
 * screen carries on exactly as before, on raw GPS.
 */

export interface FusedPosition {
  latitude: number
  longitude: number
  /** Direction of travel, when the belief agrees on one. */
  bearing: number | null
  confidence: number
}

interface Options {
  active: boolean
  graph: CampusGraph | null
  /** The latest GPS fix, as the screen already receives it. */
  fix: Location.LocationObject | null
  /** Graph nodes of the campus route being walked, or null for none. */
  routeNodes: number[] | null
  /** The walker has left the route; plan again from `from`. */
  onLeftRoute: (deviation: { latitude: number; longitude: number }, from: FusedPosition) => void
  /** Junctions settled as passed correctly or taken wrongly. */
  onJunctions: (outcomes: JunctionOutcome[]) => void
}

export interface FusedNavigation {
  position: FusedPosition | null
  /** Whether steps are being counted on this phone. */
  stepping: boolean
  /** Indexes into graph.segments of the paths walked since tracking began. */
  walkedSegments: () => number[]
  /** Metres moved along the paths and seconds spent walking, for pace learning. */
  movement: () => { metres: number; seconds: number }
}

/** 50 Hz: plenty for footsteps, and below Android's high-rate permission. */
const SAMPLE_MS = 20
/** A compass reading older than this is not used for a step. */
const HEADING_FRESH_MS = 1500
/** Updates to the screen at most this often; the puck glides in between. */
const PUBLISH_MS = 300
/** Gravity's slow average, for how the phone is being held. */
const POSTURE_TAU_S = 0.8
/** A gap between steps longer than this is standing, not walking. */
const STRIDE_GAP_MS = 1500
/** Movement per update above this is a jump in the belief, not walking. */
const MAX_MOVE_METRES = 4

export function useFusedNavigation({
  active,
  graph,
  fix,
  routeNodes,
  onLeftRoute,
  onJunctions,
}: Options): FusedNavigation {
  const [position, setPosition] = useState<FusedPosition | null>(null)
  const [stepping, setStepping] = useState(false)

  const filterGraph = useMemo(() => (graph ? buildFilterGraph(graph) : null), [graph])

  const filterRef = useRef<GraphParticleFilter | null>(null)
  const trustRef = useRef(new CompassTrust())
  const watcherRef = useRef<RouteWatcher | null>(null)
  const headingRef = useRef<{ value: number; at: number } | null>(null)
  const walkedRef = useRef(0)
  const lastPublishRef = useRef(0)
  const lastEstimateRef = useRef<{ x: number; y: number } | null>(null)
  const segmentsRef = useRef(new Set<number>())
  const movementRef = useRef({ metres: 0, seconds: 0, lastStepAt: 0 })

  const leftRef = useRef(onLeftRoute)
  leftRef.current = onLeftRoute
  const junctionsRef = useRef(onJunctions)
  junctionsRef.current = onJunctions

  /** Reads the belief, watches the route, and tells the screen — at most every PUBLISH_MS. */
  const publish = useCallback(
    (force: boolean) => {
      const filter = filterRef.current
      if (!filter || !filterGraph) return
      const estimate = filter.estimate()
      if (!estimate) return

      const watcher = watcherRef.current
      if (watcher) {
        const result = watcher.update(filter, estimate, walkedRef.current)
        if (result.junctions.length > 0) junctionsRef.current(result.junctions)
        if (result.offRoute) {
          // One report per route: the screen plans a new route, which brings
          // a new watcher with it.
          watcherRef.current = null
          if (result.deviation) {
            leftRef.current(result.deviation, {
              latitude: estimate.latitude,
              longitude: estimate.longitude,
              bearing: estimate.bearing,
              confidence: estimate.confidence,
            })
          }
        }
      }

      if (estimate.confidence >= 0.6) {
        segmentsRef.current.add(filterGraph.edges[estimate.edge].segment)
        const last = lastEstimateRef.current
        if (last) {
          const moved = Math.hypot(estimate.x - last.x, estimate.y - last.y)
          if (moved <= MAX_MOVE_METRES) movementRef.current.metres += moved
        }
        lastEstimateRef.current = { x: estimate.x, y: estimate.y }
      }

      const now = Date.now()
      if (!force && now - lastPublishRef.current < PUBLISH_MS) return
      lastPublishRef.current = now
      setPosition({
        latitude: estimate.latitude,
        longitude: estimate.longitude,
        bearing: estimate.bearing,
        confidence: estimate.confidence,
      })
    },
    [filterGraph],
  )

  // Sensors: steps from the accelerometer, and the compass.
  useEffect(() => {
    if (!active || !filterGraph) return
    let cancelled = false
    let accelerometer: { remove: () => void } | null = null
    let heading: Location.LocationSubscription | null = null

    filterRef.current = new GraphParticleFilter(filterGraph)
    trustRef.current = new CompassTrust()
    walkedRef.current = 0
    lastEstimateRef.current = null
    segmentsRef.current = new Set()
    movementRef.current = { metres: 0, seconds: 0, lastStepAt: 0 }
    const detector = new StepDetector()
    const gravity = { x: 0, y: 0, z: 1, at: 0 }

    async function start() {
      try {
        const available = await Accelerometer.isAvailableAsync()
        if (cancelled) return
        if (!available) {
          // Without steps there is no motion to follow between fixes; the
          // screen falls back to GPS alone.
          filterRef.current = null
          return
        }
        Accelerometer.setUpdateInterval(SAMPLE_MS)
        accelerometer = Accelerometer.addListener(({ x, y, z }) => {
          const now = Date.now()

          // How the phone is held: gravity's slow average, and how much of
          // it falls through the screen.
          const dt = gravity.at === 0 ? 1 : Math.min(0.2, (now - gravity.at) / 1000)
          const alpha = 1 - Math.exp(-dt / POSTURE_TAU_S)
          gravity.x += alpha * (x - gravity.x)
          gravity.y += alpha * (y - gravity.y)
          gravity.z += alpha * (z - gravity.z)
          gravity.at = now
          // Absolute: Android reports +1 g through a face-up screen and iOS
          // −1, and either way a phone lying back in the hand is "held".
          const magnitude = Math.hypot(gravity.x, gravity.y, gravity.z)
          if (magnitude > 0.5) trustRef.current.notePosture(Math.abs(gravity.z) / magnitude)

          const step = detector.push(now, x, y, z)
          const filter = filterRef.current
          if (!step || !filter) return

          const reading = headingRef.current
          const compass = reading && now - reading.at <= HEADING_FRESH_MS ? reading.value : null
          filter.headingTrust = trustRef.current.trust
          filter.step(step.length, compass)
          watcherRef.current?.noteHeading(compass)
          walkedRef.current += step.length

          const movement = movementRef.current
          if (movement.lastStepAt > 0 && now - movement.lastStepAt <= STRIDE_GAP_MS) {
            movement.seconds += (now - movement.lastStepAt) / 1000
          }
          movement.lastStepAt = now

          publish(false)
        })
        setStepping(true)

        heading = await Location.watchHeadingAsync((value) => {
          // accuracy 0 is Android's "compass not calibrated": no reading at
          // all is better than a wrong one.
          if (value.accuracy === 0) return
          const bearing = value.trueHeading >= 0 ? value.trueHeading : value.magHeading
          if (!Number.isFinite(bearing)) return
          const now = Date.now()
          headingRef.current = { value: bearing, at: now }
          trustRef.current.noteHeading(bearing, now)
        })
        if (cancelled) heading.remove()
      } catch {
        // A sensor that will not start leaves the screen on GPS alone.
      }
    }

    void start()
    return () => {
      cancelled = true
      accelerometer?.remove()
      heading?.remove()
      filterRef.current = null
      headingRef.current = null
      setStepping(false)
      setPosition(null)
    }
  }, [active, filterGraph, publish])

  // Each GPS fix corrects the belief.
  useEffect(() => {
    const filter = filterRef.current
    if (!active || !filter || !filterGraph || !fix) return
    const accuracy = fix.coords.accuracy ?? 30
    const local = toLocal(filterGraph.projection, fix.coords.latitude, fix.coords.longitude)
    trustRef.current.noteFix(local.x, local.y, accuracy, Date.now())
    filter.fix(local.x, local.y, accuracy)
    publish(true)
  }, [active, filterGraph, fix, publish])

  // A new route brings a new watcher.
  useEffect(() => {
    watcherRef.current =
      active && graph && filterGraph && routeNodes && routeNodes.length > 1
        ? new RouteWatcher(filterGraph, graph, routeNodes)
        : null
  }, [active, graph, filterGraph, routeNodes])

  const walkedSegments = useCallback(() => [...segmentsRef.current], [])
  const movement = useCallback(
    () => ({ metres: movementRef.current.metres, seconds: movementRef.current.seconds }),
    [],
  )

  return { position, stepping, walkedSegments, movement }
}
