import AsyncStorage from '@react-native-async-storage/async-storage'

/**
 * The group this phone is in, kept in AsyncStorage so that closing and
 * reopening the app — or Android waking it in the background to deliver a
 * location — finds the same group again until it expires.
 */

export interface StoredGroup {
  code: string
  /** Random per phone per group; the key other phones know this one by. */
  memberId: string
  name: string
  stepFree: boolean
  startedAt: number
  /** Sharing stops by itself at this time. */
  expiresAt: number
  /** Whether sharing continues with the screen off. */
  background: boolean
}

const KEY = 'dsvv-gps.group'
/** How long a group lasts from when it is started or joined. */
export const GROUP_HOURS = 3

function isStoredGroup(value: unknown): value is StoredGroup {
  if (typeof value !== 'object' || value === null) return false
  const group = value as Partial<StoredGroup>
  return (
    typeof group.code === 'string' &&
    typeof group.memberId === 'string' &&
    typeof group.name === 'string' &&
    typeof group.stepFree === 'boolean' &&
    typeof group.startedAt === 'number' &&
    typeof group.expiresAt === 'number' &&
    typeof group.background === 'boolean'
  )
}

/** The current group, or null — including when the stored one has expired. */
export async function readStoredGroup(now = Date.now()): Promise<StoredGroup | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    if (!isStoredGroup(parsed)) return null
    return now < parsed.expiresAt ? parsed : null
  } catch {
    return null
  }
}

export async function writeStoredGroup(group: StoredGroup | null): Promise<void> {
  try {
    if (group) await AsyncStorage.setItem(KEY, JSON.stringify(group))
    else await AsyncStorage.removeItem(KEY)
  } catch {
    // The group still works for this session; it just will not survive a restart.
  }
}

const NAME_KEY = 'dsvv-gps.group-name'

/** The name this phone last used in a group, to offer again. */
export async function readLastName(): Promise<string> {
  try {
    return (await AsyncStorage.getItem(NAME_KEY)) ?? ''
  } catch {
    return ''
  }
}

export async function writeLastName(name: string): Promise<void> {
  try {
    await AsyncStorage.setItem(NAME_KEY, name)
  } catch {
    // Only a convenience.
  }
}
