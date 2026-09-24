import { supabase } from './supabase'
import { isMissingSchema } from './migration'

/**
 * How often each place is opened in the app, for the content studio's
 * fix-first order.
 *
 * Buildings have counted views since the first release (building_views,
 * readable by admins). Tourist and photo spots are counted from migration
 * 0007 onwards (place_learning()); until then their views read as zero, and
 * they rank by what they lack alone.
 */

const PAGE_ROWS = 1000
const MAX_ROWS = 50_000

export async function fetchViewCounts(since: Date): Promise<Map<string, number>> {
  const counts = new Map<string, number>()
  for (let from = 0; from < MAX_ROWS; from += PAGE_ROWS) {
    const { data, error } = await supabase
      .from('building_views')
      .select('building_id')
      .gte('viewed_at', since.toISOString())
      .order('id', { ascending: true })
      .range(from, from + PAGE_ROWS - 1)
    if (error) throw new Error(error.message)
    for (const row of data ?? []) {
      if (row.building_id) counts.set(row.building_id, (counts.get(row.building_id) ?? 0) + 1)
    }
    if (!data || data.length < PAGE_ROWS) break
  }

  const learning = await supabase.rpc('place_learning')
  if (learning.error) {
    if (!isMissingSchema(learning.error)) throw new Error(learning.error.message)
  } else {
    for (const row of learning.data ?? []) {
      if (row.place_kind === 'building') continue
      counts.set(row.place_id, Number(row.views))
    }
  }
  return counts
}
