/**
 * Checks two counts the dashboard reads from event tables, against a small
 * stand-in for Supabase that pages its answers 1000 rows at a time as
 * PostgREST does:
 *
 *   - guided walks for "paths nobody walks": one per walk, however many
 *     paths the walk recorded a row for;
 *   - views for the content studio's fix-first order: buildings and spots
 *     over the same window.
 *
 *   node scripts/test-view-counts.mjs
 */
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import './ts-hooks.mjs'

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === './supabase' && /\/src\/lib\/[^/]+\.ts$/.test(context.parentURL ?? '')) {
      return { url: 'mock:supabase', shortCircuit: true }
    }
    return nextResolve(specifier, context)
  },
  load(url, context, nextLoad) {
    if (url === 'mock:supabase') {
      return {
        format: 'module',
        source: 'export const supabase = { from: (table) => globalThis.__query(table) }',
        shortCircuit: true,
      }
    }
    return nextLoad(url, context)
  },
})

const PAGE = 1000
const tables = new Map()
let requests = 0

/** A PostgREST query, just far enough to answer what the dashboard asks. */
function query(table) {
  const filters = []
  const orders = []
  let columns = ['*']
  let range = [0, PAGE - 1]
  const builder = {
    select(list) {
      columns = list.split(',').map((column) => column.trim())
      return builder
    },
    eq(column, value) {
      filters.push((row) => row[column] === value)
      return builder
    },
    neq(column, value) {
      filters.push((row) => row[column] !== value)
      return builder
    },
    gte(column, value) {
      filters.push((row) => row[column] >= value)
      return builder
    },
    order(column, { ascending = true } = {}) {
      orders.push({ column, ascending })
      return builder
    },
    range(from, to) {
      range = [from, Math.min(to, from + PAGE - 1)]
      return builder
    },
    then(resolve, reject) {
      requests += 1
      const rows = tables.get(table)
      if (!rows) {
        return Promise.resolve({ data: null, error: { code: 'PGRST205', message: `Could not find the table 'public.${table}'` } }).then(resolve, reject)
      }
      const found = rows
        .filter((row) => filters.every((test) => test(row)))
        .sort((a, b) => {
          for (const { column, ascending } of orders) {
            if (a[column] < b[column]) return ascending ? -1 : 1
            if (a[column] > b[column]) return ascending ? 1 : -1
          }
          return 0
        })
        .slice(range[0], range[1] + 1)
        .map((row) => (columns[0] === '*' ? { ...row } : Object.fromEntries(columns.map((column) => [column, row[column]]))))
      return Promise.resolve({ data: found, error: null }).then(resolve, reject)
    },
  }
  return builder
}
globalThis.__query = query

const { countGuidedWalks } = await import('../src/lib/campus-paths.ts')
const { fetchViewCounts } = await import('../src/lib/content-data.ts')

let checks = 0
const check = (condition, message) => {
  assert.ok(condition, message)
  checks += 1
}

const since = new Date('2026-08-01T00:00:00Z')
const at = (day, second = 0) => new Date(Date.UTC(2026, 7, day, 10, 0, second)).toISOString()
let id = 0
const nextId = () => `00000000-0000-4000-8000-${String((id += 1)).padStart(12, '0')}`

// ------------------------------------------------------------ guided walks
{
  // 30 walks, each over six paths: 180 rows, one server time per walk. And
  // one walk from before the window.
  const rows = []
  for (let walk = 0; walk < 30; walk += 1) {
    const time = at(2 + (walk % 25), walk)
    for (let path = 0; path < 6; path += 1) rows.push({ id: nextId(), path_id: `p${path}`, walked_at: time })
  }
  rows.push({ id: nextId(), path_id: 'p0', walked_at: at(1).replace('2026-08-01', '2026-07-01') })
  tables.set('path_walks', rows)

  check((await countGuidedWalks(since, 50)) === 30, '180 rows from 30 walks are 30 walks')
  check((await countGuidedWalks(since, 10)) >= 10, 'counting may stop once there are enough')

  // More rows than one page: 1500 walks of two paths each.
  const many = []
  for (let walk = 0; walk < 1500; walk += 1) {
    const time = new Date(Date.UTC(2026, 7, 5, 0, 0, 0) + walk * 60_000).toISOString()
    many.push({ id: nextId(), path_id: 'a', walked_at: time }, { id: nextId(), path_id: 'b', walked_at: time })
  }
  tables.set('path_walks', many)
  requests = 0
  check((await countGuidedWalks(since, 50)) >= 50, 'enough walks found on the first page')
  check(requests === 1, `and only one page read for them, read ${requests}`)
  check((await countGuidedWalks(since, 5000)) === 1500, 'every page read when the count needs it')

  tables.delete('path_walks')
  check((await countGuidedWalks(since, 50)) === null, 'no table yet reads as "not run"')
}

// ------------------------------------------------------------------ views
{
  const buildingViews = [
    ...Array.from({ length: 1200 }, () => ({ id: nextId(), building_id: 'library', viewed_at: at(10) })),
    ...Array.from({ length: 3 }, () => ({ id: nextId(), building_id: 'hall', viewed_at: at(11) })),
    { id: nextId(), building_id: null, viewed_at: at(11) },
    { id: nextId(), building_id: 'library', viewed_at: '2026-07-01T00:00:00.000Z' },
  ]
  const placeEvents = [
    ...Array.from({ length: 4 }, () => ({ id: nextId(), place_id: 'ghat', place_kind: 'spot', kind: 'view', happened_at: at(12) })),
    { id: nextId(), place_id: 'ghat', place_kind: 'spot', kind: 'arrive', happened_at: at(12) },
    { id: nextId(), place_id: 'ghat', place_kind: 'spot', kind: 'view', happened_at: '2026-06-01T00:00:00.000Z' },
    { id: nextId(), place_id: 'library', place_kind: 'building', kind: 'view', happened_at: at(12) },
    { id: nextId(), place_id: 'bench', place_kind: 'photo', kind: 'view', happened_at: at(13) },
  ]
  tables.set('building_views', buildingViews)
  tables.set('place_events', placeEvents)

  const counts = await fetchViewCounts(since)
  check(counts.get('library') === 1200, `building views across pages, in the window: ${counts.get('library')}`)
  check(counts.get('hall') === 3, 'a quiet building')
  check(counts.get('ghat') === 4, `spot views in the same window, not arrivals: ${counts.get('ghat')}`)
  check(counts.get('bench') === 1, 'photo spot views too')

  tables.delete('place_events')
  const before = await fetchViewCounts(since)
  check(before.get('library') === 1200 && !before.has('ghat'), 'before migration 0007, buildings only')
}

console.log(`all ${checks} view count checks passed`)
