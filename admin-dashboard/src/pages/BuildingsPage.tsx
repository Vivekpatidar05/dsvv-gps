import { useMemo, useState } from 'react'
import {
  Building2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  SearchX,
  Trash2,
  TriangleAlert,
} from 'lucide-react'
import { useBuildings } from '@/hooks/useBuildings'
import { deleteBuilding } from '@/lib/buildings'
import { BUILDING_CATEGORIES } from '@/types/database'
import type { Building, BuildingCategory } from '@/types/database'
import { BUILDING_CATEGORY_META } from '@/lib/categories'
import { formatRelativeTime, formatDateTime } from '@/lib/format'
import { useToast } from '@/lib/toast-context'
import { CategoryPill, StatusBadge } from '@/components/CategoryPill'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { EmptyState } from '@/components/EmptyState'
import { Skeleton, SkeletonGroup } from '@/components/Skeleton'

type CategoryFilter = BuildingCategory | 'all'
type StatusFilter = 'all' | 'active' | 'inactive'

const SELECT_CLASSES =
  'rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none transition ' +
  'focus:border-indigo focus:ring-4 focus:ring-indigo/10'

export default function BuildingsPage() {
  const { buildings, loading, error, reload, removeLocally } = useBuildings()
  const { show } = useToast()

  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<CategoryFilter>('all')
  const [status, setStatus] = useState<StatusFilter>('all')

  const [pendingDelete, setPendingDelete] = useState<Building | null>(null)
  const [deleting, setDeleting] = useState(false)

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()

    return buildings.filter((building) => {
      if (category !== 'all' && building.category !== category) return false
      if (status === 'active' && !building.is_active) return false
      if (status === 'inactive' && building.is_active) return false
      if (!term) return true

      // Slug is searchable too — it is what the QR codes encode, so an admin
      // holding a printed sheet can find the building it belongs to.
      return (
        building.name.toLowerCase().includes(term) ||
        building.slug.toLowerCase().includes(term) ||
        (building.short_desc ?? '').toLowerCase().includes(term)
      )
    })
  }, [buildings, search, category, status])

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
      await deleteBuilding(pendingDelete)
      removeLocally(pendingDelete.id)
      show(`"${pendingDelete.name}" was deleted.`)
      setPendingDelete(null)
    } catch (caught) {
      show(
        caught instanceof Error ? caught.message : 'Could not delete this building.',
        'error',
      )
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl">Buildings</h1>
          <p className="mt-1 text-sm text-muted">
            {loading
              ? 'Loading…'
              : `${buildings.length} ${buildings.length === 1 ? 'building' : 'buildings'} on campus`}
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

          {/* Enabled in the next step, once the form exists. Disabled rather
              than hidden so the page reads as finished-but-pending. */}
          <span
            className="flex cursor-not-allowed items-center gap-2 rounded-xl bg-indigo/45 px-4 py-2.5 text-sm font-medium text-white"
            aria-disabled="true"
            title="The building form is the next step"
          >
            <Plus className="size-4" aria-hidden />
            Add building
            <span className="rounded-full bg-white/25 px-2 py-0.5 text-[10px] tracking-wide uppercase">
              Soon
            </span>
          </span>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-6 flex items-start gap-2.5 rounded-card border border-clay/20 bg-clay/8 px-4 py-3.5 text-sm text-clay"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div>
            <p className="font-medium">Could not load buildings</p>
            <p className="mt-0.5 text-clay/85">{error}</p>
          </div>
        </div>
      )}

      {/* Filters */}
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
            aria-label="Search buildings"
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
          {BUILDING_CATEGORIES.map((value) => (
            <option key={value} value={value}>
              {BUILDING_CATEGORY_META[value].label}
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

      {/* Results */}
      <div className="mt-5 overflow-hidden rounded-card bg-white shadow-soft">
        {loading ? (
          <SkeletonGroup label="Loading buildings">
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
        ) : buildings.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No buildings yet"
            description="Campus buildings you add here become the map markers, QR codes and audio guides in the mobile app. The form to add the first one is the next step."
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="No buildings match"
            description="Nothing matches the current search and filters. Try a different term, or clear them to see all buildings."
            action={{ label: 'Clear filters', onClick: clearFilters }}
          />
        ) : (
          <>
            {/* Table — medium screens and up */}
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
                    Last updated
                  </th>
                  <th scope="col" className="px-5 py-3 text-right font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map((building) => (
                  <tr key={building.id} className="transition hover:bg-paper/60">
                    <td className="px-5 py-4">
                      <p className="font-medium">{building.name}</p>
                      <p className="mt-0.5 font-mono text-xs text-muted">{building.slug}</p>
                    </td>
                    <td className="px-5 py-4">
                      <CategoryPill category={building.category} />
                    </td>
                    <td className="px-5 py-4">
                      <StatusBadge active={building.is_active} />
                    </td>
                    <td
                      className="px-5 py-4 text-sm text-muted"
                      title={formatDateTime(building.updated_at)}
                    >
                      {formatRelativeTime(building.updated_at)}
                    </td>
                    <td className="px-5 py-4">
                      <RowActions
                        building={building}
                        onDelete={() => setPendingDelete(building)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Cards — below md, where a five-column table cannot fit */}
            <ul className="divide-y divide-line md:hidden">
              {filtered.map((building) => (
                <li key={building.id} className="px-5 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium">{building.name}</p>
                      <p className="mt-0.5 font-mono text-xs text-muted">{building.slug}</p>
                    </div>
                    <RowActions
                      building={building}
                      onDelete={() => setPendingDelete(building)}
                    />
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <CategoryPill category={building.category} />
                    <StatusBadge active={building.is_active} />
                    <span className="text-xs text-muted">
                      {formatRelativeTime(building.updated_at)}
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
          Showing {filtered.length} of {buildings.length}.{' '}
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
        title="Delete this building?"
        description={
          pendingDelete
            ? `"${pendingDelete.name}" and its photos will be permanently removed, along with its view history. Its QR code will stop working. This cannot be undone.`
            : ''
        }
        confirmLabel="Delete building"
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  )
}

function RowActions({
  building,
  onDelete,
}: {
  building: Building
  onDelete: () => void
}) {
  return (
    <div className="flex items-center justify-end gap-1">
      {/* Enabled with the form, in the next step. */}
      <span
        className="grid size-9 cursor-not-allowed place-items-center rounded-lg text-muted/50"
        aria-disabled="true"
        title="Editing arrives with the building form"
      >
        <Pencil className="size-4" aria-hidden />
      </span>
      <button
        type="button"
        onClick={onDelete}
        className="grid size-9 place-items-center rounded-lg text-muted transition hover:bg-clay/10 hover:text-clay"
        aria-label={`Delete ${building.name}`}
      >
        <Trash2 className="size-4" aria-hidden />
      </button>
    </div>
  )
}
