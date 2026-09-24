import AsyncStorage from '@react-native-async-storage/async-storage'
import { enqueue, type OutboxItem } from './outbox'
import { prepareTrace, type LngLat } from './trace'

/**
 * "Share my walks": the visitor's choice, and sending what it covers.
 *
 * Off until the visitor says yes. The question is asked once, after a first
 * guided walk ends, and can be changed any time under More. Which mapped
 * paths a guided walk used is sent regardless — a path id and nothing else,
 * the same kind of anonymous count as a building view — because that is how
 * the dashboard notices a path nobody walks any more.
 */

const KEY = 'dsvv-gps.share-walks'

export type WalkSharing = 'on' | 'off' | 'unasked'

export async function walkSharingChoice(): Promise<WalkSharing> {
  try {
    const stored = await AsyncStorage.getItem(KEY)
    return stored === 'on' || stored === 'off' ? stored : 'unasked'
  } catch {
    return 'unasked'
  }
}

export async function setWalkSharing(on: boolean): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, on ? 'on' : 'off')
  } catch {
    // The choice is re-asked next time rather than silently assumed.
  }
}

/** Queues a finished walk if the visitor shares walks. Returns whether it was queued. */
export async function shareWalkIfAllowed(points: LngLat[]): Promise<boolean> {
  if ((await walkSharingChoice()) !== 'on') return false
  const prepared = prepareTrace(points)
  if (!prepared) return false
  enqueue([
    {
      table: 'walk_traces',
      row: { points: prepared.points, distance_metres: prepared.distanceMetres },
    },
  ])
  return true
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Records which mapped paths a guided walk used. */
export function logPathWalks(pathIds: Iterable<string>): void {
  const items: OutboxItem[] = [...new Set(pathIds)]
    .filter((id) => UUID.test(id))
    .map((id) => ({ table: 'path_walks', row: { path_id: id } }))
  enqueue(items)
}
