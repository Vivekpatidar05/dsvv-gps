/**
 * Checks the outbox that sends anonymous events: rows keep the order they
 * were recorded in even when the server stamps a whole batch with one time,
 * a resend after a lost reply counts nothing twice, and nothing is lost to a
 * dropped connection.
 *
 * AsyncStorage, React Native and the Supabase client are replaced by small
 * stand-ins; the server stand-in behaves as Postgres does here — one clock
 * reading for every row of an insert, a duplicate id refusing the whole
 * insert.
 *
 *   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/test-outbox.mjs
 */
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import './ts-hooks.mjs'

const MOCKS = {
  '@react-native-async-storage/async-storage': `
    const store = globalThis.__storage
    export default {
      getItem: async (key) => (store.has(key) ? store.get(key) : null),
      setItem: async (key, value) => { store.set(key, value) },
      removeItem: async (key) => { store.delete(key) },
    }`,
  'react-native': `
    export const AppState = { addEventListener: () => ({ remove() {} }) }`,
  supabase: `
    export const supabase = {
      from: (table) => ({ insert: async (rows) => globalThis.__server.insert(table, rows) }),
    }`,
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier in MOCKS) return { url: `mock:${specifier}`, shortCircuit: true }
    if (specifier === './supabase' && context.parentURL?.endsWith('/src/lib/outbox.ts')) {
      return { url: 'mock:supabase', shortCircuit: true }
    }
    return nextResolve(specifier, context)
  },
  load(url, context, nextLoad) {
    if (url.startsWith('mock:')) {
      return { format: 'module', source: MOCKS[url.slice(5)], shortCircuit: true }
    }
    return nextLoad(url, context)
  },
})

const KEY = 'dsvv-gps.outbox'
const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

/** Postgres: one now() per transaction, uuid order is byte (= hex string) order. */
class Server {
  tables = new Map()
  clock = 0
  offline = false
  /** The next insert goes in, but its reply never arrives. */
  loseReply = false
  calls = 0

  insert(table, rows) {
    this.calls += 1
    if (this.offline) return { error: { message: 'Network request failed' } }
    const stored = this.tables.get(table) ?? []
    for (const row of rows) {
      assert.ok(typeof row.id === 'string' && UUID_V7.test(row.id), `every row carries an id: ${row.id}`)
      if (stored.some((existing) => existing.id === row.id)) {
        return { error: { code: '23505', message: 'duplicate key value violates unique constraint' } }
      }
    }
    if (new Set(rows.map((row) => row.id)).size !== rows.length) {
      return { error: { code: '23505', message: 'duplicate key value violates unique constraint' } }
    }
    this.clock += 1
    for (const row of rows) stored.push({ ...row, happened_at: this.clock })
    this.tables.set(table, stored)
    if (this.loseReply) {
      this.loseReply = false
      return { error: { message: 'Network request failed' } }
    }
    return { error: null }
  }

  /** A table's rows in the order next_place_counts() reads them. */
  ordered(table) {
    return [...(this.tables.get(table) ?? [])].sort(
      (a, b) => a.happened_at - b.happened_at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    )
  }
}

globalThis.__storage = new Map()
globalThis.__server = new Server()
const server = globalThis.__server

let checks = 0
function ok(condition, message) {
  checks += 1
  assert.ok(condition, message)
}

const tick = () => new Promise((resolve) => setImmediate(resolve))
async function settle() {
  for (let index = 0; index < 5; index += 1) await tick()
}

const VISIT = '5b1d6a8e-2f4c-4a7b-9c3d-1e2f3a4b5c6d'
const place = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const view = (n) => ({
  table: 'place_events',
  row: { visit_id: VISIT, place_id: place(n), place_kind: 'building', kind: 'view', minutes: null },
})
const stored = () => JSON.parse(globalThis.__storage.get(KEY) ?? '[]')

// Rows queued by the previous version of the app, which gave them no id.
globalThis.__storage.set(KEY, JSON.stringify([view(1), view(2)]))

const { enqueue, flushOutbox, timeOrderedUuid } = await import('../src/lib/outbox.ts')

