import { useEffect, useState } from 'react'
import { AccessibilityInfo } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'

/**
 * "Guidance without looking": clock-face spoken directions with distances in
 * steps, the vibration compass and the sound beacon on the navigation screen.
 *
 * Off by default for everyone else, and on by default for someone using a
 * screen reader — TalkBack being on is the clearest signal there is that the
 * visitor cannot rely on the map — until they choose otherwise under More.
 */

const KEY = 'dsvv-gps.guidance-mode'

type Stored = 'on' | 'off' | null

let stored: Stored | undefined
const listeners = new Set<(value: Stored) => void>()

async function load(): Promise<Stored> {
  if (stored !== undefined) return stored
  try {
    const raw = await AsyncStorage.getItem(KEY)
    stored = raw === 'on' || raw === 'off' ? raw : null
  } catch {
    stored = null
  }
  return stored
}

export async function setGuidanceMode(on: boolean): Promise<void> {
  stored = on ? 'on' : 'off'
  AsyncStorage.setItem(KEY, stored).catch(() => undefined)
  for (const listener of listeners) listener(stored)
}

/** Whether guidance mode is on: the visitor's choice, or the screen reader's hint. */
export function useGuidanceMode(): boolean {
  const [choice, setChoice] = useState<Stored>(stored ?? null)
  const [screenReader, setScreenReader] = useState(false)

  useEffect(() => {
    let alive = true
    listeners.add(setChoice)
    load()
      .then((value) => {
        if (alive) setChoice(value)
      })
      .catch(() => undefined)
    AccessibilityInfo.isScreenReaderEnabled()
      .then((enabled) => {
        if (alive) setScreenReader(enabled)
      })
      .catch(() => undefined)
    const subscription = AccessibilityInfo.addEventListener('screenReaderChanged', setScreenReader)
    return () => {
      alive = false
      listeners.delete(setChoice)
      subscription.remove()
    }
  }, [])

  return choice === null ? screenReader : choice === 'on'
}
