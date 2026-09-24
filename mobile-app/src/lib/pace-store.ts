import { useEffect, useState } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { addWalk, NO_PACE_RECORD, paceOf, type PaceRecord } from './learning'

/**
 * The visitor's own walking pace, kept on their phone and nowhere else.
 *
 * Guided walks add to it (see learning.ts for how carefully); the visit
 * planner and the navigation screen's arrival time read it. Nothing about it
 * is ever sent to the database.
 */

const KEY = 'dsvv-gps.pace'

let current: PaceRecord | null = null
let loading: Promise<PaceRecord> | null = null
const listeners = new Set<(record: PaceRecord) => void>()

function isRecord(value: unknown): value is PaceRecord {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Partial<PaceRecord>
  return (
    typeof record.metres === 'number' &&
    typeof record.seconds === 'number' &&
    Number.isFinite(record.metres) &&
    Number.isFinite(record.seconds)
  )
}

export function loadPaceRecord(): Promise<PaceRecord> {
  if (current) return Promise.resolve(current)
  if (!loading) {
    loading = AsyncStorage.getItem(KEY)
      .then((raw) => {
        const parsed: unknown = raw ? JSON.parse(raw) : null
        return isRecord(parsed) ? parsed : NO_PACE_RECORD
      })
      .catch(() => NO_PACE_RECORD)
      .then((record) => {
        current = record
        return record
      })
  }
  return loading
}

function publish(record: PaceRecord): void {
  current = record
  AsyncStorage.setItem(KEY, JSON.stringify(record)).catch(() => undefined)
  for (const listener of listeners) listener(record)
}

/** Adds a finished guided walk to the visitor's pace. */
export async function recordWalkPace(metres: number, seconds: number): Promise<void> {
  const record = await loadPaceRecord()
  const next = addWalk(record, metres, seconds)
  if (next !== record) publish(next)
}

/** Back to the standard pace, for a phone that has changed hands. */
export async function resetPace(): Promise<void> {
  await loadPaceRecord()
  publish(NO_PACE_RECORD)
}

/** The pace record, kept current as walks are added. */
export function usePaceRecord(): PaceRecord {
  const [record, setRecord] = useState<PaceRecord>(current ?? NO_PACE_RECORD)
  useEffect(() => {
    let alive = true
    listeners.add(setRecord)
    loadPaceRecord()
      .then((loaded) => {
        if (alive) setRecord(loaded)
      })
      .catch(() => undefined)
    return () => {
      alive = false
      listeners.delete(setRecord)
    }
  }, [])
  return record
}

/** The visitor's walking pace in metres per second. */
export function usePace(): number {
  return paceOf(usePaceRecord())
}