// ------------------------------------------------------------ the ids
{
  const at = Date.parse('2026-09-24T10:00:00Z')
  const first = timeOrderedUuid(at)
  ok(UUID_V7.test(first), `a version 7 UUID: ${first}`)
  ok(parseInt(first.replace(/-/g, '').slice(0, 12), 16) === at, 'it starts with the time it was made')

  let previous = first
  let ordered = true
  let valid = true
  // More than the 4096 the counter holds in one millisecond.
  for (let index = 0; index < 10_000; index += 1) {
    const next = timeOrderedUuid(at)
    if (!(next > previous)) ordered = false
    if (!UUID_V7.test(next)) valid = false
    previous = next
  }
  ok(ordered, 'ids made in the same millisecond still sort in the order they were made')
  ok(valid, 'and all stay valid version 7 UUIDs past the counter')

  const stepBack = timeOrderedUuid(at - 60_000)
  ok(stepBack > previous, 'a clock stepping back does not make an id sort earlier')
  const later = timeOrderedUuid(at + 3_600_000)
  ok(later > stepBack, 'a later time sorts later')
}

// ------------------------------------------ rows from the previous version
{
  enqueue([view(3)])
  await settle()
  await flushOutbox()
  const rows = server.ordered('place_events')
  ok(rows.length === 3, `the two old rows and the new one were sent, got ${rows.length}`)
  ok(
    rows.map((row) => row.place_id).join() === [place(1), place(2), place(3)].join(),
    'in the order they were queued, though the server gave them one time',
  )
  ok(stored().length === 0, 'and the queue is empty')
}

// ---------------------------------------- one batch, one server timestamp
{
  server.tables.clear()
  for (let n = 10; n < 20; n += 1) enqueue([view(n)])
  await settle()
  await flushOutbox()
  const rows = server.ordered('place_events')
  ok(new Set(rows.map((row) => row.happened_at)).size === 1, 'the server stamped the batch with one time')
  ok(
    rows.map((row) => row.place_id).join() ===
      Array.from({ length: 10 }, (_, index) => place(10 + index)).join(),
    'yet the visit reads in the order the places were opened',
  )
}

// ----------------------------------------- more than one batch
{
  server.tables.clear()
  const before = server.calls
  const items = Array.from({ length: 250 }, (_, index) => view(100 + index))
  enqueue(items)
  await settle()
  await flushOutbox()
  const rows = server.ordered('place_events')
  ok(server.calls - before === 3, `250 rows went in 3 inserts, took ${server.calls - before}`)
  ok(
    rows.map((row) => row.place_id).join() === items.map((item) => item.row.place_id).join(),
    'and in order across the batches',
  )
}

// --------------------------------------------------------------- offline
{
  server.tables.clear()
  server.offline = true
  enqueue([view(500), view(501)])
  await settle()
  await flushOutbox()
  const kept = stored()
  ok(kept.length === 2, 'offline, both rows are kept')
  ok(kept.every((item) => UUID_V7.test(item.row.id)), 'with the ids they were given, saved for the resend')
  const ids = kept.map((item) => item.row.id)

  server.offline = false
  await flushOutbox()
  const rows = server.ordered('place_events')
  ok(rows.length === 2 && rows.every((row, index) => row.id === ids[index]), 'back online, sent with the same ids')
  ok(stored().length === 0, 'and the queue is empty')
}

// ------------------------------------------ a reply lost after the insert
{
  server.tables.clear()
  enqueue([view(600), view(601), view(602)])
  await settle()
  server.loseReply = true
  await flushOutbox()
  ok((server.tables.get('place_events') ?? []).length === 3, 'the insert went through')
  ok(stored().length === 3, 'but the phone never heard, so it keeps the rows')

  enqueue([view(603)])
  await settle()
  await flushOutbox()
  const rows = server.ordered('place_events')
  ok(rows.length === 4, `each row is in the table once, got ${rows.length}`)
  ok(
    rows.map((row) => row.place_id).join() === [600, 601, 602, 603].map(place).join(),
    'the resent rows were refused as duplicates and the new one went in',
  )
  ok(stored().length === 0, 'and the queue is empty')
}

// ---------------------------------------- tables other than place events
{
  server.tables.clear()
  enqueue([
    {
      table: 'wayfinding_events',
      row: { kind: 'junction', latitude: 29.99, longitude: 78.19, correct: true, destination_id: null },
    },
    { table: 'path_walks', row: { path_id: place(7) } },
  ])
  await settle()
  await flushOutbox()
  ok((server.tables.get('wayfinding_events') ?? []).length === 1, 'a junction outcome is sent with an id')
  ok((server.tables.get('path_walks') ?? []).length === 1, 'so is a walked path')
}

console.log(`outbox: ${checks} checks passed`)
// The outbox's own send timers would keep Node waiting for nothing.
process.exit(0)
