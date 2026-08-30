import { useEffect, useState } from 'react'

/**
 * Whether the app can currently reach its own backend.
 *
 * Deliberately not a radio-level check. A connectivity API reports whether the
 * phone has *a* network, which is the wrong question on a campus where a bar
 * of signal can carry nothing — what a visitor cares about is whether fresh
 * campus data is arriving. Every cached query already knows that the moment it
 * runs, so this module just aggregates their outcomes: one failure flips the
 * app to offline, the next success flips it back. No polling, no battery
 * cost, and no extra native module to ship.
 */

type Listener = (offline: boolean) => void

let offline = false
const listeners = new Set<Listener>()

/** Called by the data layer after every fetch attempt. */
export function reportNetOutcome(ok: boolean): void {
  const next = !ok
  if (next === offline) return
  offline = next
  for (const listener of listeners) listener(offline)
}

/** True while the last fetch anywhere in the app failed. */
export function useOffline(): boolean {
  const [state, setState] = useState(offline)

  useEffect(() => {
    listeners.add(setState)
    // The flag may have flipped between render and subscribe.
    setState(offline)
    return () => {
      listeners.delete(setState)
    }
  }, [])

  return state
}
