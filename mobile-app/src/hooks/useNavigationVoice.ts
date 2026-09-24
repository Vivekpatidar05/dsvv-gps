import { useCallback, useEffect, useRef, useState } from 'react'
import * as Speech from 'expo-speech'
import * as Haptics from 'expo-haptics'
import AsyncStorage from '@react-native-async-storage/async-storage'
import type { RouteStep } from '@/lib/directions'
import type { NarrationLang } from '@/lib/narration'
import { useI18n } from '@/lib/i18n'
import {
  bcp47For,
  buildUtterance,
  FAR_METRES,
  NEAR_METRES,
  type ClockGuidance,
  type Trigger,
} from '@/lib/nav-voice'

const MUTE_KEY = 'dsvv-gps.navigation-muted'

interface Options {
  /** Only speaks while actually walking a route. */
  active: boolean
  step: RouteStep | null
  stepIndex: number
  /** Distance along the route to the current manoeuvre. */
  metresToTurn: number | null
  arrived: boolean
  rerouting: boolean
  destination: string
  /**
   * Guidance without looking: the current turn as a clock hour and a count
   * of steps. Null speaks the turns the usual way.
   */
  clock?: ClockGuidance | null
}

export interface NavigationVoice {
  muted: boolean
  toggleMuted: () => void
  lang: NarrationLang
  /** Speak the current instruction again, for the repeat button. */
  repeat: () => void
}

/**
 * Speaks the route as it is walked.
 *
 * Each announcement fires at most once per step, tracked by a key of step
 * index and trigger. Without that guard a phone reporting a fix every second
 * would repeat "turn left" sixty times while the walker covered the last
 * twenty metres — which is how voice guidance becomes the first thing anyone
 * switches off.
 *
 * Distances come from the caller measured *along the route*, not straight
 * line, so "in 40 metres" stays true around a bend.
 */
export function useNavigationVoice({
  active,
  step,
  stepIndex,
  metresToTurn,
  arrived,
  rerouting,
  destination,
  clock = null,
}: Options): NavigationVoice {
  const [muted, setMuted] = useState(false)
  /**
   * Turns are spoken in the language the interface is in, read live rather
   * than from storage: someone who switches to Hindi and then walks somewhere
   * should be told "बाएँ मुड़ें", without the app needing a restart.
   */
  const lang: NarrationLang = useI18n().lang

  /** Keys of everything already said, so nothing is said twice. */
  const spoken = useRef(new Set<string>())
  const mutedRef = useRef(muted)
  mutedRef.current = muted

  useEffect(() => {
    let cancelled = false
    AsyncStorage.getItem(MUTE_KEY)
      .then((storedMute) => {
        if (cancelled) return
        if (storedMute !== null) setMuted(storedMute === 'true')
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  // Read at the moment of speaking, so the step count is the current one.
  const clockRef = useRef(clock)
  clockRef.current = clock

  const say = useCallback(
    (trigger: Trigger, options: { step?: RouteStep | null; metres?: number }) => {
      if (mutedRef.current) return
      const line = buildUtterance(trigger, lang, {
        ...options,
        destination,
        clock: clockRef.current,
      })
      if (!line) return

      // Cut off whatever was mid-sentence: an instruction that has been
      // overtaken by the next one is worse than silence.
      Speech.stop().catch(() => undefined)
      Speech.speak(line, { language: bcp47For(lang), rate: 0.98 })
    },
    [lang, destination],
  )

  const once = useCallback(
    (key: string, trigger: Trigger, options: { step?: RouteStep | null; metres?: number }) => {
      if (spoken.current.has(key)) return
      spoken.current.add(key)
      say(trigger, options)
    },
    [say],
  )

  // Reset when a walk starts, so leaving and restarting speaks again.
  useEffect(() => {
    if (active) {
      spoken.current.clear()
    } else {
      Speech.stop().catch(() => undefined)
    }
  }, [active])

  // Departure.
  useEffect(() => {
    if (!active) return
    once('depart', 'depart', {})
  }, [active, once])

  // Approaching a turn, then reaching it.
  useEffect(() => {
    if (!active || !step || metresToTurn === null || arrived) return

    if (metresToTurn <= NEAR_METRES) {
      const key = `near:${stepIndex}`
      if (!spoken.current.has(key)) {
        // A tap on the wrist at the moment of the turn, for a visitor who is
        // looking at the path rather than the screen.
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined)
      }
      once(key, 'near', { step })
      return
    }

    if (metresToTurn <= FAR_METRES) {
      once(`far:${stepIndex}`, 'far', { step, metres: metresToTurn })
    }
  }, [active, step, stepIndex, metresToTurn, arrived, once])

  // Arrival.
  useEffect(() => {
    if (!active || !arrived) return
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
    once('arrive', 'arrive', {})
  }, [active, arrived, once])

  // Re-planning. Keyed on nothing, so each new departure from the route says
  // it again — but the flag only rises once per re-plan.
  useEffect(() => {
    if (!active || !rerouting) return
    say('reroute', {})
    // Everything already announced belongs to a route that no longer exists.
    spoken.current.clear()
    spoken.current.add('depart')
  }, [active, rerouting, say])

  useEffect(() => {
    return () => {
      Speech.stop().catch(() => undefined)
    }
  }, [])

  const toggleMuted = useCallback(() => {
    setMuted((current) => {
      const next = !current
      AsyncStorage.setItem(MUTE_KEY, String(next)).catch(() => undefined)
      if (next) Speech.stop().catch(() => undefined)
      return next
    })
  }, [])

  const repeat = useCallback(() => {
    if (!step) return
    if (metresToTurn !== null && metresToTurn > NEAR_METRES) {
      say('far', { step, metres: metresToTurn })
    } else {
      say('near', { step })
    }
  }, [step, metresToTurn, say])

  return { muted, toggleMuted, lang, repeat }
}
