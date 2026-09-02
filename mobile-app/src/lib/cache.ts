import AsyncStorage from '@react-native-async-storage/async-storage'

/**
 * Bump when a cached shape changes. Old entries are then ignored rather than
 * deserialised into something the app no longer understands — a silent crash
 * on launch would be far worse than one slow first load.
 */
const CACHE_VERSION = 'v1'
const PREFIX = `dsvv-gps.cache.${CACHE_VERSION}.`

export interface CacheEntry<T> {
  data: T
  cachedAt: number
}

export async function readCache<T>(key: string): Promise<CacheEntry<T> | null> {
  try {
    const raw = await AsyncStorage.getItem(PREFIX + key)
    if (!raw) return null

    const parsed = JSON.parse(raw) as CacheEntry<T>
    if (typeof parsed?.cachedAt !== 'number') return null
    return parsed
  } catch {
    // Corrupt or unreadable entry — behave as a cache miss rather than
    // breaking the screen that asked for it.
    return null
  }
}

export async function writeCache<T>(key: string, data: T): Promise<void> {
  try {
    await AsyncStorage.setItem(PREFIX + key, JSON.stringify({ data, cachedAt: Date.now() }))
  } catch {
    // AsyncStorage is capped on Android. Failing to cache is not worth
    // surfacing — the app already has the data it just fetched.
  }
}

/**
 * Every key this app owns, including versions it no longer reads.
 *
 * Never rejects: it is wired straight to a button's onPress, where a rejection
 * is an unhandled promise and the tap simply appears to do nothing.
 */
export async function clearCache(): Promise<void> {
  try {
    const keys = await AsyncStorage.getAllKeys()
    const ours = keys.filter((key) => key.startsWith('dsvv-gps.cache.'))
    if (ours.length > 0) await AsyncStorage.multiRemove(ours)
  } catch {
    // Nothing readable to clear is the outcome the caller wanted anyway.
  }
}

/** Rough size of the cached content, for the offline screen's readout. */
export async function cacheSummary(): Promise<{ entries: number; bytes: number }> {
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(PREFIX))
    if (keys.length === 0) return { entries: 0, bytes: 0 }

    const pairs = await AsyncStorage.multiGet(keys)
    const bytes = pairs.reduce((total, [, value]) => total + (value?.length ?? 0), 0)
    return { entries: keys.length, bytes }
  } catch {
    return { entries: 0, bytes: 0 }
  }
}
