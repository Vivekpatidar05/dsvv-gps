import { memo, useEffect, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Mapbox from '@/lib/mapbox'
import { snapToLine, type Position } from '@/lib/route-progress'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import type { LatLng } from '@/lib/geo'

/** How long the puck takes to glide from one fix to the next. */
const GLIDE_MS = 950

/** ~25 fps. Enough to read as motion, few enough to stay cheap. */
const FRAME_MS = 40

/**
 * The moving dot during navigation.
 *
 * Mapbox's built-in UserLocation draws exactly what the GPS chip reports, and
 * a chip reports a position several metres from the last one every second or
 * so. That is why the dot teleports. This does the two things a real
 * navigation app does with that data:
 *
 * 1. Snaps the position onto the route line. Almost all GPS error on a
 *    footpath is sideways, and the walker is — by assumption — on the path, so
 *    projecting onto it removes most of the jitter outright.
 * 2. Glides between fixes instead of jumping to them. The data is still
 *    discrete; only the drawing is continuous.
 *
 * Isolated in its own component on purpose: it re-renders about 25 times a
 * second, and the map, route sheet and instruction banner must not.
 */
export const SmoothPuck = memo(function SmoothPuck({
  position,
  routeLine,
}: {
  position: LatLng | null
  routeLine: Position[]
}) {
  const styles = useThemedStyles(makeStyles)
  const [drawn, setDrawn] = useState<Position | null>(null)

  const fromRef = useRef<Position | null>(null)
  const toRef = useRef<Position | null>(null)
  const startedRef = useRef(0)
  const frameRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // A new fix becomes the target of a fresh glide from wherever we are now.
  useEffect(() => {
    if (!position) return

    const snapped = snapToLine(position, routeLine) ?? [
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
  }, [position, routeLine])

  // The glide itself.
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
        <View style={styles.dot} />
      </View>
    </Mapbox.MarkerView>
  )
})

const makeStyles = (t: Theme) => StyleSheet.create({
  halo: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(36,30,92,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: t.colors.brandDeep,
    borderWidth: 3,
    borderColor: t.colors.onBrand,
    ...t.shadow.soft,
  },
})
