import { Footprints, Lightbulb, Trash2, TreePine, Umbrella, Clock } from 'lucide-react'
import { formatMetres, pathLengthMetres } from '@/lib/campus-paths'
import type { CampusPath } from '@/types/database'

export type PathFlag = 'is_accessible' | 'is_lit' | 'is_covered' | 'is_tree_lined'

const SURFACES = [
  { value: 'paved', label: 'Paved' },
  { value: 'unpaved', label: 'Unpaved' },
  { value: 'steps', label: 'Steps' },
] as const

const CHIP = 'flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium transition'

/**
 * One drawn path in the list: its name and length, and what staff have
 * marked about it. Each chip is a switch — tap to change — and says its
 * current state in words, so nothing depends on reading a colour.
 */
export function PathListItem({
  path,
  label,
  active,
  shadeFlags,
  staleSince,
  onSelect,
  onToggle,
  onSurface,
  onDelete,
}: {
  path: CampusPath
  /** Its name, or "Path 3" when it has none. */
  label: string
  active: boolean
  /** False until migration 0007 adds the covered and tree-lined columns. */
  shadeFlags: boolean
  /** Set when nobody has walked it lately: the text to show. */
  staleSince: string | null
  onSelect: () => void
  onToggle: (flag: PathFlag) => void
  onSurface: (surface: string | null) => void
  onDelete: () => void
}) {
  return (
    <li className={`px-5 py-3 transition ${active ? 'bg-brand/5' : ''}`}>
      <button
        type="button"
        onClick={onSelect}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <span className="text-sm font-medium">{label}</span>
        <span className="tabular text-xs text-muted">{formatMetres(pathLengthMetres(path.points))}</span>
      </button>

      {staleSince && (
        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-clay">
          <Clock className="size-3.5 shrink-0" aria-hidden />
          {staleSince}
        </p>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onToggle('is_accessible')}
          title="Step-free — usable by a wheelchair"
          aria-pressed={path.is_accessible}
          className={`${CHIP} ${path.is_accessible ? 'bg-teal/10 text-teal' : 'bg-muted/10 text-muted'}`}
        >
          <Footprints className="size-3" aria-hidden />
          {path.is_accessible ? 'Step-free' : 'Has steps'}
        </button>

        <button
          type="button"
          onClick={() => onToggle('is_lit')}
          title="Lit after dark"
          aria-pressed={path.is_lit}
          className={`${CHIP} ${path.is_lit ? 'bg-accent/15 text-accent' : 'bg-muted/10 text-muted'}`}
        >
          <Lightbulb className="size-3" aria-hidden />
          {path.is_lit ? 'Lit' : 'Unlit'}
        </button>

        {shadeFlags && (
          <>
            <button
              type="button"
              onClick={() => onToggle('is_covered')}
              title="Roofed — keeps off sun and rain"
              aria-pressed={path.is_covered === true}
              className={`${CHIP} ${path.is_covered ? 'bg-sky/10 text-sky' : 'bg-muted/10 text-muted'}`}
            >
              <Umbrella className="size-3" aria-hidden />
              {path.is_covered ? 'Covered' : 'Open'}
            </button>

            <button
              type="button"
              onClick={() => onToggle('is_tree_lined')}
              title="Shaded by trees for most of the day"
              aria-pressed={path.is_tree_lined === true}
              className={`${CHIP} ${path.is_tree_lined ? 'bg-leaf/10 text-leaf' : 'bg-muted/10 text-muted'}`}
            >
              <TreePine className="size-3" aria-hidden />
              {path.is_tree_lined ? 'Tree-lined' : 'No trees'}
            </button>
          </>
        )}

        <label className="flex items-center gap-1 text-[11px] text-muted">
          <span className="sr-only">Surface of {label}</span>
          <select
            value={path.surface ?? ''}
            onChange={(event) => onSurface(event.target.value === '' ? null : event.target.value)}
            className="rounded-full border border-line bg-white px-2 py-1 text-[11px] font-medium text-ink outline-none focus:border-brand"
          >
            <option value="">Surface not set</option>
            {SURFACES.map((surface) => (
              <option key={surface.value} value={surface.value}>
                {surface.label}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          onClick={onDelete}
          className="ml-auto rounded-lg p-1.5 text-muted transition hover:bg-clay/10 hover:text-clay"
          aria-label={`Delete ${label}`}
        >
          <Trash2 className="size-3.5" aria-hidden />
        </button>
      </div>
    </li>
  )
}
