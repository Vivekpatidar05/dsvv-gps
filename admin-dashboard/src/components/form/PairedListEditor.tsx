import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { INPUT_CLASSES } from './Field'

export interface PairedRow {
  en: string
  hi: string
}

/**
 * A list where every entry has an English and a Hindi form.
 *
 * Rows rather than two separate tag fields, because the halves are stored as
 * two arrays paired by position: edited apart they drift, and the third
 * department quietly becomes the translation of the fourth. Keeping them on one
 * line makes that impossible to do by accident.
 */
export function PairedListEditor({
  rows,
  onChange,
  placeholder,
  placeholderHindi,
  addLabel,
  itemLabel,
}: {
  rows: PairedRow[]
  onChange: (next: PairedRow[]) => void
  placeholder?: string
  placeholderHindi?: string
  addLabel: string
  /** Used for the per-row accessible names, e.g. "department". */
  itemLabel: string
}) {
  function update(index: number, patch: Partial<PairedRow>) {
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
        <ul className="mb-3 space-y-2">
          {rows.map((row, index) => (
            <li key={index} className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={row.en}
                placeholder={placeholder}
                aria-label={`${itemLabel} ${index + 1}, English`}
                onChange={(event) => update(index, { en: event.target.value })}
                className={`${INPUT_CLASSES} min-w-40 flex-1`}
              />
              <input
                type="text"
                value={row.hi}
                lang="hi"
                placeholder={placeholderHindi}
                aria-label={`${itemLabel} ${index + 1}, Hindi`}
                onChange={(event) => update(index, { hi: event.target.value })}
                className={`${INPUT_CLASSES} min-w-40 flex-1`}
              />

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
                  label={`Remove this ${itemLabel}`}
                  onClick={() => onChange(rows.filter((_, at) => at !== index))}
                  danger
                >
                  <Trash2 className="size-3.5" aria-hidden />
                </RowButton>
              </div>
            </li>
          ))}
        </ul>
      )}

      <button
        type="button"
        onClick={() => onChange([...rows, { en: '', hi: '' }])}
        className="inline-flex items-center gap-2 rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-medium transition hover:border-indigo/30 hover:text-indigo"
      >
        <Plus className="size-4" aria-hidden />
        {addLabel}
      </button>
    </div>
  )
}

export function RowButton({
  label,
  onClick,
  disabled = false,
  danger = false,
  children,
}: {
  label: string
  onClick: () => void
  disabled?: boolean
  danger?: boolean
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`grid size-8 place-items-center rounded-lg transition disabled:opacity-40 disabled:hover:bg-transparent ${
        danger
          ? 'text-muted hover:bg-clay/10 hover:text-clay'
          : 'text-muted hover:bg-paper hover:text-ink'
      }`}
    >
      {children}
    </button>
  )
}
