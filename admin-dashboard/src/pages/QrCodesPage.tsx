import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react'
import {
  Building2,
  DoorOpen,
  Download,
  Landmark,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  SearchX,
  TriangleAlert,
} from 'lucide-react'
import { useQrTargets } from '@/hooks/useQrTargets'
import { GATE_TARGET, qrFileName, type QrTarget } from '@/lib/qr'
import { useToast } from '@/lib/toast-context'
import { CategoryPill, StatusBadge } from '@/components/CategoryPill'
import { EmptyState } from '@/components/EmptyState'
import { Skeleton, SkeletonGroup } from '@/components/Skeleton'

type KindFilter = 'all' | 'building' | 'spot'

/**
 * Pixel size of the downloaded PNG. Large enough that a sign can be printed at
 * A4 without the code going soft — a QR that fails to scan on a gate board is
 * a wasted print run.
 */
const DOWNLOAD_SIZE = 1024

export default function QrCodesPage() {
  const { targets, loading, error, reload } = useQrTargets()
  const { show } = useToast()
  const navigate = useNavigate()

  const [search, setSearch] = useState('')
  const [kind, setKind] = useState<KindFilter>('all')
  const [selected, setSelected] = useState<Set<string>>(new Set())

  /**
   * The PNG is produced by mounting one off-screen canvas at full resolution
   * and reading it back. Scaling up the small preview instead would print
   * blurred, and qrcode.react has no imperative API to render without a
   * component.
   */
  const [downloadTarget, setDownloadTarget] = useState<QrTarget | null>(null)
  const downloadCanvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (!downloadTarget) return

    const canvas = downloadCanvasRef.current
    if (!canvas) return

    canvas.toBlob((blob) => {
      if (!blob) {
        show('Could not generate the PNG.', 'error')
        setDownloadTarget(null)
        return
      }

      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = qrFileName(downloadTarget)
      link.click()
      URL.revokeObjectURL(url)

      show(`Downloaded ${qrFileName(downloadTarget)}`)
      setDownloadTarget(null)
    }, 'image/png')
  }, [downloadTarget, show])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()

    return targets.filter((target) => {
      if (kind !== 'all' && target.kind !== kind) return false
      if (!term) return true
      return (
        target.name.toLowerCase().includes(term) || target.slug.toLowerCase().includes(term)
      )
    })
  }, [targets, search, kind])

  const allVisibleSelected =
    filtered.length > 0 && filtered.every((target) => selected.has(target.id))

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleAllVisible() {
    setSelected((current) => {
      const next = new Set(current)
      if (allVisibleSelected) {
        filtered.forEach((target) => next.delete(target.id))
      } else {
        filtered.forEach((target) => next.add(target.id))
      }
      return next
    })
  }

  function openPrintSheet() {
    // No selection means "print everything", which is what an admin doing a
    // first full run of signs wants.
    const ids = selected.size > 0 ? [...selected] : filtered.map((target) => target.id)
    navigate('/qr-codes/print', { state: { ids } })
  }

  const selectionCount = selected.size > 0 ? selected.size : filtered.length

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl">QR Centre</h1>
          <p className="mt-1 text-sm text-muted">
            {loading
              ? 'Loading…'
              : `${targets.length} codes — one for every building and tourist spot`}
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

          <button
            type="button"
            onClick={openPrintSheet}
            disabled={loading || filtered.length === 0}
            className="flex items-center gap-2 rounded-xl bg-indigo px-4 py-2.5 text-sm font-medium text-white shadow-soft transition hover:bg-indigo-2 disabled:opacity-55"
          >
            <Printer className="size-4" aria-hidden />
            Print sheet
            {!loading && filtered.length > 0 && (
              <span className="tabular rounded-full bg-white/25 px-2 py-0.5 text-xs">
                {selectionCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-6 flex items-start gap-2.5 rounded-card border border-clay/20 bg-clay/8 px-4 py-3.5 text-sm text-clay"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div>
            <p className="font-medium">Could not load QR codes</p>
            <p className="mt-0.5 text-clay/85">{error}</p>
          </div>
        </div>
      )}

      {/* Set apart from the grid on purpose: this code points at no record.
          It is a standing instruction, and it is the only thing that makes the
          visitor figures on the dashboard non-zero. */}
      <section className="mt-6 overflow-hidden rounded-card border border-saffron/25 bg-saffron-lt">
        <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center">
          <div className="shrink-0 rounded-card bg-white p-3 shadow-soft">
            <QRCodeSVG
              value={GATE_TARGET.deepLink}
              size={120}
              level="H"
              marginSize={0}
              bgColor="#FFFFFF"
              fgColor="#241E5C"
              title="Main gate check-in QR code"
            />
          </div>

          <div className="min-w-0 flex-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-saffron/15 px-2.5 py-1 text-xs font-medium text-saffron">
              <DoorOpen className="size-3.5" aria-hidden />
              Gate board
            </span>
            <h2 className="mt-2 text-lg">Main gate check-in</h2>
            <p className="mt-1 text-sm text-muted">
              Scanning this counts an anonymous arrival. It is what fills “Visitors today”, the
              peak-hours chart and the visitor trend — without it those stay at zero. Visitors
              scanning twice are counted once.
            </p>
            <p className="mt-2 font-mono text-xs text-muted">{GATE_TARGET.deepLink}</p>
          </div>

          <button
            type="button"
            onClick={() => setDownloadTarget(GATE_TARGET)}
            disabled={downloadTarget !== null}
            className="flex shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo px-4 py-2.5 text-sm font-medium text-white shadow-soft transition hover:bg-indigo-2 disabled:opacity-55"
          >
            <Download className="size-4" aria-hidden />
            Download PNG
          </button>
        </div>

        <p className="border-t border-saffron/20 px-5 py-3 text-xs text-muted">
          Print this one large and mount it at the gate — it is a single board, not part of the
          six-per-sheet layout. The PNG is {DOWNLOAD_SIZE}px square, big enough for A3.
        </p>
      </section>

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
            placeholder="Search by name or slug"
            aria-label="Search QR codes"
            className="w-full rounded-xl border border-line bg-white py-2.5 pr-4 pl-11 text-sm outline-none transition placeholder:text-muted/70 focus:border-indigo focus:ring-4 focus:ring-indigo/10"
          />
        </div>

        <select
          value={kind}
          onChange={(event) => setKind(event.target.value as KindFilter)}
          aria-label="Filter by type"
          className="rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none transition focus:border-indigo focus:ring-4 focus:ring-indigo/10"
        >
          <option value="all">Buildings and spots</option>
          <option value="building">Buildings only</option>
          <option value="spot">Tourist spots only</option>
        </select>
      </div>

      {!loading && filtered.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={allVisibleSelected}
              onChange={toggleAllVisible}
              className="size-4 accent-indigo"
            />
            Select all {filtered.length} shown
          </label>

          {selected.size > 0 && (
            <button
              type="button"
              onClick={() => setSelected(new Set())}
              className="text-sm font-medium text-indigo underline-offset-2 hover:underline"
            >
              Clear selection ({selected.size})
            </button>
          )}
        </div>
      )}

      {loading ? (
        <SkeletonGroup label="Loading QR codes">
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((index) => (
              <div key={index} className="rounded-card bg-white p-5 shadow-soft">
                <Skeleton className="mx-auto size-32" />
                <Skeleton className="mx-auto mt-4 h-4 w-32" />
                <Skeleton className="mx-auto mt-2 h-3 w-40" />
              </div>
            ))}
          </div>
        </SkeletonGroup>
      ) : targets.length === 0 ? (
        <div className="mt-5 rounded-card bg-white shadow-soft">
          <EmptyState
            icon={QrCode}
            title="Nothing to make QR codes for yet"
            description="Every building and tourist spot gets a QR code automatically. Add one and it will appear here, ready to print."
            action={{ label: 'Add a building', to: '/buildings/new' }}
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-5 rounded-card bg-white shadow-soft">
          <EmptyState
            icon={SearchX}
            title="No codes match"
            description="Nothing matches the current search and filter."
            action={{
              label: 'Clear search',
              onClick: () => {
                setSearch('')
                setKind('all')
              },
            }}
          />
        </div>
      ) : (
        <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((target) => {
            const isSelected = selected.has(target.id)
            return (
              <li
                key={target.id}
                className={`rounded-card border-2 bg-white p-5 shadow-soft transition ${
                  isSelected ? 'border-indigo' : 'border-transparent'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggle(target.id)}
                      className="size-4 accent-indigo"
                      aria-label={`Select ${target.name}`}
                    />
                    <span className="flex items-center gap-1.5 text-xs font-medium text-muted">
                      {target.kind === 'building' ? (
                        <Building2 className="size-3.5" aria-hidden />
                      ) : (
                        <Landmark className="size-3.5" aria-hidden />
                      )}
                      {target.kind === 'building' ? 'Building' : 'Tourist spot'}
                    </span>
                  </label>
                  {!target.isActive && <StatusBadge active={false} />}
                </div>

                <div className="mt-4 flex justify-center">
                  <QRCodeSVG
                    value={target.deepLink}
                    size={132}
                    level="H"
                    marginSize={0}
                    bgColor="#FFFFFF"
                    fgColor="#241E5C"
                    title={`QR code for ${target.name}`}
                  />
                </div>

                <p className="mt-4 truncate text-center font-medium" title={target.name}>
                  {target.name}
                </p>
                <p className="mt-1 truncate text-center font-mono text-xs text-muted">
                  {target.deepLink}
                </p>

                <div className="mt-3 flex justify-center">
                  <CategoryPill
                    category={target.category}
                    kind={target.kind === 'spot' ? 'tourist' : 'building'}
                  />
                </div>

                <div className="mt-4 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDownloadTarget(target)}
                    disabled={downloadTarget !== null}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-line px-3 py-2 text-sm font-medium transition hover:border-indigo/30 hover:text-indigo disabled:opacity-55"
                  >
                    <Download className="size-4" aria-hidden />
                    PNG
                  </button>
                  <Link
                    to={
                      target.kind === 'building'
                        ? `/buildings/${target.id}/edit`
                        : `/tourist-spots/${target.id}/edit`
                    }
                    className="rounded-xl border border-line px-3 py-2 text-sm font-medium transition hover:border-indigo/30 hover:text-indigo"
                  >
                    Edit
                  </Link>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {/* Off-screen rather than display:none — a canvas in a hidden subtree is
          not guaranteed to have been painted when we read it back. */}
      {downloadTarget && (
        <div className="pointer-events-none fixed top-0 -left-[9999px]" aria-hidden>
          <QRCodeCanvas
            ref={downloadCanvasRef}
            value={downloadTarget.deepLink}
            size={DOWNLOAD_SIZE}
            level="H"
            marginSize={4}
            bgColor="#FFFFFF"
            fgColor="#241E5C"
          />
        </div>
      )}
    </div>
  )
}
