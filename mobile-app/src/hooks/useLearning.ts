import { useMemo } from 'react'
import { useCachedQuery } from './useCachedQuery'
import { supabase } from '@/lib/supabase'
import { popularityOf, type PlaceStats, type Transition } from '@/lib/learning'

/**
 * What visitors have taught the planner, cached on the phone like everything
 * else so a plan made offline still uses it.
 *
 * Both functions arrive with migration 0007. Until it has been run PostgREST
 * reports them missing (PGRST202), which is not a failure: there is simply
 * nothing learned yet, and the planner uses its hand-set figures.
 */

interface LearningData {
  stats: ({ id: string } & PlaceStats)[]
  transitions: Transition[]
}

const EMPTY: LearningData = { stats: [], transitions: [] }

function isMissingFunction(error: { code?: string; message: string }): boolean {
  return (
    error.code === 'PGRST202' ||
    error.code === '42883' ||
    /could not find the function|does not exist/i.test(error.message)
  )
}

/** PostgREST answers at most this many rows per request on Supabase. */
const PAGE_ROWS = 1000

/**
 * Every pair of places one after the other, a page at a time: a pair per
 * route people take between two places can run past one page as visits
 * accumulate. Null when the function does not exist yet.
 */
async function fetchTransitions(): Promise<{ from_id: string; to_id: string; transitions: number }[] | null> {
  const rows: { from_id: string; to_id: string; transitions: number }[] = []
  for (let from = 0; ; from += PAGE_ROWS) {
    const { data, error } = await supabase
      .rpc('next_place_counts')
      .order('from_id')
      .order('to_id')
      .range(from, from + PAGE_ROWS - 1)
    if (error) {
      if (isMissingFunction(error)) return null
      throw new Error(error.message)
    }
    rows.push(...(data ?? []))
    if (!data || data.length < PAGE_ROWS) return rows
  }
}

async function fetchLearning(): Promise<LearningData> {
  const [stats, next] = await Promise.all([supabase.rpc('place_learning'), fetchTransitions()])
  if (stats.error) {
    if (isMissingFunction(stats.error)) return EMPTY
    throw new Error(stats.error.message)
  }
  if (next === null) return EMPTY
  return {
    stats: (stats.data ?? []).map((row) => ({
      id: row.place_id,
      views: Number(row.views) || 0,
      arrivals: Number(row.arrivals) || 0,
      dwellCount: Number(row.dwell_count) || 0,
      dwellMedian:
        row.dwell_median === null || row.dwell_median === undefined
          ? null
          : Number(row.dwell_median),
    })),
    transitions: next.map((row) => ({
      from: row.from_id,
      to: row.to_id,
      count: Number(row.transitions) || 0,
    })),
  }
}

export interface Learning {
  stats: Map<string, PlaceStats>
  transitions: Transition[]
  /** Popularity of the most visited place, the scale for popularity bonuses. */
  busiest: number
}

export function useLearning(): Learning {
  const query = useCachedQuery<LearningData>('learning', fetchLearning)
  return useMemo(() => {
    const data = query.data ?? EMPTY
    const stats = new Map<string, PlaceStats>()
    let busiest = 0
    for (const row of data.stats) {
      const entry: PlaceStats = {
        views: row.views,
        arrivals: row.arrivals,
        dwellCount: row.dwellCount,
        dwellMedian: row.dwellMedian,
      }
      stats.set(row.id, entry)
      busiest = Math.max(busiest, popularityOf(entry))
    }
    return { stats, transitions: data.transitions, busiest }
  }, [query.data])
}
