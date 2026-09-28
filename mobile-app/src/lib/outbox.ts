import AsyncStorage from '@react-native-async-storage/async-storage'
import { AppState } from 'react-native'
import { supabase } from './supabase'
import type {
  PathWalkInsert,
  PlaceEventInsert,
  WalkTraceInsert,
  WayfindingEventInsert,
} from '@/types/database'

/**
 * Anonymous events waiting to be sent: place visits, junction outcomes,
 * walked paths and shared walks.
 *
 * WHY A QUEUE. These are recorded where a visitor is walking — under trees,
 * behind buildings — which is exactly where the signal drops. Written straight
 * to the database, most of a walk's events would be lost to the moment the
 * connection was not there. Kept in AsyncStorage and sent in batches, they
 * arrive whenever the phone next has a connection, even after a restart.
 *
 * WHAT IS DROPPED, ON PURPOSE. Nothing here is worth retrying forever:
 *
 *   - a missing table or column means migration 0007 has not been run yet —
 *     the app ships over the air and the migration is run by hand, so for a
 *     while a phone can be ahead of the database;
 *   - the flood guard (53400) means the server is refusing inserts;
 *   - a check-constraint failure means the row itself is wrong.
 *
 * Only a failure to reach the server at all keeps an item for later. The
 * queue is capped, oldest first, so a phone that never reconnects cannot
 * fill its own storage.
 *
 * IDS FROM THE PHONE. Each row is given its id here, in the order the events
 * were recorded. The flood guards stamp every row with the server's clock,
 * and all the rows of one insert share that instant — so the visit planner's
 * "where next", which orders a visit's places by time and then by id, would
 * otherwise order a batch by random ids: a visit recorded offline, or two
 * pages opened within FLUSH_DELAY_MS, read backwards half the time. Ids that
 * grow with time keep the batch in order. They also make a resend safe: a
 * row whose insert went through but whose reply was lost comes back as a
 * duplicate and is dropped, instead of counting twice.
 */

export type OutboxItem =
  | { table: 'place_events'; row: PlaceEventInsert }
  | { table: 'wayfinding_events'; row: WayfindingEventInsert }
  | { table: 'path_walks'; row: PathWalkInsert }
  | { table: 'walk_traces'; row: WalkTraceInsert }

type Table = OutboxItem['table']

const KEY = 'dsvv-gps.outbox'
/** Events other than walk traces, which are far larger. */
const MAX_EVENTS = 400
/** Walk traces are up to 400 points each. */
const MAX_TRACES = 10
/** Batch inserts wait this long for more events to join them. */
const FLUSH_DELAY_MS = 4000
/** Rows per insert request. */
const BATCH = 100

let queue: OutboxItem[] | null = null
let loading: Promise<OutboxItem[]> | null = null
let flushing = false
let timer: ReturnType<typeof setTimeout> | null = null
let listening = false

async function load(): Promise<OutboxItem[]> {
  if (queue) return queue
  if (!loading) {
    loading = AsyncStorage.getItem(KEY)
      .then((raw) => {
        const parsed: unknown = raw ? JSON.parse(raw) : []
        return Array.isArray(parsed) ? (parsed.filter(isItem) as OutboxItem[]) : []
      })
      .catch(() => [] as OutboxItem[])
      .then((items) => {
        queue = items
        return items
      })
  }
  return loading
}

function isItem(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false
  const item = value as { table?: unknown; row?: unknown }
  return (
    (item.table === 'place_events' ||
      item.table === 'wayfinding_events' ||
      item.table === 'path_walks' ||
      item.table === 'walk_traces') &&
    typeof item.row === 'object' &&
    item.row !== null
  )
}

async function save(items: OutboxItem[]): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(items))
  } catch {
    // Storage full or unavailable: the items stay in memory for this session.
  }
}

let lastMs = 0
let sequence = 0

/**
 * A version 7 UUID (RFC 9562): milliseconds since 1970, a counter for ids
 * made in the same millisecond, then random bits. Each one sorts after the
 * one before, in Postgres as in a string comparison, even if the phone's
 * clock steps back while the app is running.
 */
export function timeOrderedUuid(now = Date.now()): string {
  if (now > lastMs) {
    lastMs = now
    sequence = 0
  } else {
    sequence += 1
    if (sequence > 0xfff) {
      lastMs += 1
      sequence = 0
    }
  }
  const time = lastMs.toString(16).padStart(12, '0')
  const counter = (0x7000 | sequence).toString(16)
  const random: string[] = []
  for (let index = 0; index < 16; index += 1) {
    random.push(Math.floor(Math.random() * 16).toString(16))
  }
  // The variant bits, 10.
  random[0] = ((parseInt(random[0], 16) & 0x3) | 0x8).toString(16)
  const tail = random.join('')
  return `${time.slice(0, 8)}-${time.slice(8)}-${counter}-${tail.slice(0, 4)}-${tail.slice(4)}`
}

