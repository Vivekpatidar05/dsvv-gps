import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Brain, Clock, TriangleAlert } from 'lucide-react'
import { fetchLearningData, type LearningData } from '@/lib/learning-data'
import { backtest, learnedStayMinutes, movesFrom, visitMinutesOf, MIN_TEST_MOVES } from '@/lib/learning'
import { useCampusIntelligence } from '@/hooks/useCampusIntelligence'
import { MigrationNotice } from '@/components/MigrationNotice'
import { Skeleton, SkeletonGroup } from '@/components/Skeleton'

const percent = (value: number) => `${Math.round(value * 100)}%`

/**
 * What Plan My Visit has learned from real visits: how long people really
 * stay at each place (and what the planner now assumes), where they go
 * next, and whether "people went next to…" predicts better than simply
 * suggesting the most popular places — tested on visits it was not built from.
 */
export function LearningSection() {
  const campus = useCampusIntelligence()
  const [data, setData] = useState<LearningData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (campus !== 'ready') {
      if (campus !== 'checking') setLoading(false)
      return
    }
    let cancelled = false
    fetchLearningData()
      .then((result) => {
        if (!cancelled) setData(result)
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : 'Could not load what the planner learned.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [campus])

  const stays = useMemo(() => {
    if (!data) return []
    return [...data.stats.entries()]
      .flatMap(([id, stats]) => {
        const place = data.places.get(id)
        if (!place || stats.dwellCount === 0) return []
        const planned = visitMinutesOf(place)
        return [{ place, stats, planned, used: learnedStayMinutes(planned, stats) }]
      })
      .sort((a, b) => b.stats.dwellCount - a.stats.dwellCount)
      .slice(0, 12)
  }, [data])

  const topMoves = useMemo(
    () => (data ? [...data.transitions].sort((a, b) => b.count - a.count).slice(0, 8) : []),
    [data],
  )
  const evaluation = useMemo(() => (data ? backtest(movesFrom(data.events)) : null), [data])
  const nameOf = (id: string) => data?.places.get(id)?.name ?? 'A place since removed'

  return (
    <section className="mt-6 rounded-card bg-white shadow-soft">
      <header className="border-b border-line px-5 py-4">
        <h2 className="flex items-center gap-2 text-base">
          <Brain className="size-4 text-accent" aria-hidden />
          What the visit planner has learned
        </h2>
        <p className="mt-0.5 text-sm text-muted">
          From anonymous visits in the last 180 days: how long people stay, and where they go next.
          No figure is shown or used until enough visits stand behind it.
        </p>
      </header>

      <div className="p-5">
        {campus === 'missing' ? (
          <MigrationNotice feature="learning from visits" compact />
        ) : loading ? (
          <SkeletonGroup label="Loading">
            <Skeleton className="h-48 rounded-card" />
          </SkeletonGroup>
        ) : error ? (
          <p role="alert" className="flex items-start gap-2 text-sm text-clay">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            {error}
          </p>
        ) : !data || data.stats.size === 0 ? (
          <p className="text-sm text-muted">
            Nothing recorded yet. Visits are counted once visitors use the new version of the app —
            opening a place, arriving at it, and how long they stay.
          </p>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                <Clock className="size-4 text-muted" aria-hidden />
                Time at each place
              </h3>
              {stays.length === 0 ? (
                <p className="mt-2 text-sm text-muted">No stays recorded yet — arrivals are counted, stays follow.</p>
              ) : (
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-left text-xs text-muted">
                      <tr className="border-b border-line">
                        <th className="py-2 pr-3 font-medium">Place</th>
                        <th className="py-2 pr-3 font-medium">Planned</th>
                        <th className="py-2 pr-3 font-medium">Measured</th>
                        <th className="py-2 font-medium">Now used</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {stays.map(({ place, stats, planned, used }) => (
                        <tr key={place.id}>
                          <td className="py-2 pr-3">{place.name}</td>
                          <td className="tabular py-2 pr-3">{planned} min</td>
                          <td className="tabular py-2 pr-3 text-muted">
                            {stats.dwellMedian === null
                              ? `${stats.dwellCount} ${stats.dwellCount === 1 ? 'stay' : 'stays'} so far`
                              : `${Math.round(stats.dwellMedian)} min, from ${stats.dwellCount}`}
                          </td>
                          <td className="tabular py-2 font-medium">{used} min</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="mt-2 text-xs text-muted">
                    “Now used” blends the planned time with the measured one, trusting the
                    measurement more as stays add up — five stays count as much as the plan.
                  </p>
                </div>
              )}
            </div>

            <div className="space-y-6">
              <div>
                <h3 className="text-sm font-semibold">Where people go next</h3>
                {topMoves.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">
                    No route between two places has been taken twice yet.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-1.5 text-sm">
                    {topMoves.map((move) => (
                      <li key={`${move.from}>${move.to}`} className="flex items-center gap-2">
                        <span className="min-w-0 truncate">{nameOf(move.from)}</span>
                        <ArrowRight className="size-3.5 shrink-0 text-muted" aria-hidden />
                        <span className="min-w-0 truncate">{nameOf(move.to)}</span>
                        <span className="tabular ml-auto shrink-0 text-xs text-muted">{move.count}×</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-xl bg-paper px-4 py-3">
                <h3 className="text-sm font-semibold">Are the suggestions any good?</h3>
                {evaluation ? (
                  <>
                    <p className="mt-1 text-sm">
                      Tested on the newest {evaluation.tested} moves, “people went next to…” had the
                      real next place in its top three{' '}
                      <span className="font-semibold">{percent(evaluation.modelHitRate)}</span> of
                      the time — against {percent(evaluation.baselineHitRate)} for simply suggesting
                      the most popular places.
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      Mean reciprocal rank {evaluation.modelMrr.toFixed(2)} against{' '}
                      {evaluation.baselineMrr.toFixed(2)}.{' '}
                      {evaluation.modelHitRate > evaluation.baselineHitRate
                        ? 'The suggestions earn their place in the app.'
                        : 'Not better than popularity yet — the app shows suggestions only where a pair has been seen repeatedly.'}
                    </p>
                  </>
                ) : (
                  <p className="mt-1 text-sm text-muted">
                    Not enough visits to test yet: it needs at least {MIN_TEST_MOVES} recent moves
                    between places to hold back and check against.
                  </p>
                )}
                {data.eventsCapped && (
                  <p className="mt-1 text-xs text-muted">Tested on the most recent 20,000 events.</p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
