/**
 * First drafts of Hindi text, for staff to correct — never published as they
 * come.
 *
 * Two engines, tried in order:
 *
 *   1. The browser's own translator (the Translator API in recent Chrome and
 *      Edge). It runs on the computer; the text goes nowhere.
 *   2. MyMemory (mymemory.translated.net), a free translation service with no
 *      key, for browsers without one. The English is sent to it — it is
 *      public page content in any case — in pieces of under 500 characters,
 *      its limit per request. Anonymous use is limited to a few thousand
 *      characters a day.
 *
 * If neither answers, the caller offers Google Translate in a new tab.
 */

export type TranslateEngine = 'browser' | 'mymemory'

export interface Translation {
  text: string
  engine: TranslateEngine
}

interface BrowserTranslator {
  translate(text: string): Promise<string>
  destroy?: () => void
}

interface BrowserTranslatorApi {
  availability(options: { sourceLanguage: string; targetLanguage: string }): Promise<string>
  create(options: { sourceLanguage: string; targetLanguage: string }): Promise<BrowserTranslator>
}

/** Rejects if `promise` has not settled within `ms`. */
function within<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timed out')), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error: unknown) => {
        clearTimeout(timer)
        reject(error instanceof Error ? error : new Error(String(error)))
      },
    )
  })
}

async function viaBrowser(text: string): Promise<string | null> {
  const api = (globalThis as unknown as { Translator?: BrowserTranslatorApi }).Translator
  if (!api) return null
  try {
    const options = { sourceLanguage: 'en', targetLanguage: 'hi' }
    // Only a language pack already on this computer. Asking for one that is
    // not ('downloadable') starts a download of tens of megabytes that can
    // take minutes — or, without a fresh click, never finish — while the
    // person waits on "Drafting…". The service answers in a second instead.
    if ((await within(api.availability(options), 3_000)) !== 'available') return null
    const translator = await within(api.create(options), 8_000)
    try {
      const result = (await within(translator.translate(text), 15_000)).trim()
      return result === '' ? null : result
    } finally {
      translator.destroy?.()
    }
  } catch {
    // Not allowed without a click, slow, or failed: the service will do.
    return null
  }
}

/** MyMemory's limit is 500 bytes a request; Devanagari is not the input, English is. */
const PIECE_CHARACTERS = 450

/** Splits text into pieces under the limit, at sentence ends where possible. */
export function splitForTranslation(text: string, limit = PIECE_CHARACTERS): string[] {
  const pieces: string[] = []
  let rest = text.trim()
  while (rest.length > limit) {
    const window = rest.slice(0, limit)
    const cut = Math.max(
      window.lastIndexOf('. '),
      window.lastIndexOf('? '),
      window.lastIndexOf('! '),
      window.lastIndexOf('\n'),
    )
    const at = cut > limit * 0.4 ? cut + 1 : Math.max(window.lastIndexOf(' '), Math.floor(limit * 0.8))
    pieces.push(rest.slice(0, at).trim())
    rest = rest.slice(at).trim()
  }
  if (rest !== '') pieces.push(rest)
  return pieces
}

/** MyMemory answers with HTML entities (&#39;) in places; the page wants the characters. */
function decodeEntities(text: string): string {
  if (typeof DOMParser === 'undefined') return text
  return new DOMParser().parseFromString(text, 'text/html').documentElement.textContent ?? text
}

async function viaMyMemory(text: string): Promise<string> {
  const translated: string[] = []
  for (const piece of splitForTranslation(text)) {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(piece)}&langpair=en|hi`
    let response: Response
    try {
      response = await fetch(url, { signal: AbortSignal.timeout(12_000) })
    } catch {
      throw new Error('The translation service did not answer.')
    }
    if (!response.ok) throw new Error(`The translation service answered ${response.status}.`)
    const body = (await response.json()) as {
      responseStatus?: number | string
      responseData?: { translatedText?: string }
    }
    const result = body.responseData?.translatedText ?? ''
    if (Number(body.responseStatus) !== 200 || result === '' || /MYMEMORY WARNING|QUERY LENGTH LIMIT/i.test(result)) {
      throw new Error('The free translation service has reached its limit for today.')
    }
    translated.push(decodeEntities(result).trim())
  }
  return translated.join(' ')
}

export async function draftHindi(english: string): Promise<Translation> {
  const text = english.trim()
  if (text === '') throw new Error('Write the English first.')
  const local = await viaBrowser(text)
  if (local) return { text: local, engine: 'browser' }
  return { text: await viaMyMemory(text), engine: 'mymemory' }
}

/** Google Translate with the text filled in, for when no engine answers. */
export function googleTranslateLink(english: string): string {
  return `https://translate.google.com/?sl=en&tl=hi&op=translate&text=${encodeURIComponent(english.trim().slice(0, 4500))}`
}
