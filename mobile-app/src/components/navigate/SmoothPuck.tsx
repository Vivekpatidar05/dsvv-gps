import { memo, useEffect, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import Mapbox from '@/lib/mapbox'
import { snapToLine, type Position } from '@/lib/route-progress'
import { shortestRotation } from '@/lib/geo'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import type { LatLng } from '@/lib/geo'

/** How long the puck takes to glide from one fix to the next. */
const GLIDE_MS = 950

/** ~25 fps. Enough to read as motion, few enough to stay cheap. */
const FRAME_MS = 40

/**
 * The moving arrow during navigation.
 *
 * Mapbox's built-in UserLocation draws exactly what the GPS chip reports, and
 * a chip reports a position several metres from the last one every second or
 * so. That is why the dot teleports. This does the three things a real
 * navigation app does with that data:
 *
 * 1. Snaps the position onto the route line. Almost all GPS error on a
 *    footpath is sideways, and the walker is — by assumption — on the path, so
 *    projecting onto it removes most of the jitter outright.
 * 2. Glides between fixes instead of jumping to them. The data is still
 *    discrete; only the drawing is continuous.
 * 3. Points along the route rather than showing a featureless dot, and turns
 *    to the new course the same way it glides to the new position. A dot tells
 *    you where you are; an arrow tells you which way you are facing, which is
 *    the question someone standing at a junction is actually asking.
 *
 * Isolated in its own component on purpose: it re-renders about 25 times a
 * second, and the map, route sheet and instruction banner must not.
 */
export const SmoothPuck = memo(function SmoothPuck({
  position,
  routeLine,
  course,
  snap = true,
}: {
  position: LatLng | null
  routeLine: Position[]
  /** Bearing of the route under the walker, in degrees. */
  course: number | null
  /**
   * Snap onto the route line. Off for a position from the path particle
   * filter, which is already on a path — and which, after a wrong turn, is
   * on the wrong one, where snapping would draw the walker back onto the
   * route they have just left.
   */
  snap?: boolean
}) {
  const t = useTheme()
  const styles = useThemedStyles(makeStyles)
  const [drawn, setDrawn] = useState<Position | null>(null)
  const [heading, setHeading] = useState(0)

  const fromRef = useRef<Position | null>(null)
  const toRef = useRef<Position | null>(null)
  const startedRef = useRef(0)
  const frameRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  /** Accumulated so the arrow never sweeps the long way round through north. */
  const turnRef = useRef(0)
  const targetTurnRef = useRef(0)

  // A new fix becomes the target of a fresh glide from wherever we are now.
  useEffect(() => {
    if (!position) return

    const snapped = (snap ? snapToLine(position, routeLine) : null) ?? [
      position.longitude,
      position.latitude,
    ]

    fromRef.current = drawn ?? snapped
    toRef.current = snapped
    startedRef.current = Date.now()

    if (!drawn) setDrawn(snapped)
    // `drawn` deliberately omitted: including it would restart the glide on
    // every animation frame, so the puck would never actually travel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [position, routeLine, snap])

  useEffect(() => {
    if (course === null) return
    const normalised = ((targetTurnRef.current % 360) + 360) % 360
    targetTurnRef.current += shortestRotation(normalised, course)
  }, [course])

  // The glide itself, position and rotation together.
  useEffect(() => {
    function tick() {
      const from = fromRef.current
      const to = toRef.current

      if (from && to) {
        const elapsed = Date.now() - startedRef.current
        const progress = Math.min(1, elapsed / GLIDE_MS)
        // Ease out: quick off the mark, settling into the new fix rather than
        // stopping dead, which is what makes constant walking look constant.
        const eased = 1 - (1 - progress) ** 2

        setDrawn([
          from[0] + (to[0] - from[0]) * eased,
          from[1] + (to[1] - from[1]) * eased,
        ])
      }

      // Rotation chases its target continuously rather than in steps, so a
      // bend reads as the arrow turning rather than snapping.
      const gap = targetTurnRef.current - turnRef.current
      if (Math.abs(gap) > 0.1) {
        turnRef.current += gap * 0.18
        setHeading(turnRef.current)
      }

      frameRef.current = setTimeout(tick, FRAME_MS)
    }

    frameRef.current = setTimeout(tick, FRAME_MS)
    return () => {
      if (frameRef.current) clearTimeout(frameRef.current)
    }
  }, [])

  if (!drawn) return null

  return (
    <Mapbox.MarkerView
      id="smooth-puck"
      coordinate={drawn}
      anchor={{ x: 0.5, y: 0.5 }}
      allowOverlap
    >
      <View style={styles.halo}>
        <View style={[styles.dot, { transform: [{ rotate: `${heading}deg` }] }]}>
          <Svg width={17} height={17} viewBox="0 0 24 24">
            {/* A chevron rather than a triangle: the notch at the base is what
                makes the direction readable at 17 points across. */}
            <Path
              d="M12 3 L20.5 21 L12 16.4 L3.5 21 Z"
              fill={t.colors.onBrand}
            />
          </Svg>
        </View>
      </View>
    </Mapbox.MarkerView>
  )
})

const makeStyles = (t: Theme) => StyleSheet.create({
  halo: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: t.mode === 'dark' ? 'rgba(139,123,255,0.22)' : 'rgba(91,78,224,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: t.colors.brand,
    borderWidth: 2.5,
    borderColor: t.colors.onBrand,
    alignItems: 'center',
    justifyContent: 'center',
    ...t.shadow.lift,
  },
})
