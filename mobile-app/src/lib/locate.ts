import * as Location from 'expo-location'

/**
 * Getting a position without the possibility of waiting forever.
 *
 * `getCurrentPositionAsync` is not safe to await on its own. On Android it can
 * neither resolve nor reject — indoors, on a weak signal, or with the system
 * location mode set to "device only" it simply never comes back. Any screen
 * that awaits it before showing anything then sits on its loading state with
 * no error and no way forward, which is precisely how the navigation screen
 * could stick on "Planning your walk…" indefinitely.
 *
 * So: ask for a fresh fix, but never wait longer than `timeoutMs` for it, and
 * fall back to the last position the system already knows. A slightly stale
 * fix a few metres out is worth incomparably more than a screen that hangs,
 * and on a campus the last known position is usually seconds old.
 */

/** Long enough for a real GPS fix outdoors, short enough not to feel broken. */
const DEFAULT_TIMEOUT_MS = 8000

export interface LocateResult {
  position: Location.LocationObject | null
  /** True when the fix came from the cache because the live one timed out. */
  stale: boolean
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
 * A position, or null if the phone genuinely cannot supply one. Never hangs.
 *
 * The last known position is tried first when `preferCached` is set, which is
 * what a screen wants when it needs to draw immediately and can refine later.
 */
export async function locateNow(
  accuracy: Location.LocationAccuracy = Location.Accuracy.Balanced,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<LocateResult> {
  const fresh = await withTimeout(Location.getCurrentPositionAsync({ accuracy }), timeoutMs)
  if (fresh) return { position: fresh, stale: false }

  // The live fix did not arrive in time; take whatever the system has.
  const cached = await withTimeout(Location.getLastKnownPositionAsync(), 2000)
  return { position: cached, stale: cached !== null }
}
