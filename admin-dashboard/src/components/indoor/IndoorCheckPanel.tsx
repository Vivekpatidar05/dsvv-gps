import { CircleCheck, Info, MapPinned, TriangleAlert } from 'lucide-react'
import type { IndoorIssue, IndoorReport } from '@/lib/indoor-check'

/**
 * Whether the map works for visitors, checked with the app's own indoor
 * routing: every room reachable from an entrance, step-free where it can be.
 */
export function IndoorCheckPanel({
  report,
  onShow,
}: {
  report: IndoorReport
  onShow: (issue: IndoorIssue) => void
}) {
  const problems = report.issues.filter((issue) => issue.level === 'problem')
  const notes = report.issues.filter((issue) => issue.level === 'note')

  return (
    <section className={`rounded-card bg-white shadow-soft ${problems.length > 0 ? 'border border-clay/25' : ''}`}>
      <header className="border-b border-line px-5 py-4">
        <h2 className="text-base">Map check</h2>
        <p className="mt-0.5 text-sm text-muted">
          {report.destinations === 0
            ? 'Add rooms, and an entrance, and this checks the app can route to each.'
            : `${report.reachable} of ${report.destinations} ${report.destinations === 1 ? 'place' : 'places'} can be reached from an entrance.`}
        </p>
      </header>

      {report.issues.length === 0 ? (
        report.destinations > 0 && (
          <p className="flex items-center gap-2 px-5 py-4 text-sm text-teal">
            <CircleCheck className="size-4 shrink-0" aria-hidden />
            Every room can be reached. Visitors can be guided to all of them.
          </p>
        )
      ) : (
        <ul className="max-h-80 divide-y divide-line overflow-y-auto">
          {[...problems, ...notes].map((issue, index) => (
            <li key={`${issue.message}-${index}`} className="flex items-start gap-2.5 px-5 py-3">
              {issue.level === 'problem' ? (
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-clay" aria-hidden />
              ) : (
                <Info className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
              )}
              <p className="min-w-0 flex-1 text-sm">{issue.message}</p>
              {(issue.placeId || issue.floor !== undefined) && (
                <button
                  type="button"
                  onClick={() => onShow(issue)}
                  className="flex shrink-0 items-center gap-1 rounded-lg border border-line px-2 py-1 text-xs font-medium transition hover:bg-paper"
                >
                  <MapPinned className="size-3.5" aria-hidden />
                  Show
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
