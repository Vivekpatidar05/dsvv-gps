import { useState } from 'react'
import {
  Building2,
  CalendarDays,
  ChartColumn,
  Clock,
  ScanLine,
  TrendingUp,
  TriangleAlert,
  Users,
} from 'lucide-react'
import { useAnalytics } from '@/hooks/useAnalytics'
import { RANGE_OPTIONS, type AnalyticsRange } from '@/lib/analytics'
import { CheckinsTrendChart } from '@/components/analytics/CheckinsTrendChart'
import { PeakHoursChart } from '@/components/analytics/PeakHoursChart'
import { EmptyState } from '@/components/EmptyState'
import { Skeleton, SkeletonGroup } from '@/components/Skeleton'
import { StatCard, StatCardSkeleton } from '@/components/StatCard'
import { TopBuildingsChart } from '@/components/TopBuildingsChart'
import { LearningSection } from '@/components/analytics/LearningSection'

export default function AnalyticsPage() {
  const [range, setRange] = useState<AnalyticsRange>('30d')
  const { data, loading, error } = useAnalytics(range)

  const hasCheckins = (data?.totalCheckins ?? 0) > 0

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl">Analytics</h1>
          <p className="mt-1 text-sm text-muted">
            Visitor activity from gate check-ins and building views.
          </p>
        </div>

        {/* Segmented control rather than a dropdown: three options, and the
            current range should be readable without opening anything. */}
        <div
          role="radiogroup"
          aria-label="Date range"
          className="flex rounded-xl bg-paper p-1"
        >
          {RANGE_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={range === option.value}
              onClick={() => setRange(option.value)}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                range === option.value
                  ? 'bg-white text-ink shadow-soft'
                  : 'text-muted hover:text-ink'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-6 flex items-start gap-2.5 rounded-card border border-clay/20 bg-clay/8 px-4 py-3.5 text-sm text-clay"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div>
            <p className="font-medium">Could not load analytics</p>
            <p className="mt-0.5 text-clay/85">{error}</p>
            <p className="mt-1.5 text-clay/85">
              If this mentions a missing function, re-run{' '}
              <code className="font-mono text-xs">supabase/schema.sql</code> — the analytics
              functions were added to it after the tables.
            </p>
          </div>
        </div>
      )}

      <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {loading || !data ? (
          <SkeletonGroup label="Loading visitor statistics" className="contents">
            {[0, 1, 2, 3].map((index) => (
              <StatCardSkeleton key={index} />
            ))}
          </SkeletonGroup>
        ) : (
          <>
            <StatCard
              icon={ScanLine}
              label="Total check-ins"
              value={data.totalCheckins}
              hint={RANGE_OPTIONS.find((option) => option.value === range)?.label}
              tone="bg-accent-lt text-accent"
            />
            <StatCard
              icon={TrendingUp}
              label="Daily average"
              value={Math.round(data.dailyAverage)}
              hint="Visitors per day"
              tone="bg-teal/10 text-teal"
            />
            <StatCard
              icon={CalendarDays}
              label="Busiest day"
              value={data.busiestDay?.checkins ?? 0}
              hint={data.busiestDay && hasCheckins ? data.busiestDay.label : 'No data yet'}
              tone="bg-sky/10 text-sky"
            />
            <StatCard
              icon={Clock}
              label="Peak hour"
              value={data.busiestHour?.checkins ?? 0}
              hint={data.busiestHour && hasCheckins ? data.busiestHour.label : 'No data yet'}
              tone="bg-clay/10 text-clay"
            />
          </>
        )}
      </section>

      <section className="mt-6 rounded-card bg-white shadow-soft">
        <header className="border-b border-line px-5 py-4">
          <h2 className="text-base">Visitors over time</h2>
          <p className="mt-0.5 text-sm text-muted">
            Gate check-ins per day. Every day in the range is shown, so quiet days appear as
            gaps rather than being skipped.
          </p>
        </header>
        <div className="p-5">
          {loading || !data ? (
            <SkeletonGroup label="Loading visitor trend">
              <Skeleton className="h-[280px] rounded-card" />
            </SkeletonGroup>
          ) : hasCheckins ? (
            <CheckinsTrendChart data={data.byDay} />
          ) : (
            <EmptyState
              icon={Users}
              title="No check-ins recorded yet"
              description="This chart fills in once visitors start scanning the QR code at the main gate. Print the gate sign from the QR Centre to begin collecting them."
              action={{ label: 'Open QR Centre', to: '/qr-codes' }}
            />
          )}
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <section className="rounded-card bg-white shadow-soft lg:col-span-2">
          <header className="border-b border-line px-5 py-4">
            <h2 className="text-base">Peak hours</h2>
            <p className="mt-0.5 text-sm text-muted">
              Check-ins by hour of day, Indian Standard Time. The busiest hour is highlighted.
            </p>
          </header>
          <div className="p-5">
            {loading || !data ? (
              <SkeletonGroup label="Loading peak hours">
                <Skeleton className="h-[260px] rounded-card" />
              </SkeletonGroup>
            ) : hasCheckins ? (
              <PeakHoursChart data={data.byHour} />
            ) : (
              <EmptyState
                icon={Clock}
                title="No arrivals to chart"
                description="Once check-ins start, this shows which hours are busiest — useful for staffing the gate."
              />
            )}
          </div>
        </section>

        <section className="rounded-card bg-white shadow-soft lg:col-span-3">
          <header className="border-b border-line px-5 py-4">
            <h2 className="text-base">Most viewed buildings</h2>
            <p className="mt-0.5 text-sm text-muted">
              Opened most often in the mobile app during this period.
            </p>
          </header>
          <div className="p-5">
            {loading || !data ? (
              <SkeletonGroup label="Loading building popularity">
                <Skeleton className="h-[280px] rounded-card" />
              </SkeletonGroup>
            ) : data.topBuildings.length > 0 ? (
              <TopBuildingsChart data={data.topBuildings} />
            ) : (
              <EmptyState
                icon={ChartColumn}
                title="No building views in this period"
                description="Views are recorded when a visitor opens a building in the mobile app. Try a longer date range, or check back once the app is in visitors' hands."
              />
            )}
          </div>
        </section>
      </div>

      <LearningSection />

      {!loading && data && (
        <p className="mt-6 flex items-start gap-2 text-xs text-muted">
          <Building2 className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>
            Check-ins and building views are recorded anonymously — no names, no device
            identifiers, nothing that could identify an individual visitor. Days and hours are
            bucketed in Indian Standard Time.
          </span>
        </p>
      )}
    </div>
  )
}
