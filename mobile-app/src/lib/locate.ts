import * as Location from 'expo-location'

/**
 * A position, without the possibility of waiting forever.
 *
 * The shape of this matters, and it was got wrong once already.
 *
 * `getCurrentPositionAsync({})` is what this app has always used and what
 * works on the handsets it runs on. The only thing wrong with it is that it
 * offers no upper bound: on a device that cannot produce a fix it neither
 * resolves nor rejects, and a screen that awaits it before drawing anything
 * hangs with nothing said. So it is still the primary path, exactly as it
 * was, with a timeout wrapped around it and nothing else changed.
 *
 * An earlier attempt replaced it with a provider dance — enable the network
 * provider, then race a watch — on the theory that the call was being asked
 * the wrong way. That theory was wrong, and the replacement removed every
 * location feature in the app. The lesson is recorded here because the
 * temptation to be clever in this file is what caused the outage: anything
 * novel belongs *after* the call that is known to work, never in front of it.
 */

/** Purely a hang guard. Generous, because a cold GPS start is legitimately slow. */
const DEFAULT_TIMEOUT_MS = 20000

export type LocateFailure = 'services-off' | 'no-fix'

export interface LocateResult {
  position: Location.LocationObject | null
  /** True when the fix came from the cache rather than a live reading. */
  stale: boolean
  /** Why there is no position, when there is none. */
  reason?: LocateFailure
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    let settled = false
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      resolve(null)
    }, ms)

    promise
      .then((value) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        resolve(value)
      })
      .catch(() => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        resolve(null)
      })
  })
}

/** A position, or a reason there is none. Never hangs. */
export async function locateNow(
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<LocateResult> {
  // The call that has always worked, unchanged but bounded.
  const fresh = await withTimeout(Location.getCurrentPositionAsync({}), timeoutMs)
  if (fresh) return { position: fresh, stale: false }

  // Whatever the system already knows is far better than nothing.
  const cached = await withTimeout(Location.getLastKnownPositionAsync(), 3000)
  if (cached) return { position: cached, stale: true }

  // Only now, having failed, is it worth asking whether location is on at
  // all — and worth prompting for the network provider, which helps a
  // GPS-only handset indoors. Both are strictly recovery, so neither can
  // stand between a working device and its fix.
  const servicesOn = await withTimeout(Location.hasServicesEnabledAsync(), 3000)
  if (servicesOn === false) return { position: null, stale: false, reason: 'services-off' }

  await withTimeout(Location.enableNetworkProviderAsync(), 10000)

  const retried = await withTimeout(Location.getCurrentPositionAsync({}), 12000)
  if (retried) return { position: retried, stale: false }

  const late = await withTimeout(Location.getLastKnownPositionAsync(), 2000)
  if (late) return { position: late, stale: true }

  return { position: null, stale: false, reason: 'no-fix' }
}
