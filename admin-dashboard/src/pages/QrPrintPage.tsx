import { useMemo } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowLeft, Printer, TriangleAlert } from 'lucide-react'
import { useQrTargets } from '@/hooks/useQrTargets'
import { chunkIntoSheets } from '@/lib/qr'
import { SignCard } from '@/components/qr/SignCard'
import { Skeleton, SkeletonGroup } from '@/components/Skeleton'

interface PrintState {
  ids?: string[]
}

/**
 * The printable sheet, deliberately outside AppLayout: no sidebar, no header,
 * nothing but paper. The toolbar is print:hidden, so Ctrl+P produces only the
 * sheets.
 *
 * Opened with the selected ids in router state. On a refresh that state is
 * gone, so it falls back to printing everything rather than showing an error —
 * a blank page after a reload would look broken.
 */
export default function QrPrintPage() {
  const location = useLocation()
  const { targets, loading, error } = useQrTargets()

  const selectedIds = (location.state as PrintState | null)?.ids

  const toPrint = useMemo(() => {
    if (!selectedIds || selectedIds.length === 0) return targets
    const wanted = new Set(selectedIds)
    return targets.filter((target) => wanted.has(target.id))
  }, [targets, selectedIds])

  const sheets = useMemo(() => chunkIntoSheets(toPrint, 6), [toPrint])
  const hiddenCount = toPrint.filter((target) => !target.isActive).length

  return (
    <div className="min-h-dvh bg-paper py-8 print:bg-white print:py-0">
      <div className="mx-auto w-fit px-5 print:px-0">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 print:hidden">
          <div>
            <Link
              to="/qr-codes"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition hover:text-indigo"
            >
              <ArrowLeft className="size-4" aria-hidden />
              Back to QR Centre
            </Link>
            <h1 className="mt-2 text-2xl">Print sheet</h1>
            <p className="mt-1 text-sm text-muted">
              {loading
                ? 'Preparing…'
                : `${toPrint.length} ${toPrint.length === 1 ? 'sign' : 'signs'} across ${sheets.length} A4 ${sheets.length === 1 ? 'page' : 'pages'}. Each page below is exactly what will print.`}
            </p>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            disabled={loading || toPrint.length === 0}
            className="flex items-center gap-2 rounded-xl bg-indigo px-4 py-2.5 text-sm font-medium text-white shadow-soft transition hover:bg-indigo-2 disabled:opacity-55"
          >
            <Printer className="size-4" aria-hidden />
            Print
          </button>
        </div>

        {!loading && hiddenCount > 0 && (
          <div className="mb-6 flex items-start gap-2.5 rounded-card border border-saffron/25 bg-saffron-lt px-4 py-3.5 text-sm print:hidden">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-saffron" aria-hidden />
            <div>
              <p className="font-medium">
                {hiddenCount} of these {hiddenCount === 1 ? 'is' : 'are'} hidden from visitors
              </p>
              <p className="mt-0.5 text-muted">
                Scanning their QR code will not open anything in the mobile app until you switch
                them back on. Worth checking before a print run.
              </p>
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-2.5 rounded-card border border-clay/20 bg-clay/8 px-4 py-3.5 text-sm text-clay print:hidden"
          >
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <p>{error}</p>
          </div>
        )}

        {loading ? (
          <SkeletonGroup label="Preparing print sheet">
            <Skeleton className="h-[281mm] w-[194mm]" />
          </SkeletonGroup>
        ) : (
          <div className="space-y-8 print:space-y-0">
            {sheets.map((sheet, index) => (
              <div
                key={index}
                className="qr-sheet bg-white p-0 shadow-soft print:shadow-none"
              >
                {sheet.map((target) => (
                  <SignCard key={target.id} target={target} />
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
