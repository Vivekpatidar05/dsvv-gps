import * as Location from 'expo-location'

/**
 * Getting a position on Android, reliably.
 *
 * `getCurrentPositionAsync` is not fit to be awaited on its own. It can
 * neither resolve nor reject: with the system location mode set to "Device
 * only", or indoors where GPS alone never locks, it simply never comes back.
 * A screen that waits for it before showing anything then hangs with no
 * error — and bounding it only converts the hang into "could not get your
 * location" on a phone whose location is switched on and permitted, which is
 * worse, because it blames the visitor for something the app failed to ask
 * for.
 *
 * What actually gets a fix:
 *
 * 1. Check location is on at all, so "it's off" is never reported as "we
 *    could not find you".
 * 2. Ask Android to turn the network provider on. This is the whole problem
 *    on a handset set to GPS-only: there is no satellite lock indoors and no
 *    other provider is permitted to answer. `enableNetworkProviderAsync`
 *    raises the system dialog that fixes it.
 * 3. Take the last known position immediately — usually seconds old, and
 *    good enough to route from while a better fix arrives.
 * 4. Otherwise watch for the first fix from any provider. `watchPositionAsync`
 *    delivers as soon as anything reports, where `getCurrentPositionAsync`
 *    waits for a single provider to satisfy the requested accuracy.
 *
 * Every step is bounded, so this returns an answer or a reason. It never
 * hangs.
 */

/** Long enough for a real fix outdoors, short enough not to feel broken. */
const DEFAULT_TIMEOUT_MS = 12000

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

/**
 * The first fix any provider produces, or null within `ms`.
 *
 * A subscription rather than a one-shot request: on Android the fused
 * provider frequently delivers through a watch when a single request for the
 * same accuracy never completes.
 */
function firstFix(
  accuracy: Location.LocationAccuracy,
  ms: number,
): Promise<Location.LocationObject | null> {
  return new Promise((resolve) => {
    let subscription: Location.LocationSubscription | null = null
    let settled = false

    const finish = (value: Location.LocationObject | null) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      subscription?.remove()
      resolve(value)
    }

    const timer = setTimeout(() => finish(null), ms)

    Location.watchPositionAsync(
      { accuracy, distanceInterval: 0, timeInterval: 1000 },
      (position) => finish(position),
    )
      .then((handle) => {
        subscription = handle
        // The fix may already have arrived and removed nothing.
        if (settled) handle.remove()
      })
      .catch(() => finish(null))
  })
}

/** A position, or a reason there is none. Never hangs. */
export async function locateNow(
  accuracy: Location.LocationAccuracy = Location.Accuracy.Balanced,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<LocateResult> {
  const servicesOn = await withTimeout(Location.hasServicesEnabledAsync(), 3000)
  if (servicesOn === false) {
    return { position: null, stale: false, reason: 'services-off' }
  }

  // Ask for the network provider. On a GPS-only handset this is the
  // difference between a fix indoors and no fix at all; where it is already
  // on, it does nothing and costs nothing.
  await withTimeout(Location.enableNetworkProviderAsync(), 8000)

  // Whatever the system already knows, immediately.
  const cached = await withTimeout(Location.getLastKnownPositionAsync(), 2500)
  if (cached) return { position: cached, stale: true }

  const fresh = await firstFix(accuracy, timeoutMs)
  if (fresh) return { position: fresh, stale: false }

  // One last look — a fix may have landed in the cache while we waited.
  const late = await withTimeout(Location.getLastKnownPositionAsync(), 1500)
  if (late) return { position: late, stale: true }

  return { position: null, stale: false, reason: 'no-fix' }
}
