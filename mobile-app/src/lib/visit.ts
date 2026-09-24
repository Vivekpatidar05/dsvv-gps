import AsyncStorage from '@react-native-async-storage/async-storage'

/**
 * The visit a place event belongs to.
 *
 * A random number made up on the phone, sent with each place event so the
 * database can tell "these places were seen in one visit" — which is what
 * "people who saw X went next to Y" is learned from. It is replaced after
 * three hours without use, so it links one visit and nothing more: not a
 * person, not a phone, not their next visit. Nothing else about the visitor
 * is stored with it.
 */

const KEY = 'dsvv-gps.visit'
const IDLE_MS = 3 * 60 * 60 * 1000

interface StoredVisit {
  id: string
  lastUsed: number
}

/**
 * A version 4 UUID.
 *
 * Math.random rather than a cryptographic source: Hermes ships no
 * crypto.getRandomValues, and nothing here needs to be unguessable — only
 * unlikely to collide, which 122 random bits are.
 */
export function randomUuid(): string {
  const hex: string[] = []
  for (let index = 0; index < 32; index += 1) {
    hex.push(Math.floor(Math.random() * 16).toString(16))
  }
  hex[12] = '4'
  hex[16] = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16)
  const s = hex.join('')
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`
}

let memory: StoredVisit | null = null

/** The current visit's id, starting a new visit after three idle hours. */
export async function currentVisitId(): Promise<string> {
  const now = Date.now()
  if (!memory) {
    try {
      const raw = await AsyncStorage.getItem(KEY)
      const parsed = raw ? (JSON.parse(raw) as Partial<StoredVisit>) : null
      if (parsed && typeof parsed.id === 'string' && typeof parsed.lastUsed === 'number') {
        memory = { id: parsed.id, lastUsed: parsed.lastUsed }
      }
    } catch {
      memory = null
    }
  }
  if (!memory || now - memory.lastUsed > IDLE_MS) {
    memory = { id: randomUuid(), lastUsed: now }
  } else {
    memory = { ...memory, lastUsed: now }
  }
  AsyncStorage.setItem(KEY, JSON.stringify(memory)).catch(() => undefined)
  return memory.id
}
