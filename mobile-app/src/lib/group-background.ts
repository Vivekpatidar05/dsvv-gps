import * as Location from 'expo-location'
import { channelName } from './group'
import { readStoredGroup, writeStoredGroup } from './group-store'
import { env } from './env'

/**
 * Group sharing with the screen off.
 *
 * While the app is open, positions travel over the group's Realtime channel
 * (lib/group-session.tsx). Once the screen is off Android pauses the app, so a
 * visitor who pockets their phone would vanish from their family's map.
 * With "Keep sharing when the screen is off" on, Android's location service
 * keeps delivering positions to a background task, shown by a notification
 * for as long as it runs, and the task posts each one to the channel over
 * plain HTTP — which needs no open connection. It stops by itself when the
 * group expires or is left.
 *
 * expo-task-manager is a native module that builds before this one do not
 * have. It is loaded only when needed; on an older build the option is
 * simply not offered.
 */

export const GROUP_TASK = 'dsvv-gps-group-location'

type TaskManager = typeof import('expo-task-manager')

let loaded: TaskManager | null | undefined

function taskManager(): TaskManager | null {
  if (loaded === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      loaded = require('expo-task-manager') as TaskManager
    } catch {
      loaded = null
    }
  }
  return loaded
}

/** Whether this build can share with the screen off. */
export function backgroundSharingAvailable(): boolean {
  return taskManager() !== null
}

/**
 * Registers the task. Must run when the app starts, before anything else:
 * Android can start the app in the background purely to hand this task a
 * location, and the task has to exist by then. See index.ts.
 */
export function defineGroupTask(): void {
  const manager = taskManager()
  if (!manager || manager.isTaskDefined(GROUP_TASK)) return
  manager.defineTask<{ locations?: Location.LocationObject[] }>(GROUP_TASK, async ({ data, error }) => {
    if (error || !data?.locations?.length) return
    const latest = data.locations[data.locations.length - 1]
    const group = await readStoredGroup()
    if (!group || !group.background) {
      await stopBackgroundSharing()
      return
    }
    try {
      await broadcastPosition(group.code, {
        id: group.memberId,
        name: group.name,
        latitude: latest.coords.latitude,
        longitude: latest.coords.longitude,
        accuracy: latest.coords.accuracy ?? null,
        stepFree: group.stepFree,
        at: latest.timestamp,
      })
    } catch {
      // No signal: the next position will try again.
    }
  })
}

const SEND_TIMEOUT_MS = 10_000

/**
 * Posts a position to the group's channel through Realtime's broadcast
 * endpoint — the plain-HTTP route supabase-js itself uses when no socket is
 * open.
 *
 * Deliberately not through supabase.channel(): asked for a channel name that
 * is already open, the client hands back that channel, and while the app is
 * running that is group-session.tsx's live one. Removing it after the send,
 * as a borrowed channel must be, would close the app's own connection and
 * take the group offline until it was left and rejoined.
 */
async function broadcastPosition(code: string, payload: Record<string, unknown>): Promise<void> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), SEND_TIMEOUT_MS)
  try {
    const response = await fetch(`${env.supabase.url.replace(/\/+$/, '')}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: {
        apikey: env.supabase.anonKey,
        Authorization: `Bearer ${env.supabase.anonKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messages: [{ topic: channelName(code), event: 'position', payload, private: false }],
      }),
      signal: controller.signal,
    })
    if (!response.ok) throw new Error(`Broadcast refused: ${response.status}`)
  } finally {
    clearTimeout(timer)
  }
}

export type BackgroundResult = 'started' | 'denied' | 'unavailable'

/**
 * Asks for "Allow all the time" location and starts the background service,
 * with `notification` as its always-visible notification.
 */
export async function startBackgroundSharing(notification: {
  title: string
  body: string
}): Promise<BackgroundResult> {
  if (!taskManager()) return 'unavailable'
  try {
    const foreground = await Location.getForegroundPermissionsAsync()
    if (!foreground.granted) {
      const asked = await Location.requestForegroundPermissionsAsync()
      if (!asked.granted) return 'denied'
    }
    const background = await Location.requestBackgroundPermissionsAsync()
    if (!background.granted) return 'denied'

    if (await Location.hasStartedLocationUpdatesAsync(GROUP_TASK)) {
      await Location.stopLocationUpdatesAsync(GROUP_TASK)
    }
    await Location.startLocationUpdatesAsync(GROUP_TASK, {
      accuracy: Location.Accuracy.Balanced,
      timeInterval: 15_000,
      distanceInterval: 10,
      deferredUpdatesInterval: 15_000,
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: notification.title,
        notificationBody: notification.body,
        killServiceOnDestroy: true,
      },
    })
    return 'started'
  } catch {
    return 'unavailable'
  }
}

export async function stopBackgroundSharing(): Promise<void> {
  if (!taskManager()) return
  try {
    if (await Location.hasStartedLocationUpdatesAsync(GROUP_TASK)) {
      await Location.stopLocationUpdatesAsync(GROUP_TASK)
    }
  } catch {
    // Not running.
  }
  const group = await readStoredGroup()
  if (group?.background) await writeStoredGroup({ ...group, background: false })
}
