import { useEffect, useRef, useState } from 'react'
import type { Position } from '@/lib/route-progress'

/**
 * Draws a polyline onto the map progressively instead of snapping it on.
 *
 * Returns a growing prefix of the line over `durationMs`, with the tip
 * interpolated along the current segment so the end advances smoothly rather
 * than vertex by vertex. Re-runs whenever the line itself changes identity,
 * which is exactly when a new route has been computed and deserves the
 * flourish. Pass null to render nothing.
 */
export function useLineReveal(
  line: Position[] | null,
  durationMs = 750,
): Position[] | null {
  const [drawn, setDrawn] = useState<Position[] | null>(line)
  const frameRef = useRef<number | null>(null)

  useEffect(() => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)

    if (!line || line.length < 2) {
      setDrawn(line)
      return
    }

    const started = Date.now()
    const segments = line.length - 1

    const tick = () => {
      const progress = Math.min(1, (Date.now() - started) / durationMs)
      // Ease out, so the line leaps from the origin and settles at the
      // destination — the same grammar as every other motion in the app.
      const eased = 1 - (1 - progress) ** 3
      const along = eased * segments

      const whole = Math.floor(along)
      const partial = along - whole

      const prefix = line.slice(0, whole + 1)
      if (whole < segments && partial > 0) {
        const [fromLng, fromLat] = line[whole]
        const [toLng, toLat] = line[whole + 1]
        prefix.push([fromLng + (toLng - fromLng) * partial, fromLat + (toLat - fromLat) * partial])
      }
      setDrawn(prefix)

      if (progress < 1) frameRef.current = requestAnimationFrame(tick)
    }

    // Start from a zero-length stub so the first painted frame is the origin,
    // not the whole line flashing once before the animation begins.
    setDrawn([line[0], line[0]])
    frameRef.current = requestAnimationFrame(tick)

    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
    }
  }, [line, durationMs])

  return drawn
}
