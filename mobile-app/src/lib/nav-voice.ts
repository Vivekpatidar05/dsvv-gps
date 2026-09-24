import type { RouteStep } from './directions'
import type { NarrationLang } from './narration'

/**
 * Spoken turn-by-turn.
 *
 * A visitor walking an unfamiliar campus is looking at the path, not at the
 * phone — which is the whole argument for voice. Without it the app is a map
 * you have to keep checking; with it you can put the phone in your hand and
 * walk.
 *
 * Instructions are built here rather than read from the route, because the
 * route's own text is written to be read ("Turn left onto the footway") and
 * reads badly aloud. Speech wants the manoeuvre first and the distance in
 * front of it: "In 60 metres, turn left."
 */

/** Announce the turn is coming. Short, because a walk is not a motorway. */
export const FAR_METRES = 60
/** Announce the turn is now. */
export const NEAR_METRES = 18

export type Trigger = 'depart' | 'far' | 'near' | 'arrive' | 'reroute'

interface Phrases {
  bcp47: string
  depart: string
  arrive: (name: string) => string
  reroute: string
  /** "In 60 metres, …" wrapped around a manoeuvre. */
  inDistance: (metres: number, manoeuvre: string) => string
  manoeuvre: (type: string, modifier: string) => string
  /**
   * Guidance without looking: the turn as a clock direction, and the
   * distance in steps — "In about 20 steps, the path turns to your two
   * o'clock." Relative to the walker's body, so it needs no idea of north.
   */
  clockTurn: (hour: number) => string
  inSteps: (steps: number, turn: string) => string
}

const ENGLISH: Phrases = {
  bcp47: 'en-IN',
  depart: 'Start walking, and follow the route.',
  arrive: (name) => `You have arrived at ${name}.`,
  reroute: 'You have left the route. Finding a new one.',
  inDistance: (metres, manoeuvre) => `In ${metres} metres, ${manoeuvre}.`,
  manoeuvre: (type, modifier) => {
    if (type === 'arrive') return 'you arrive at your destination'
    if (type === 'depart') return 'start walking'
    switch (modifier) {
      case 'left':
        return 'turn left'
      case 'right':
        return 'turn right'
      case 'slight left':
        return 'bear left'
      case 'slight right':
        return 'bear right'
      case 'sharp left':
        return 'turn sharply left'
      case 'sharp right':
        return 'turn sharply right'
      case 'uturn':
        return 'turn around'
      default:
        return 'continue straight ahead'
    }
  },
  clockTurn: (hour) =>
    hour === 12
      ? 'the path goes straight on, at your twelve o’clock'
      : hour === 6
        ? 'the path turns back, at your six o’clock'
        : `the path turns to your ${hour} o’clock`,
  inSteps: (steps, turn) => `In about ${steps} ${steps === 1 ? 'step' : 'steps'}, ${turn}.`,
}

/**
 * Hindi is worth the effort here: it is the first language of most visitors to
 * this campus, and turn instructions are a vocabulary of about ten phrases
 * rather than free translation.
 */
const HINDI: Phrases = {
  bcp47: 'hi-IN',
  depart: 'चलना शुरू करें और रास्ते पर चलते रहें।',
  arrive: (name) => `आप ${name} पहुँच गए हैं।`,
  reroute: 'आप रास्ते से हट गए हैं। नया रास्ता बनाया जा रहा है।',
  inDistance: (metres, manoeuvre) => `${metres} मीटर आगे, ${manoeuvre}।`,
  manoeuvre: (type, modifier) => {
    if (type === 'arrive') return 'आप अपनी मंज़िल पर पहुँच जाएँगे'
    if (type === 'depart') return 'चलना शुरू करें'
    switch (modifier) {
      case 'left':
        return 'बाएँ मुड़ें'
      case 'right':
        return 'दाएँ मुड़ें'
      case 'slight left':
        return 'हल्का बाएँ मुड़ें'
      case 'slight right':
        return 'हल्का दाएँ मुड़ें'
      case 'sharp left':
        return 'तीखा बाएँ मुड़ें'
      case 'sharp right':
        return 'तीखा दाएँ मुड़ें'
      case 'uturn':
        return 'वापस मुड़ें'
      default:
        return 'सीधे चलते रहें'
    }
  },
  clockTurn: (hour) =>
    hour === 12
      ? 'रास्ता सीधा आगे है, आपकी बारह बजे की दिशा में'
      : hour === 6
        ? 'रास्ता पीछे की ओर मुड़ता है, आपकी छह बजे की दिशा में'
        : `रास्ता आपकी ${hour} बजे की दिशा में मुड़ता है`,
  inSteps: (steps, turn) => `लगभग ${steps} कदम बाद, ${turn}।`,
}

const BY_LANG: Record<NarrationLang, Phrases> = {
  en: ENGLISH,
  hi: HINDI,
}

export function phrasesFor(lang: NarrationLang): Phrases {
  return BY_LANG[lang] ?? ENGLISH
}

/** Rounded to something a person would say — nobody announces 63 metres. */
function friendlyMetres(metres: number): number {
  if (metres >= 100) return Math.round(metres / 50) * 50
  if (metres >= 30) return Math.round(metres / 10) * 10
  return Math.max(5, Math.round(metres / 5) * 5)
}

/**
 * The sentence to speak, or null when this trigger has nothing to say.
 *
 * Kept pure so it can be checked without a device: every phrase the app can
 * utter is a function of the step, the trigger and the language, and nothing
 * else.
 */
/**
 * Clock-face guidance for one turn: the clock hour of the turn relative to
 * the way the walker is going, and the steps to it. Null to speak normally.
 */
export interface ClockGuidance {
  hour: number
  steps: number
}

export function buildUtterance(
  trigger: Trigger,
  lang: NarrationLang,
  options: {
    step?: RouteStep | null
    metres?: number
    destination?: string
    clock?: ClockGuidance | null
  },
): string | null {
  const phrases = phrasesFor(lang)
  // An arrival is said the same way either way: there is no turn to place.
  const clock = options.step && options.step.type !== 'arrive' ? (options.clock ?? null) : null

  switch (trigger) {
    case 'depart':
      return phrases.depart
    case 'reroute':
      return phrases.reroute
    case 'arrive':
      return phrases.arrive(options.destination ?? '')
    case 'far': {
      if (!options.step || options.metres === undefined) return null
      if (clock) return phrases.inSteps(clock.steps, phrases.clockTurn(clock.hour))
      const manoeuvre = phrases.manoeuvre(options.step.type, options.step.modifier)
      return phrases.inDistance(friendlyMetres(options.metres), manoeuvre)
    }
    case 'near': {
      if (!options.step) return null
      const manoeuvre = clock
        ? phrases.clockTurn(clock.hour)
        : phrases.manoeuvre(options.step.type, options.step.modifier)
      // Capitalised for English; harmless for Devanagari, which has no case.
      return `${manoeuvre.charAt(0).toUpperCase()}${manoeuvre.slice(1)}${lang === 'hi' ? '।' : '.'}`
    }
    default:
      return null
  }
}

/** The language a phone is asked to speak in. */
export function bcp47For(lang: NarrationLang): string {
  return phrasesFor(lang).bcp47
}
