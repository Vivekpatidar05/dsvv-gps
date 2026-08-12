import AsyncStorage from '@react-native-async-storage/async-storage'
import { supabase } from './supabase'

const LAST_CHECKIN_KEY = 'dsvv-gps.last-checkin'

/**
 * How long before the same phone counts as a new arrival.
 *
 * Without this, a visitor who scans the gate board twice — or a group passing
 * the phone around — inflates the footfall figure the dashboard reports. An
 * hour is long enough to stop accidental double counting and short enough that
 * someone genuinely leaving and returning is still recorded.
 */
const COOLDOWN_MS = 60 * 60 * 1000

export type CheckinResult = 'recorded' | 'already-checked-in'

export async function recordCheckin(gate = 'main'): Promise<CheckinResult> {
  const previous = await AsyncStorage.getItem(LAST_CHECKIN_KEY).catch(() => null)

  if (previous) {
    const elapsed = Date.now() - Number(previous)
    if (Number.isFinite(elapsed) && elapsed < COOLDOWN_MS) {
      return 'already-checked-in'
    }
  }

  const { error } = await supabase.from('visitor_checkins').insert({ gate })
  if (error) throw new Error(error.message)

  await AsyncStorage.setItem(LAST_CHECKIN_KEY, String(Date.now())).catch(() => undefined)
  return 'recorded'
}
