import {
  Building2,
  ChartColumn,
  DoorOpen,
  Landmark,
  RefreshCw,
  ScanLine,
  TriangleAlert,
  Users,
} from 'lucide-react'
import { useDashboardData } from '@/hooks/useDashboardData'
import { formatDateTime, formatRelativeTime } from '@/lib/format'
import { EmptyState } from '@/components/EmptyState'
import { Skeleton, SkeletonGroup } from '@/components/Skeleton'
import { StatCard, StatCardSkeleton } from '@/components/StatCard'
import { TopBuildingsChart } from '@/components/TopBuildingsChart'

/**
 * Descending widths so the loading state reads as a bar chart rather than a
 * list. Written out in full because Tailwind scans source for complete class
 * names — a computed `w-[${n}%]` would produce no CSS.
 */
const CHART_SKELETON_WIDTHS = [
  'w-[72%]',
  'w-[63%]',
  'w-[55%]',
  'w-[46%]',
  'w-[38%]',
  'w-[30%]',
]

export default function DashboardPage() {
  const { data, loading, error, reload } = useDashboardData()

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl">Dashboard</h1>
          <p className="mt-1 text-sm text-muted">
            Campus content and visitor activity at a glance.
          </p>
        </div>
        <button
          type="button"
          onClick={reload}
          disabled={loading}
          className="flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2 text-sm font-medium transition hover:border-indigo/30 hover:text-indigo disabled:opacity-55"
        >
          <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} aria-hidden />
          Refresh
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-6 flex items-start gap-2.5 rounded-card border border-clay/20 bg-clay/8 px-4 py-3.5 text-sm text-clay"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div>
            <p className="font-medium">Could not load the dashboard</p>
            <p className="mt-0.5 text-clay/85">{error}</p>
            <p className="mt-1.5 text-clay/85">
              If this says the project is paused, open your Supabase dashboard and resume it —
              free projects pause after seven days of inactivity.
            </p>
          </div>
        </div>
      )}

      {/* Stat cards */}
      <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {loading || !data ? (
          <SkeletonGroup label="Loading campus statistics" className="contents">
            {[0, 1, 2, 3].map((index) => (
              <StatCardSkeleton key={index} />
            ))}
          </SkeletonGroup>
        ) : (
          <>
            <StatCard
              icon={Building2}
              label="Buildings"
              value={data.buildingCount}
              tone="bg-teal/10 text-teal"
            />
            <StatCard
              icon={Landmark}
              label="Tourist spots"
              value={data.touristSpotCount}
              tone="bg-clay/10 text-clay"
            />
            <StatCard
              icon={Users}
              label="Visitors today"
              value={data.visitorsToday}
              hint="Since midnight"
              tone="bg-saffron-lt text-saffron"
            />
            <StatCard
              icon={ScanLine}
              label="Check-ins this week"
              value={data.checkinsThisWeek}
              hint="Last 7 days"
              tone="bg-sky/10 text-sky"
            />
          </>
        )}
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        {/* Most viewed buildings */}
        <section className="rounded-card bg-white shadow-soft lg:col-span-3">
          <header className="border-b border-line px-5 py-4">
            <h2 className="text-base">Most viewed buildings</h2>
            <p className="mt-0.5 text-sm text-muted">
              Counted every time a visitor opens a building in the mobile app.
            </p>
          </header>

          <div className="p-5">
            {loading || !data ? (
              <SkeletonGroup label="Loading building views">
                <div className="space-y-3">
                  {CHART_SKELETON_WIDTHS.map((width, index) => (
                    <div key={index} className="flex items-center gap-3">
                      <Skeleton className="h-4 w-28 shrink-0" />
                      <Skeleton className={`h-6 ${width}`} />
                    </div>
                  ))}
                </div>
              </SkeletonGroup>
            ) : data.topBuildings.length > 0 ? (
              <TopBuildingsChart data={data.topBuildings} />
            ) : (
              <EmptyState
                icon={ChartColumn}
                title={data.buildingCount === 0 ? 'No buildings yet' : 'No views recorded yet'}
                description={
                  data.buildingCount === 0
                    ? 'Once buildings are added and visitors start opening them in the mobile app, the ten most popular appear here.'
                    : 'This chart fills in as visitors scan the QR codes placed around campus.'
                }
              />
            )}
          </div>
        </section>

        {/* Recent check-ins */}
        <section className="rounded-card bg-white shadow-soft lg:col-span-2">
          <header className="border-b border-line px-5 py-4">
            <h2 className="text-base">Recent check-ins</h2>
            <p className="mt-0.5 text-sm text-muted">Visitors scanning the gate QR code.</p>
          </header>

          <div className="p-5">
            {loading || !data ? (
              <SkeletonGroup label="Loading recent check-ins">
                <ul className="space-y-4">
                  {[0, 1, 2, 3, 4].map((index) => (
                    <li key={index} className="flex items-center gap-3">
                      <Skeleton className="size-9 shrink-0 rounded-xl" />
                      <div className="flex-1">
                        <Skeleton className="h-4 w-24" />
                        <Skeleton className="mt-1.5 h-3 w-32" />
                      </div>
                    </li>
                  ))}
                </ul>
              </SkeletonGroup>
            ) : data.recentCheckins.length > 0 ? (
              <ul className="space-y-4">
                {data.recentCheckins.map((checkin) => (
                  <li key={checkin.id} className="flex items-center gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-saffron-lt">
                      <DoorOpen className="size-4 text-saffron" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium capitalize">
                        {checkin.gate} gate
                      </p>
                      <p className="text-xs text-muted" title={formatDateTime(checkin.checked_in_at)}>
                        {formatRelativeTime(checkin.checked_in_at)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={ScanLine}
                title="No check-ins yet"
                description="Visitors appear here the moment they scan the QR code at the main gate."
              />
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
