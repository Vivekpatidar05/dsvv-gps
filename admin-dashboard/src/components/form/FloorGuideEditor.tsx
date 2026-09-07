import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import type { FloorGuideEntry } from '@/lib/building-details'
import { INPUT_CLASSES } from './Field'
import { RowButton } from './PairedListEditor'

/**
 * What is on each floor, as an ordered list, in both languages.
 *
 * Ordered, and reorderable, because a floor guide read out of order is worse
 * than none: a visitor scans it expecting to walk up. The arrows repeat the
 * pattern the photo list already uses, for the same reason — dragging is
 * unusable on a touchscreen and invisible to a keyboard.
 *
 * The Hindi sits on a second line of the same card rather than in a separate
 * list, so a floor and its translation move and disappear together.
 */
export function FloorGuideEditor({
  rows,
  onChange,
}: {
  rows: FloorGuideEntry[]
  onChange: (next: FloorGuideEntry[]) => void
}) {
  function update(index: number, patch: Partial<FloorGuideEntry>) {
    onChange(rows.map((row, at) => (at === index ? { ...row, ...patch } : row)))
  }

  function move(index: number, direction: -1 | 1) {
    const target = index + direction
    if (target < 0 || target >= rows.length) return

    const next = [...rows]
    ;[next[index], next[target]] = [next[target], next[index]]
    onChange(next)
  }

  return (
    <div>
      {rows.length > 0 && (
        <ul className="mb-3 space-y-3">
          {rows.map((row, index) => (
            <li key={index} className="rounded-card border border-line bg-paper/40 p-3">
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-medium tracking-wide text-muted uppercase">
                  Floor {index + 1}
                </span>
                <div className="flex items-center gap-0.5">
                  <RowButton
                    label="Move up"
                    onClick={() => move(index, -1)}
                    disabled={index === 0}
                  >
                    <ArrowUp className="size-3.5" aria-hidden />
                  </RowButton>
                  <RowButton
                    label="Move down"
                    onClick={() => move(index, 1)}
                    disabled={index === rows.length - 1}
                  >
                    <ArrowDown className="size-3.5" aria-hidden />
                  </RowButton>
                  <RowButton
                    label="Remove this floor"
                    onClick={() => onChange(rows.filter((_, at) => at !== index))}
                    danger
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                  </RowButton>
                </div>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={row.floor}
                  placeholder="Ground"
                  aria-label={`Floor ${index + 1} name, English`}
                  onChange={(event) => update(index, { floor: event.target.value })}
                  className={`${INPUT_CLASSES} w-28 shrink-0`}
                />
                <input
                  type="text"
                  value={row.use}
                  placeholder="Reception and office"
                  aria-label={`What is on floor ${index + 1}, English`}
                  onChange={(event) => update(index, { use: event.target.value })}
                  className={`${INPUT_CLASSES} min-w-40 flex-1`}
                />
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  lang="hi"
                  value={row.floor_hi ?? ''}
                  placeholder="भूतल"
                  aria-label={`Floor ${index + 1} name, Hindi`}
                  onChange={(event) => update(index, { floor_hi: event.target.value })}
                  className={`${INPUT_CLASSES} w-28 shrink-0`}
                />
                <input
                  type="text"
                  lang="hi"
                  value={row.use_hi ?? ''}
                  placeholder="स्वागत कक्ष और कार्यालय"
                  aria-label={`What is on floor ${index + 1}, Hindi`}
                  onChange={(event) => update(index, { use_hi: event.target.value })}
                  className={`${INPUT_CLASSES} min-w-40 flex-1`}
                />
              </div>
            </li>
          ))}
        </ul>
      )}

      <button
        type="button"
        onClick={() => onChange([...rows, { floor: '', use: '' }])}
        className="inline-flex items-center gap-2 rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-medium transition hover:border-indigo/30 hover:text-indigo"
      >
        <Plus className="size-4" aria-hidden />
        Add a floor
      </button>
    </div>
  )
}
