import { useCallback, useEffect, useState } from 'react'

/**
 * Wraps the browser's speechSynthesis so the admin can hear a narration script
 * before saving it.
 *
 * This is the same engine class the mobile app uses via expo-speech, so it is
 * a fair rehearsal — but the voices are whatever the operating system has
 * installed. Hindi is common; Sanskrit almost never is, which is why
 * `hasVoiceFor` exists rather than letting the button fail silently.
 */
export function useSpeechPreview() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  const [speakingLang, setSpeakingLang] = useState<string | null>(null)

  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window

  useEffect(() => {
    if (!supported) return

    // Voices load asynchronously in Chrome, so the first read is often empty.
    function loadVoices() {
      setVoices(window.speechSynthesis.getVoices())
    }

    loadVoices()
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices)

    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', loadVoices)
      window.speechSynthesis.cancel()
    }
  }, [supported])

  /** True if the OS has any voice for this language tag's base language. */
  const hasVoiceFor = useCallback(
    (lang: string) => {
      const base = lang.split('-')[0]
      return voices.some((voice) => voice.lang.toLowerCase().startsWith(base))
    },
    [voices],
  )

  const stop = useCallback(() => {
    if (!supported) return
    window.speechSynthesis.cancel()
    setSpeakingLang(null)
  }, [supported])

  const speak = useCallback(
    (text: string, lang: string) => {
      if (!supported || !text.trim()) return

      // Always cancel first: queuing is the default, so a second press would
      // otherwise wait for the first to finish.
      window.speechSynthesis.cancel()

      const utterance = new SpeechSynthesisUtterance(text)
      utterance.lang = lang

      const base = lang.split('-')[0]
      const match = voices.find((voice) => voice.lang.toLowerCase().startsWith(base))
      if (match) utterance.voice = match

      utterance.onend = () => setSpeakingLang(null)
      utterance.onerror = () => setSpeakingLang(null)

      setSpeakingLang(lang)
      window.speechSynthesis.speak(utterance)
    },
    [supported, voices],
  )

  return { supported, speak, stop, speakingLang, hasVoiceFor }
}
