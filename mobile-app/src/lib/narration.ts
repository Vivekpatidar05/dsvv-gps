export type NarrationLang = 'en' | 'hi' | 'sa'

export interface NarrationTrack {
  lang: NarrationLang
  /** Shown on the language tab, in that language's own script. */
  label: string
  /** BCP-47 tag handed to the text-to-speech engine. */
  bcp47: string
  text: string
}

const DEFINITIONS: { lang: NarrationLang; label: string; bcp47: string }[] = [
  { lang: 'en', label: 'English', bcp47: 'en-IN' },
  { lang: 'hi', label: 'हिन्दी', bcp47: 'hi-IN' },
  { lang: 'sa', label: 'संस्कृतम्', bcp47: 'sa-IN' },
]

/**
 * Builds the list of tracks that actually have a script.
 *
 * Languages with no text are omitted rather than shown disabled: an admin who
 * has not written the Sanskrit yet should not produce a tab that does nothing
 * when a visitor taps it.
 */
export function buildTracks(
  en: string | null,
  hi: string | null,
  sa: string | null,
): NarrationTrack[] {
  const byLang: Record<NarrationLang, string | null> = { en, hi, sa }

  return DEFINITIONS.filter((definition) => (byLang[definition.lang] ?? '').trim() !== '').map(
    (definition) => ({
      ...definition,
      text: (byLang[definition.lang] ?? '').trim(),
    }),
  )
}

/**
 * Splits narration into pieces the speech engine will accept.
 *
 * Android's text-to-speech rejects anything past a few thousand characters, and
 * a heritage description can run long. Splitting on sentence ends — including
 * the Devanagari danda `।`, which Hindi and Sanskrit use where English uses a
 * full stop — keeps each piece speakable and the joins inaudible. Splitting
 * mid-sentence would put an unnatural pause in the middle of a phrase.
 */
export function chunkForSpeech(text: string, maxLength: number): string[] {
  const clean = text.trim()
  if (clean.length <= maxLength) return [clean]

  const sentences = clean.match(/[^.!?।]+[.!?।]*\s*/g) ?? [clean]
  const chunks: string[] = []
  let current = ''

  for (const sentence of sentences) {
    if (current.length + sentence.length > maxLength && current !== '') {
      chunks.push(current.trim())
      current = ''
    }

    // A single sentence longer than the limit is rare but must not be dropped;
    // fall back to a hard split on width.
    if (sentence.length > maxLength) {
      for (let index = 0; index < sentence.length; index += maxLength) {
        chunks.push(sentence.slice(index, index + maxLength).trim())
      }
      continue
    }

    current += sentence
  }

  if (current.trim() !== '') chunks.push(current.trim())
  return chunks.filter((chunk) => chunk !== '')
}
