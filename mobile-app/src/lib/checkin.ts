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

/** Why a check-in did not happen, in terms the screen can translate. */
export type CheckinFailure = 'busy' | 'unreachable'

/**
 * Carries a reason rather than a message.
 *
 * The check-in screen is reachable by anyone who scans the gate board, and it
 * used to print whatever the database said straight onto that screen — which
 * for a Postgres error means our table and column names, on the one screen a
 * stranger is guaranteed to see. A reason lets the screen say something useful
 * in both languages without quoting the database.
 */
export class CheckinError extends Error {
  constructor(readonly reason: CheckinFailure) {
    super(reason)
    this.name = 'CheckinError'
  }
}

export async function recordCheckin(gate = 'main'): Promise<CheckinResult> {
  const previous = await AsyncStorage.getItem(LAST_CHECKIN_KEY).catch(() => null)

  if (previous) {
    const elapsed = Date.now() - Number(previous)
    if (Number.isFinite(elapsed) && elapsed < COOLDOWN_MS) {
      return 'already-checked-in'
    }
  }

  const { error } = await supabase.from('visitor_checkins').insert({ gate })
  if (error) {
    // 53400 is the flood guard from migration 0004: the table is taking more
    // inserts a minute than this campus could genuinely produce, so somebody
    // is hammering it. Everything else — no signal, a paused project, a bad
    // key — is nothing the visitor can act on, and is reported as such.
    throw new CheckinError(error.code === '53400' ? 'busy' : 'unreachable')
  }

  await AsyncStorage.setItem(LAST_CHECKIN_KEY, String(Date.now())).catch(() => undefined)
  return 'recorded'
}
