import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Camera,
  Clock,
  Images,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  SearchX,
  Trash2,
  TriangleAlert,
} from 'lucide-react'
import { usePhotoSpots } from '@/hooks/usePhotoSpots'
import { deletePhotoSpot } from '@/lib/photo-spots'
import { formatDateTime, formatRelativeTime } from '@/lib/format'
import { toThumbnailUrl } from '@/lib/storage'
import { useToast } from '@/lib/toast-context'
import type { PhotoSpot } from '@/types/database'
import { StatusBadge } from '@/components/CategoryPill'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { EmptyState } from '@/components/EmptyState'
import { Skeleton, SkeletonGroup } from '@/components/Skeleton'

type StatusFilter = 'all' | 'active' | 'inactive'

export default function PhotoSpotsPage() {
  const { spots, loading, error, reload, removeLocally } = usePhotoSpots()
  const { show } = useToast()

  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<StatusFilter>('all')

  const [pendingDelete, setPendingDelete] = useState<PhotoSpot | null>(null)
  const [deleting, setDeleting] = useState(false)

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()

    return spots.filter((spot) => {
      if (status === 'active' && !spot.is_active) return false
      if (status === 'inactive' && spot.is_active) return false
      if (!term) return true

      return (
        spot.name.toLowerCase().includes(term) ||
        (spot.description ?? '').toLowerCase().includes(term) ||
        (spot.best_time ?? '').toLowerCase().includes(term)
      )
    })
  }, [spots, search, status])

  const filtersApplied = search.trim() !== '' || status !== 'all'

  function clearFilters() {
    setSearch('')
    setStatus('all')
  }

  async function handleDelete() {
    if (!pendingDelete) return
    setDeleting(true)

    try {
      await deletePhotoSpot(pendingDelete)
      removeLocally(pendingDelete.id)
      show(`"${pendingDelete.name}" was deleted.`)
      setPendingDelete(null)
    } catch (caught) {
      show(caught instanceof Error ? caught.message : 'Could not delete this spot.', 'error')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl">Photo spots</h1>
          <p className="mt-1 text-sm text-muted">
            {loading
              ? 'Loading…'
              : `${spots.length} ${spots.length === 1 ? 'spot' : 'spots'} — the best places on campus to take a picture`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={reload}
            disabled={loading}
            className="flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2.5 text-sm font-medium transition hover:border-indigo/30 hover:text-indigo disabled:opacity-55"
          >
            <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} aria-hidden />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <Link
            to="/photo-spots/new"
            className="flex items-center gap-2 rounded-xl bg-indigo px-4 py-2.5 text-sm font-medium text-white shadow-soft transition hover:bg-indigo-2"
          >
            <Plus className="size-4" aria-hidden />
            Add spot
          </Link>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-6 flex items-start gap-2.5 rounded-card border border-clay/20 bg-clay/8 px-4 py-3.5 text-sm text-clay"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div>
            <p className="font-medium">Could not load photo spots</p>
            <p className="mt-0.5 text-clay/85">{error}</p>
          </div>
        </div>
      )}

      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted"
            aria-hidden
          />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name, description or best time"
            aria-label="Search photo spots"
            className="w-full rounded-xl border border-line bg-white py-2.5 pr-4 pl-11 text-sm outline-none transition placeholder:text-muted/70 focus:border-indigo focus:ring-4 focus:ring-indigo/10"
          />
        </div>

        <select
          value={status}
          onChange={(event) => setStatus(event.target.value as StatusFilter)}
          aria-label="Filter by status"
          className="rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none transition focus:border-indigo focus:ring-4 focus:ring-indigo/10"
        >
          <option value="all">All statuses</option>
          <option value="active">Live</option>
          <option value="inactive">Hidden</option>
        </select>
      </div>

      {loading ? (
        <SkeletonGroup label="Loading photo spots">
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((index) => (
              <div key={index} className="overflow-hidden rounded-card bg-white shadow-soft">
                <Skeleton className="aspect-16/10 w-full rounded-none" />
                <div className="p-4">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="mt-2 h-3 w-24" />
                </div>
              </div>
            ))}
          </div>
        </SkeletonGroup>
      ) : spots.length === 0 ? (
        <div className="mt-5 rounded-card bg-white shadow-soft">
          <EmptyState
            icon={Camera}
            title="No photo spots yet"
            description="Mark the places on campus worth photographing — a sunrise view, a temple courtyard at golden hour. Visitors see them as a separate layer on the map."
            action={{ label: 'Add the first spot', to: '/photo-spots/new' }}
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-5 rounded-card bg-white shadow-soft">
          <EmptyState
            icon={SearchX}
            title="No spots match"
            description="Nothing matches the current search and filters. Try a different term, or clear them to see all spots."
            action={{ label: 'Clear filters', onClick: clearFilters }}
          />
        </div>
      ) : (
        /* A gallery rather than a table: these records are mostly a picture and
           a time of day, so the sample shot is the useful thing to show. */
        <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((spot) => (
            <li
              key={spot.id}
              className="flex flex-col overflow-hidden rounded-card bg-white shadow-soft"
            >
              <div className="relative aspect-16/10 bg-paper">
                {spot.sample_photos.length > 0 ? (
                  <img
                    src={toThumbnailUrl(spot.sample_photos[0])}
                    alt=""
                    loading="lazy"
                    className="size-full object-cover"
                    onError={(event) => {
                      event.currentTarget.src = spot.sample_photos[0]
                    }}
                  />
                ) : (
                  <span className="grid size-full place-items-center text-muted">
                    <Images className="size-7" aria-hidden />
                  </span>
                )}

                {spot.sample_photos.length > 1 && (
                  <span className="absolute right-2 bottom-2 rounded-full bg-ink/70 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur">
                    +{spot.sample_photos.length - 1}
                  </span>
                )}
              </div>

              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 flex-1 font-medium">{spot.name}</p>
                  <StatusBadge active={spot.is_active} />
                </div>

                {spot.best_time && (
                  <p className="mt-1.5 flex items-center gap-1.5 text-sm text-saffron">
                    <Clock className="size-3.5" aria-hidden />
                    {spot.best_time}
                  </p>
                )}

                {spot.description && (
                  <p className="mt-2 line-clamp-2 text-sm text-muted">{spot.description}</p>
                )}

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3">
                  <span
                    className="text-xs text-muted"
                    title={formatDateTime(spot.created_at)}
                  >
                    Added {formatRelativeTime(spot.created_at)}
                  </span>

                  <div className="flex items-center gap-1">
                    <Link
                      to={`/photo-spots/${spot.id}/edit`}
                      className="grid size-8 place-items-center rounded-lg text-muted transition hover:bg-indigo/10 hover:text-indigo"
                      aria-label={`Edit ${spot.name}`}
                    >
                      <Pencil className="size-4" aria-hidden />
                    </Link>
                    <button
                      type="button"
                      onClick={() => setPendingDelete(spot)}
                      className="grid size-8 place-items-center rounded-lg text-muted transition hover:bg-clay/10 hover:text-clay"
                      aria-label={`Delete ${spot.name}`}
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {filtersApplied && !loading && filtered.length > 0 && (
        <p className="mt-3 text-sm text-muted">
          Showing {filtered.length} of {spots.length}.{' '}
          <button
            type="button"
            onClick={clearFilters}
            className="font-medium text-indigo underline-offset-2 hover:underline"
          >
            Clear filters
          </button>
        </p>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete this photo spot?"
        description={
          pendingDelete
            ? `"${pendingDelete.name}" and its sample photos will be permanently removed. This cannot be undone.`
            : ''
        }
        confirmLabel="Delete spot"
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  )
}
