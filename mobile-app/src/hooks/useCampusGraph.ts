import { useMemo } from 'react'
import { useCachedQuery } from './useCachedQuery'
import { fetchCampusPaths } from '@/lib/campus-paths'
import { buildCampusGraph, type CampusGraph, type CampusPathSegment } from '@/lib/campus-graph'

/**
 * The campus path network, cached and turned into a routing graph.
 *
 * The graph is derived with useMemo rather than stored: it is cheap to build
 * from a few hundred segments, and keeping only the segments in the cache
 * means a schema change to the graph shape can never leave stale, unusable
 * structures on someone's phone.
 */
export function useCampusGraph(): { graph: CampusGraph | null; loading: boolean } {
  const query = useCachedQuery<CampusPathSegment[]>('campus-paths', fetchCampusPaths)

  const graph = useMemo(() => {
    if (!query.data || query.data.length === 0) return null
    return buildCampusGraph(query.data)
  }, [query.data])

  return { graph, loading: query.loading }
}
