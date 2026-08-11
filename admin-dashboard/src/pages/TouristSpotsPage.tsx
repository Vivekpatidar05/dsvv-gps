import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Camera,
  CameraOff,
  Landmark,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  SearchX,
  Trash2,
  TriangleAlert,
} from 'lucide-react'
import { useTouristSpots } from '@/hooks/useTouristSpots'
import { deleteTouristSpot } from '@/lib/tourist-spots'
import { TOURIST_CATEGORIES } from '@/types/database'
import type { TouristSpot, TouristCategory } from '@/types/database'
import { TOURIST_CATEGORY_META } from '@/lib/categories'
import { formatDateTime, formatRelativeTime } from '@/lib/format'
import { useToast } from '@/lib/toast-context'
import { CategoryPill, StatusBadge } from '@/components/CategoryPill'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { EmptyState } from '@/components/EmptyState'
import { Skeleton, SkeletonGroup } from '@/components/Skeleton'

type CategoryFilter = TouristCategory | 'all'
type StatusFilter = 'all' | 'active' | 'inactive'

const SELECT_CLASSES =
  'rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none transition ' +
  'focus:border-indigo focus:ring-4 focus:ring-indigo/10'

export default function TouristSpotsPage() {
  const { spots, loading, error, reload, removeLocally } = useTouristSpots()
  const { show } = useToast()

  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<CategoryFilter>('all')
  const [status, setStatus] = useState<StatusFilter>('all')

  const [pendingDelete, setPendingDelete] = useState<TouristSpot | null>(null)
  const [deleting, setDeleting] = useState(false)

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()

    return spots.filter((spot) => {
      if (category !== 'all' && spot.category !== category) return false
      if (status === 'active' && !spot.is_active) return false
      if (status === 'inactive' && spot.is_active) return false
      if (!term) return true

      return (
        spot.name.toLowerCase().includes(term) ||
        spot.slug.toLowerCase().includes(term) ||
        (spot.short_desc ?? '').toLowerCase().includes(term)
      )
    })
  }, [spots, search, category, status])

  const filtersApplied = search.trim() !== '' || category !== 'all' || status !== 'all'

  function clearFilters() {
    setSearch('')
    setCategory('all')
    setStatus('all')
  }

  async function handleDelete() {
    if (!pendingDelete) return
    setDeleting(true)

    try {
      await deleteTouristSpot(pendingDelete)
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
          <h1 className="text-2xl">Tourist spots</h1>
          <p className="mt-1 text-sm text-muted">
            {loading
              ? 'Loading…'
              : `${spots.length} ${spots.length === 1 ? 'spot' : 'spots'} — temples, heritage sites, gardens and research centres`}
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
            to="/tourist-spots/new"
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
            <p className="font-medium">Could not load tourist spots</p>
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
            placeholder="Search by name, slug or description"
            aria-label="Search tourist spots"
            className="w-full rounded-xl border border-line bg-white py-2.5 pr-4 pl-11 text-sm outline-none transition placeholder:text-muted/70 focus:border-indigo focus:ring-4 focus:ring-indigo/10"
          />
        </div>

        <select
          value={category}
          onChange={(event) => setCategory(event.target.value as CategoryFilter)}
          aria-label="Filter by category"
          className={SELECT_CLASSES}
        >
          <option value="all">All categories</option>
          {TOURIST_CATEGORIES.map((value) => (
            <option key={value} value={value}>
              {TOURIST_CATEGORY_META[value].label}
            </option>
          ))}
        </select>

        <select
          value={status}
          onChange={(event) => setStatus(event.target.value as StatusFilter)}
          aria-label="Filter by status"
          className={SELECT_CLASSES}
        >
          <option value="all">All statuses</option>
          <option value="active">Live</option>
          <option value="inactive">Hidden</option>
        </select>
      </div>

      <div className="mt-5 overflow-hidden rounded-card bg-white shadow-soft">
        {loading ? (
          <SkeletonGroup label="Loading tourist spots">
            <ul className="divide-y divide-line">
              {[0, 1, 2, 3, 4].map((index) => (
                <li key={index} className="flex items-center gap-4 px-5 py-4">
                  <div className="flex-1">
                    <Skeleton className="h-4 w-48" />
                    <Skeleton className="mt-2 h-3 w-32" />
                  </div>
                  <Skeleton className="hidden h-6 w-24 rounded-full sm:block" />
                  <Skeleton className="hidden h-6 w-16 rounded-full md:block" />
                  <Skeleton className="size-9 rounded-lg" />
                </li>
              ))}
            </ul>
          </SkeletonGroup>
        ) : spots.length === 0 ? (
          <EmptyState
            icon={Landmark}
            title="No tourist spots yet"
            description="Temples, heritage sites and gardens added here appear in the mobile app's Tourist Mode, each with its own audio guide and 360° view."
            action={{ label: 'Add the first spot', to: '/tourist-spots/new' }}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="No spots match"
            description="Nothing matches the current search and filters. Try a different term, or clear them to see all spots."
            action={{ label: 'Clear filters', onClick: clearFilters }}
          />
        ) : (
          <>
            <table className="hidden w-full md:table">
              <thead>
                <tr className="border-b border-line text-left text-xs tracking-wide text-muted uppercase">
                  <th scope="col" className="px-5 py-3 font-medium">
                    Name
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Category
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Status
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Photos
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Last updated
                  </th>
                  <th scope="col" className="px-5 py-3 text-right font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map((spot) => (
                  <tr key={spot.id} className="transition hover:bg-paper/60">
                    <td className="px-5 py-4">
                      <p className="font-medium">{spot.name}</p>
                      <p className="mt-0.5 font-mono text-xs text-muted">{spot.slug}</p>
                    </td>
                    <td className="px-5 py-4">
                      <CategoryPill category={spot.category} kind="tourist" />
                    </td>
                    <td className="px-5 py-4">
                      <StatusBadge active={spot.is_active} />
                    </td>
                    <td className="px-5 py-4">
                      <PhotoPolicy spot={spot} />
                    </td>
                    <td
                      className="px-5 py-4 text-sm text-muted"
                      title={formatDateTime(spot.updated_at)}
                    >
                      {formatRelativeTime(spot.updated_at)}
                    </td>
                    <td className="px-5 py-4">
                      <RowActions spot={spot} onDelete={() => setPendingDelete(spot)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <ul className="divide-y divide-line md:hidden">
              {filtered.map((spot) => (
                <li key={spot.id} className="px-5 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium">{spot.name}</p>
                      <p className="mt-0.5 font-mono text-xs text-muted">{spot.slug}</p>
                    </div>
                    <RowActions spot={spot} onDelete={() => setPendingDelete(spot)} />
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <CategoryPill category={spot.category} kind="tourist" />
                    <StatusBadge active={spot.is_active} />
                    <PhotoPolicy spot={spot} />
                    <span className="text-xs text-muted">
                      {formatRelativeTime(spot.updated_at)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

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
        title="Delete this tourist spot?"
        description={
          pendingDelete
            ? `"${pendingDelete.name}" and its photos will be permanently removed. Its QR code will stop working. This cannot be undone.`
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

/**
 * Photography rules matter enough at a temple to be visible without opening
 * the record — it is the field most likely to be wrong on a printed sign.
 */
function PhotoPolicy({ spot }: { spot: TouristSpot }) {
  return spot.photography_allowed ? (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted">
      <Camera className="size-3.5" aria-hidden />
      Allowed
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-clay">
      <CameraOff className="size-3.5" aria-hidden />
      No photos
    </span>
  )
}

function RowActions({ spot, onDelete }: { spot: TouristSpot; onDelete: () => void }) {
  return (
    <div className="flex items-center justify-end gap-1">
      <Link
        to={`/tourist-spots/${spot.id}/edit`}
        className="grid size-9 place-items-center rounded-lg text-muted transition hover:bg-indigo/10 hover:text-indigo"
        aria-label={`Edit ${spot.name}`}
      >
        <Pencil className="size-4" aria-hidden />
      </Link>
      <button
        type="button"
        onClick={onDelete}
        className="grid size-9 place-items-center rounded-lg text-muted transition hover:bg-clay/10 hover:text-clay"
        aria-label={`Delete ${spot.name}`}
      >
        <Trash2 className="size-4" aria-hidden />
      </button>
    </div>
  )
}
