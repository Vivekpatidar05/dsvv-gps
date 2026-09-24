/**
 * Paths nobody walks any more.
 *
 * Every guided walk in the app records which mapped paths it used (a path
 * and a date — see path_walks in migration 0007). A path that has gone
 * unused while plenty of walks happened elsewhere is worth a look: it may be
 * closed, fenced off, flooded, or drawn where no path is.
 *
 * Silence only means something against enough noise, so nothing is flagged
 * until there have been MIN_WALKS_TO_JUDGE guided walks in the window, and
 * a path drawn within the window is too new to judge.
 *
 * Pure, and checked by scripts/test-stats.mjs.
 */

export const STALE_DAYS = 60
export const MIN_WALKS_TO_JUDGE = 50

export interface UsageInput {
  id: string
  created_at: string
  is_active: boolean
}

export interface UsageStat {
  pathId: string
  walks: number
  lastWalked: string | null
  allWalks: number
}

export interface UsageReport {
  /** Whether enough walks happened for silence to mean anything. */
  judged: boolean
  /** Guided walks on any path in the window. */
  allWalks: number
  stale: Set<string>
  lastWalked: Map<string, string | null>
}

export function pathUsage(paths: UsageInput[], stats: UsageStat[], now: Date): UsageReport {
  const allWalks = stats.reduce((most, stat) => Math.max(most, stat.allWalks), 0)
  const byPath = new Map(stats.map((stat) => [stat.pathId, stat]))
  const judged = allWalks >= MIN_WALKS_TO_JUDGE
  const windowStart = now.getTime() - STALE_DAYS * 86_400_000
  const stale = new Set<string>()
  if (judged) {
    for (const path of paths) {
      if (!path.is_active) continue
      if (new Date(path.created_at).getTime() > windowStart) continue
      if ((byPath.get(path.id)?.walks ?? 0) === 0) stale.add(path.id)
    }
  }
  return {
    judged,
    allWalks,
    stale,
    lastWalked: new Map(paths.map((path) => [path.id, byPath.get(path.id)?.lastWalked ?? null])),
  }
}