/**
 * Gives every row that has none an id, in queue order. Rows keep their id
 * across failed sends, so a resend is recognised. True if any was given.
 */
function assignIds(items: OutboxItem[]): boolean {
  let given = false
  for (const item of items) {
    const row = item.row as { id?: unknown }
    if (typeof row.id === 'string') continue
    row.id = timeOrderedUuid()
    given = true
  }
  return given
}

/** Keeps the newest items within the caps. */
function capped(items: OutboxItem[]): OutboxItem[] {
  const traces = items.filter((item) => item.table === 'walk_traces').slice(-MAX_TRACES)
  const events = items.filter((item) => item.table !== 'walk_traces').slice(-MAX_EVENTS)
  const keep = new Set<OutboxItem>([...traces, ...events])
  return items.filter((item) => keep.has(item))
}

function listen(): void {
  if (listening) return
  listening = true
  // Coming back to the app is the likeliest moment to have signal again.
  AppState.addEventListener('change', (state) => {
    if (state === 'active') void flushOutbox()
  })
}

/** Adds events to the queue and schedules a send. Never throws. */
export function enqueue(items: OutboxItem[]): void {
  if (items.length === 0) return
  listen()
  void load().then(async () => {
    // Read the queue now rather than when load() began: two events recorded
    // in the same moment must both end up in it.
    queue = capped([...(queue ?? []), ...items])
    await save(queue)
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = null
      void flushOutbox()
    }, FLUSH_DELAY_MS)
  })
}

type Failure = 'offline' | 'drop' | 'one-by-one'

/** How to treat an insert error; see the note at the top. */
function classify(error: { code?: string; message?: string }): Failure {
  const code = error.code ?? ''
  // No Postgres or PostgREST code at all: the request never got an answer.
  if (code === '') return 'offline'
  // A foreign key: one row names a path deleted since the walk. Send the rest.
  // A duplicate id: a batch sent before, whose reply was lost, perhaps with
  // newer rows added since. Each row alone either goes in or is the duplicate.
  if (code === '23503' || code === '23505') return 'one-by-one'
  // Server-side trouble that may pass: keep for later.
  if (code.startsWith('5') && code !== '53400') return 'offline'
  return 'drop'
}

async function insert(table: Table, rows: unknown[]): Promise<{ code?: string; message?: string } | null> {
  // The queue holds rows typed per table; the client's per-table overloads
  // cannot follow a table name held in a variable, hence the one cast.
  const { error } = await supabase.from(table).insert(rows as never)
  return error ?? null
}

/** Sends what is queued. Safe to call at any time; never throws. */
export async function flushOutbox(): Promise<void> {
  if (flushing) return
  flushing = true
  try {
    const items = await load()
    if (items.length === 0) return
    // Saved before sending, so a send cut short resends the same ids. The
    // queue itself is saved, not `items`: it may have grown since load().
    if (assignIds(items)) await save(queue ?? items)

    const sent = new Set<OutboxItem>()
    let offline = false
    const tables: Table[] = ['place_events', 'wayfinding_events', 'path_walks', 'walk_traces']

    for (const table of tables) {
      if (offline) break
      const pending = items.filter((item) => item.table === table)
      for (let start = 0; start < pending.length && !offline; start += BATCH) {
        const batch = pending.slice(start, start + BATCH)
        const error = await insert(
          table,
          batch.map((item) => item.row),
        )
        if (!error) {
          batch.forEach((item) => sent.add(item))
          continue
        }
        const outcome = classify(error)
        if (outcome === 'offline') {
          offline = true
        } else if (outcome === 'drop') {
          batch.forEach((item) => sent.add(item))
        } else {
          for (const item of batch) {
            const single = await insert(table, [item.row])
            if (single && classify(single) === 'offline') {
              offline = true
              break
            }
            sent.add(item)
          }
        }
      }
    }

    if (sent.size > 0) {
      // Items queued while this ran are kept: only what was handled goes.
      const current = await load()
      queue = current.filter((item) => !sent.has(item))
      await save(queue)
    }
  } catch {
    // Never let a statistic break the screen that recorded it.
  } finally {
    flushing = false
  }
}
