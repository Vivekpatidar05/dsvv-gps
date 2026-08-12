import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AppState } from 'react-native'
import { useFocusEffect } from 'expo-router'
import * as Speech from 'expo-speech'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { buildTracks, chunkForSpeech, type NarrationLang, type NarrationTrack } from '@/lib/narration'

const LANG_KEY = 'dsvv-gps.narration-language'
const AUTOPLAY_KEY = 'dsvv-gps.narration-autoplay'

interface UseAudioGuideOptions {
  description: string | null
  descriptionHi: string | null
  descriptionSa: string | null
  /** Waits for the record to load before autoplay can fire. */
  ready: boolean
}

export interface AudioGuide {
  tracks: NarrationTrack[]
  active: NarrationTrack | null
  speaking: boolean
  /** False when the phone has no voice installed for the chosen language. */
  voiceAvailable: boolean
  autoPlay: boolean
  selectLanguage: (lang: NarrationLang) => void
  toggle: () => void
  stop: () => void
  setAutoPlay: (value: boolean) => void
}

/**
 * Drives expo-speech for a detail screen.
 *
 * Two platform facts shape this:
 *
 * 1. `Speech.pause()` is iOS-only, and Android is the target platform, so the
 *    control is play/stop rather than play/pause. Offering a pause button that
 *    silently does nothing on the one platform being tested would be worse
 *    than not offering it.
 * 2. Speech keeps playing after a screen unmounts unless explicitly stopped —
 *    walking away from a building would otherwise leave a disembodied voice
 *    describing it.
 */
export function useAudioGuide({
  description,
  descriptionHi,
  descriptionSa,
  ready,
}: UseAudioGuideOptions): AudioGuide {
  const tracks = useMemo(
    () => buildTracks(description, descriptionHi, descriptionSa),
    [description, descriptionHi, descriptionSa],
  )

  const [langPreference, setLangPreference] = useState<NarrationLang | null>(null)
  const [speaking, setSpeaking] = useState(false)
  const [voiceAvailable, setVoiceAvailable] = useState(true)
  const [autoPlay, setAutoPlayState] = useState(true)
  const [preferencesLoaded, setPreferencesLoaded] = useState(false)

  /**
   * Bumped whenever playback should abandon what it was doing. Chunks are
   * spoken by chaining onDone callbacks, and those callbacks cannot be
   * unsubscribed — so each one checks whether it still belongs to the current
   * run before queuing the next chunk.
   */
  const runIdRef = useRef(0)
  const autoPlayedForRef = useRef<string | null>(null)

  const active = useMemo(() => {
    if (tracks.length === 0) return null
    return tracks.find((track) => track.lang === langPreference) ?? tracks[0]
  }, [tracks, langPreference])

  // Restore the visitor's last choice — someone reading in Hindi should not
  // reselect it at every building.
  useEffect(() => {
    let cancelled = false

    Promise.all([AsyncStorage.getItem(LANG_KEY), AsyncStorage.getItem(AUTOPLAY_KEY)])
      .then(([storedLang, storedAutoPlay]) => {
        if (cancelled) return
        if (storedLang === 'en' || storedLang === 'hi' || storedLang === 'sa') {
          setLangPreference(storedLang)
        }
        if (storedAutoPlay !== null) setAutoPlayState(storedAutoPlay === 'true')
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setPreferencesLoaded(true)
      })

    return () => {
      cancelled = true
    }
  }, [])

  const stop = useCallback(() => {
    runIdRef.current += 1
    setSpeaking(false)
    Speech.stop().catch(() => undefined)
  }, [])

  const play = useCallback(
    (track: NarrationTrack) => {
      runIdRef.current += 1
      const runId = runIdRef.current

      // Android reports about 4000; the fallback guards against the constant
      // being undefined on some device, where a NaN comparison would silently
      // stop chunking and long narration would fail to speak at all.
      const limit = Speech.maxSpeechInputLength || 3800
      const chunks = chunkForSpeech(track.text, limit)
      setSpeaking(true)

      const speakChunk = (index: number) => {
        if (runId !== runIdRef.current) return
        if (index >= chunks.length) {
          setSpeaking(false)
          return
        }

        Speech.speak(chunks[index], {
          language: track.bcp47,
          // Slightly under normal pace: this is a visitor listening while
          // walking and looking around, not following a recording.
          rate: 0.95,
          onDone: () => speakChunk(index + 1),
          onError: () => {
            if (runId === runIdRef.current) setSpeaking(false)
          },
        })
      }

      Speech.stop()
        .catch(() => undefined)
        .finally(() => speakChunk(0))
    },
    [],
  )

  // Warn when the phone has no voice for this language. Android ships Hindi
  // widely and Sanskrit almost never.
  useEffect(() => {
    if (!active) return
    let cancelled = false

    Speech.getAvailableVoicesAsync()
      .then((voices) => {
        if (cancelled) return
        const base = active.bcp47.split('-')[0].toLowerCase()
        setVoiceAvailable(
          voices.length === 0 ||
            voices.some((voice) => voice.language?.toLowerCase().startsWith(base)),
        )
      })
      .catch(() => {
        // Some devices reject the query outright; assume it will work rather
        // than showing a warning we cannot substantiate.
        if (!cancelled) setVoiceAvailable(true)
      })

    return () => {
      cancelled = true
    }
  }, [active])

  // Auto-play once per record, never again on re-render.
  useEffect(() => {
    if (!ready || !preferencesLoaded || !autoPlay || !active) return
    if (autoPlayedForRef.current === active.text) return

    autoPlayedForRef.current = active.text
    play(active)
  }, [ready, preferencesLoaded, autoPlay, active, play])

  // Stop when the screen loses focus. Without this, navigating back leaves the
  // narration playing over the map.
  useFocusEffect(
    useCallback(() => {
      return () => {
        runIdRef.current += 1
        setSpeaking(false)
        Speech.stop().catch(() => undefined)
      }
    }, []),
  )

  // Stop when the app goes to the background — a phone in a pocket should not
  // keep talking.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') stop()
    })
    return () => subscription.remove()
  }, [stop])

  const selectLanguage = useCallback(
    (lang: NarrationLang) => {
      setLangPreference(lang)
      AsyncStorage.setItem(LANG_KEY, lang).catch(() => undefined)

      const next = tracks.find((track) => track.lang === lang)
      if (!next) return

      // Switching language mid-sentence restarts in the new one, which is what
      // tapping a language tab plainly means.
      autoPlayedForRef.current = next.text
      play(next)
    },
    [tracks, play],
  )

  const toggle = useCallback(() => {
    if (speaking) {
      stop()
      return
    }
    if (active) {
      autoPlayedForRef.current = active.text
      play(active)
    }
  }, [speaking, active, play, stop])

  const setAutoPlay = useCallback(
    (value: boolean) => {
      setAutoPlayState(value)
      AsyncStorage.setItem(AUTOPLAY_KEY, String(value)).catch(() => undefined)
      if (!value) stop()
    },
    [stop],
  )

  return {
    tracks,
    active,
    speaking,
    voiceAvailable,
    autoPlay,
    selectLanguage,
    toggle,
    stop,
    setAutoPlay,
  }
}
