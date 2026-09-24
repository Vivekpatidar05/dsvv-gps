import { useCallback, useEffect, useRef, useState } from 'react'
import { Accelerometer, Barometer } from 'expo-sensors'
import { FloorTracker } from '@/lib/indoor'
import { StepDetector } from '@/lib/step-detector'

/**
 * Following a walk indoors, where GPS cannot help: distance from counted
 * steps, and the floor from the barometer.
 *
 * Many phones have a barometer; many cheaper ones do not. Without one,
 * `floor` stays null and the screen asks the visitor to say which floor they
 * have reached — the honest answer rather than a guess.
 */
export interface IndoorWalk {
  /** Metres walked since the last `restartDistance()`. */
  metres: number
  /** The floor the barometer reads, or null with no barometer. */
  floor: number | null
  hasBarometer: boolean
  /** Counts distance from zero again — at the start of each leg. */
  restartDistance: () => void
  /** Tells the barometer which floor the visitor is on now. */
  setFloor: (floor: number) => void
}

const SAMPLE_MS = 20
/** How often the walked distance is passed to the screen. */
const PUBLISH_MS = 400

export function useIndoorWalk(active: boolean, startFloor: number): IndoorWalk {
  const [metres, setMetres] = useState(0)
  const [floor, setFloorState] = useState<number | null>(null)
  const [hasBarometer, setHasBarometer] = useState(false)

  const walkedRef = useRef(0)
  const trackerRef = useRef(new FloorTracker(startFloor))
  const startFloorRef = useRef(startFloor)
  startFloorRef.current = startFloor

  useEffect(() => {
    if (!active) return
    let cancelled = false
    let steps: { remove: () => void } | null = null
    let pressure: { remove: () => void } | null = null
    let timer: ReturnType<typeof setInterval> | null = null
    const detector = new StepDetector()
    walkedRef.current = 0
    trackerRef.current = new FloorTracker(startFloorRef.current)
    setMetres(0)

    async function start() {
      try {
        if (await Accelerometer.isAvailableAsync()) {
          if (cancelled) return
          Accelerometer.setUpdateInterval(SAMPLE_MS)
          steps = Accelerometer.addListener(({ x, y, z }) => {
            const step = detector.push(Date.now(), x, y, z)
            if (step) walkedRef.current += step.length
          })
          timer = setInterval(() => setMetres(walkedRef.current), PUBLISH_MS)
        }
      } catch {
        // No step counting: the screen still shows each leg and a Next button.
      }
      try {
        const barometer = await Barometer.isAvailableAsync()
        if (cancelled) return
        setHasBarometer(barometer)
        if (barometer) {
          Barometer.setUpdateInterval(500)
          pressure = Barometer.addListener(({ pressure: hectopascals }) => {
            const reading = trackerRef.current.push(hectopascals, Date.now())
            setFloorState(reading)
          })
        }
      } catch {
        setHasBarometer(false)
      }
    }

    void start()
    return () => {
      cancelled = true
      steps?.remove()
      pressure?.remove()
      if (timer) clearInterval(timer)
    }
  }, [active])

  const restartDistance = useCallback(() => {
    walkedRef.current = 0
    setMetres(0)
  }, [])

  const setFloor = useCallback((next: number) => {
    trackerRef.current.reset(next)
    setFloorState(next)
  }, [])

  return { metres, floor: hasBarometer ? floor : null, hasBarometer, restartDistance, setFloor }
}
