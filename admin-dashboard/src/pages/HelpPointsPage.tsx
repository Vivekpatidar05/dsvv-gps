import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  LifeBuoy,
  MapPin,
  MapPinOff,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  SearchX,
  Trash2,
  TriangleAlert,
} from 'lucide-react'
import { useHelpPoints } from '@/hooks/useHelpPoints'
import { deleteHelpPoint, HELP_KIND_DETAILS } from '@/lib/help-points'
import { useToast } from '@/lib/toast-context'
import { HELP_POINT_KINDS, type HelpPoint, type HelpPointKind } from '@/types/database'
import { HELP_KIND_ICONS } from '@/components/HelpKindIcon'
import { StatusBadge } from '@/components/CategoryPill'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { EmptyState } from '@/components/EmptyState'
import { Skeleton, SkeletonGroup } from '@/components/Skeleton'

type KindFilter = 'all' | HelpPointKind

export default function HelpPointsPage() {
  const { points, loading, error, missingTable, reload, removeLocally } = useHelpPoints()
  const { show } = useToast()

  const [kind, setKind] = useState<KindFilter>('all')
  const [pendingDelete, setPendingDelete] = useState<HelpPoint | null>(null)
  const [deleting, setDeleting] = useState(false)

  const filtered = useMemo(
    () => (kind === 'all' ? points : points.filter((point) => point.kind === kind)),
    [points, kind],
  )

  async function handleDelete() {
    if (!pendingDelete) return
    setDeleting(true)

    try {
      await deleteHelpPoint(pendingDelete.id)
      removeLocally(pendingDelete.id)
      show(`"${pendingDelete.name}" was deleted.`)
      setPendingDelete(null)
    } catch (caught) {
      show(caught instanceof Error ? caught.message : 'Could not delete this help point.', 'error')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl">Help points</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            {loading
              ? 'Loading…'
              : 'Gates, the help desk, security and medical numbers, and water or toilets outside buildings — what the app’s Help screen shows someone lost or in trouble.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={reload}
            disabled={loading}
            className="flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2.5 text-sm font-medium transition hover:border-brand/30 hover:text-brand disabled:opacity-55"
          >
            <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} aria-hidden />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          {!missingTable && (
            <Link
              to="/help-points/new"
              className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-medium text-white shadow-soft transition hover:bg-brand-2"
            >
              <Plus className="size-4" aria-hidden />
              Add help point
            </Link>
          )}
        </div>
      </div>

      {missingTable && (
        <div
          role="alert"
          className="mt-6 rounded-card border border-accent/25 bg-accent-lt px-5 py-4 text-sm"
        >
          <p className="font-medium">One step before this page can be used</p>
          <p className="mt-1 text-muted">
            The help points table has not been created in the database yet. Open the Supabase
            dashboard, go to <span className="font-medium text-ink">SQL Editor</span>, paste the
            contents of{' '}
            <code className="rounded bg-white px-1.5 py-0.5 text-xs">
              supabase/migrations/0006_help_points.sql
            </code>{' '}
            and press Run. Then press Refresh here. Until then the app’s Help screen still works;
            it just has no gates or campus numbers to show.
          </p>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-6 flex items-start gap-2.5 rounded-card border border-clay/20 bg-clay/8 px-4 py-3.5 text-sm text-clay"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div>
            <p className="font-medium">Could not load help points</p>
            <p className="mt-0.5 text-clay/85">{error}</p>
          </div>
        </div>
      )}

      {!missingTable && (
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <select
            value={kind}
            onChange={(event) => setKind(event.target.value as KindFilter)}
            aria-label="Filter by kind"
            className="rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/10"
          >
            <option value="all">All kinds</option>
            {HELP_POINT_KINDS.map((value) => (
              <option key={value} value={value}>
                {HELP_KIND_DETAILS[value].label}
              </option>
            ))}
          </select>
          <p className="text-xs text-muted">
            India’s emergency numbers — 112, 108 and 1091 — are built into the app and need no
            entry here.
          </p>
        </div>
      )}

      {missingTable ? null : loading ? (
        <SkeletonGroup label="Loading help points">
          <div className="mt-5 space-y-3">
            {[0, 1, 2, 3].map((index) => (
              <Skeleton key={index} className="h-18 rounded-card" />
            ))}
          </div>
        </SkeletonGroup>
      ) : points.length === 0 ? (
        <div className="mt-5 rounded-card bg-white shadow-soft">
          <EmptyState
            icon={LifeBuoy}
            title="No help points yet"
            description="Start with what a lost visitor needs most: the main gate, the help desk, and the security and medical numbers. Only numbers entered here are shown — the app never guesses one."
            action={{ label: 'Add the first help point', to: '/help-points/new' }}
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-5 rounded-card bg-white shadow-soft">
          <EmptyState
            icon={SearchX}
            title="None of this kind"
            description="There are no help points of this kind yet."
            action={{ label: 'Show all kinds', onClick: () => setKind('all') }}
          />
        </div>
      ) : (
        <ul className="mt-5 divide-y divide-line overflow-hidden rounded-card bg-white shadow-soft">
          {filtered.map((point) => {
            const Icon = HELP_KIND_ICONS[point.kind]
            const pinned = point.latitude !== null && point.longitude !== null
            return (
              <li key={point.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-lt text-accent">
                  <Icon className="size-5" aria-hidden />
                </span>

                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium tracking-wide text-accent uppercase">
                    {HELP_KIND_DETAILS[point.kind].label}
                  </p>
                  <p className="font-medium">{point.name}</p>
                  {point.name_hi && <p className="text-sm text-muted">{point.name_hi}</p>}
                </div>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm text-muted">
                  {point.phone && (
                    <span className="flex items-center gap-1.5 tabular-nums">
                      <Phone className="size-3.5" aria-hidden />
                      {point.phone}
                    </span>
                  )}
                  <span className="flex items-center gap-1.5">
                    {pinned ? (
                      <MapPin className="size-3.5" aria-hidden />
                    ) : (
                      <MapPinOff className="size-3.5" aria-hidden />
                    )}
                    {pinned ? 'On the map' : 'Phone only'}
                  </span>
                  <StatusBadge active={point.is_active} />
                </div>

                <div className="flex items-center gap-1">
                  <Link
                    to={`/help-points/${point.id}/edit`}
                    className="grid size-8 place-items-center rounded-lg text-muted transition hover:bg-brand/10 hover:text-brand"
                    aria-label={`Edit ${point.name}`}
                  >
                    <Pencil className="size-4" aria-hidden />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setPendingDelete(point)}
                    className="grid size-8 place-items-center rounded-lg text-muted transition hover:bg-clay/10 hover:text-clay"
                    aria-label={`Delete ${point.name}`}
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete this help point?"
        description={
          pendingDelete
            ? `"${pendingDelete.name}" will be removed from the app’s Help screen. This cannot be undone.`
            : ''
        }
        confirmLabel="Delete help point"
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  )
}
