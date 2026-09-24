import { Check, Footprints, Loader2, PenLine, Trash2, Undo2, X } from 'lucide-react'
import { formatMetres, pathLengthMetres } from '@/lib/campus-paths'
import type { IndoorPath } from '@/types/database'

const BUTTON =
  'flex items-center gap-1.5 rounded-xl border border-line bg-white px-3 py-2 text-sm font-medium transition hover:border-brand/30 hover:text-brand disabled:opacity-50'

/**
 * Corridors on the floor on screen. They are drawn like campus paths and
 * joined the same way — where they touch — and every room and door is
 * joined to the nearest one, so a corridor past every door is all the app
 * needs to route to any of them.
 */
export function CorridorPanel({
  corridors,
  selectedId,
  drawing,
  draftPoints,
  saving,
  onSelect,
  onStartDrawing,
  onUndo,
  onCancel,
  onSave,
  onToggleStepFree,
  onDelete,
}: {
  corridors: IndoorPath[]
  selectedId: string | null
  drawing: boolean
  draftPoints: number
  saving: boolean
  onSelect: (corridor: IndoorPath) => void
  onStartDrawing: () => void
  onUndo: () => void
  onCancel: () => void
  onSave: () => void
  onToggleStepFree: (corridor: IndoorPath) => void
  onDelete: (corridor: IndoorPath) => void
}) {
  return (
    <section className="rounded-card bg-white shadow-soft">
      <header className="border-b border-line px-5 py-4">
        <h2 className="text-base">Corridors</h2>
        <p className="mt-0.5 text-sm text-muted">
          Trace the walkways of this floor. Lines that meet within a metre and a half join up.
        </p>
      </header>

      <div className="px-5 py-4">
        {drawing ? (
          <div className="space-y-3">
            <p className="text-sm text-muted">Click along the corridor, then save.</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={BUTTON} onClick={onUndo} disabled={draftPoints === 0}>
                <Undo2 className="size-4" aria-hidden />
                Undo point
              </button>
              <button type="button" className={BUTTON} onClick={onCancel} disabled={saving}>
                <X className="size-4" aria-hidden />
                Cancel
              </button>
              <button
                type="button"
                onClick={onSave}
                disabled={draftPoints < 2 || saving}
                className="flex items-center gap-1.5 rounded-xl bg-brand px-3 py-2 text-sm font-medium text-white shadow-soft transition hover:bg-brand-2 disabled:opacity-55"
              >
                {saving ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
                Save corridor ({draftPoints} points)
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className={BUTTON} onClick={onStartDrawing}>
            <PenLine className="size-4" aria-hidden />
            Draw a corridor
          </button>
        )}
      </div>

      {corridors.length > 0 && (
        <ul className="max-h-64 divide-y divide-line overflow-y-auto border-t border-line">
          {corridors.map((corridor, index) => (
            <li
              key={corridor.id}
              className={`flex items-center gap-2 px-5 py-2.5 ${corridor.id === selectedId ? 'bg-brand/5' : ''}`}
            >
              <button
                type="button"
                onClick={() => onSelect(corridor)}
                className="min-w-0 flex-1 text-left text-sm"
              >
                Corridor {index + 1}{' '}
                <span className="tabular text-xs text-muted">· {formatMetres(pathLengthMetres(corridor.points))}</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleStepFree(corridor)}
                aria-pressed={corridor.is_accessible}
                title="Step-free — no steps along it"
                className={`flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium transition ${
                  corridor.is_accessible ? 'bg-teal/10 text-teal' : 'bg-clay/10 text-clay'
                }`}
              >
                <Footprints className="size-3" aria-hidden />
                {corridor.is_accessible ? 'Step-free' : 'Has steps'}
              </button>
              <button
                type="button"
                onClick={() => onDelete(corridor)}
                className="rounded-lg p-1.5 text-muted transition hover:bg-clay/10 hover:text-clay"
                aria-label={`Delete corridor ${index + 1}`}
              >
                <Trash2 className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
