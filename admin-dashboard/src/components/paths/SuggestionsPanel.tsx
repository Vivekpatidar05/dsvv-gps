import { Footprints, MapPinned, Sparkles, TriangleAlert } from 'lucide-react'
import { formatMetres } from '@/lib/campus-paths'
import { formatRelativeTime } from '@/lib/format'
import { MIN_WALKS, type Suggestion } from '@/lib/path-suggestions'

/**
 * Paths people walk that nobody has mapped, found from shared walks — see
 * lib/path-suggestions.ts. Publishing one makes it a campus path; "Not a
 * path" remembers the decision so it is not offered again.
 */
export function SuggestionsPanel({
  suggestions,
  walksChecked,
  limited,
  selectedId,
  onSelect,
  onPublish,
  onDismiss,
}: {
  suggestions: Suggestion[]
  walksChecked: number
  /** True when only the most recent walks were looked at. */
  limited: boolean
  selectedId: string | null
  onSelect: (suggestion: Suggestion) => void
  onPublish: (suggestion: Suggestion) => void
  onDismiss: (suggestion: Suggestion) => void
}) {
  return (
    <section className="rounded-card border border-hostel/30 bg-white shadow-soft">
      <header className="border-b border-line px-5 py-4">
        <h2 className="flex items-center gap-2 text-base">
          <Sparkles className="size-4 text-hostel" aria-hidden />
          Paths people walk
        </h2>
        <p className="mt-0.5 text-sm text-muted">
          {walksChecked === 0
            ? 'No walks shared yet. Visitors who switch on “Share my walks” in the app’s More tab send the shape of each guided walk, and the ways they take off the mapped paths appear here.'
            : `Ways off the mapped paths taken by at least ${MIN_WALKS} of ${walksChecked} shared walks in the last 30 days${limited ? ' (the most recent ones)' : ''}. Dashed orange on the map.`}
        </p>
      </header>

      {suggestions.length === 0 ? (
        walksChecked > 0 && (
          <p className="px-5 py-4 text-sm text-muted">
            Nothing to suggest — the shared walks all keep to mapped paths.
          </p>
        )
      ) : (
        <ul className="divide-y divide-line">
          {suggestions.map((suggestion) => {
            const joins = suggestion.joinsAtStart && suggestion.joinsAtEnd
            return (
              <li
                key={suggestion.id}
                className={`px-5 py-3 transition ${suggestion.id === selectedId ? 'bg-hostel/5' : ''}`}
              >
                <button
                  type="button"
                  onClick={() => onSelect(suggestion)}
                  className="flex w-full items-center justify-between gap-2 text-left"
                >
                  <span className="flex items-center gap-1.5 text-sm font-medium">
                    <Footprints className="size-3.5 text-hostel" aria-hidden />
                    Walked {suggestion.walks} times
                  </span>
                  <span className="tabular text-xs text-muted">{formatMetres(suggestion.metres)}</span>
                </button>
                <p className="mt-0.5 text-xs text-muted">
                  Last walked {formatRelativeTime(suggestion.lastWalked)}
                </p>
                {!joins && (
                  <p className="mt-1.5 flex items-start gap-1.5 text-xs text-clay">
                    <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                    It does not reach a mapped path at{' '}
                    {suggestion.joinsAtStart || suggestion.joinsAtEnd ? 'one end' : 'either end'}, so
                    on its own it would not be routed along. Publish it and join it up in the
                    network check.
                  </p>
                )}
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onPublish(suggestion)}
                    className="rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-white transition hover:bg-brand-2"
                  >
                    Publish as a path
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelect(suggestion)}
                    className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-medium transition hover:bg-paper"
                  >
                    <MapPinned className="size-3.5" aria-hidden />
                    Show
                  </button>
                  <button
                    type="button"
                    onClick={() => onDismiss(suggestion)}
                    className="rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-muted transition hover:bg-paper hover:text-ink"
                  >
                    Not a path
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
