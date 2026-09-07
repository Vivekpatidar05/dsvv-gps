import type { LucideIcon } from 'lucide-react'

export interface CheckOption {
  key: string
  label: string
  icon?: LucideIcon
}

/**
 * A wrap of toggle chips backed by real checkboxes.
 *
 * The input is visually hidden rather than replaced by a div with a click
 * handler, so the group is reachable by keyboard and announced correctly
 * without re-implementing any of it. `peer-checked` then does the styling.
 */
export function CheckGroup({
  options,
  selected,
  onChange,
  describedBy,
}: {
  options: readonly CheckOption[]
  selected: string[]
  onChange: (next: string[]) => void
  describedBy?: string
}) {
  function toggle(key: string) {
    onChange(
      selected.includes(key) ? selected.filter((one) => one !== key) : [...selected, key],
    )
  }

  return (
    <div className="flex flex-wrap gap-2" aria-describedby={describedBy}>
      {options.map(({ key, label, icon: Icon }) => {
        const on = selected.includes(key)
        return (
          <label
            key={key}
            className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm transition ${
              on
                ? 'border-indigo bg-indigo/5 font-medium text-indigo'
                : 'border-line text-muted hover:border-indigo/30 hover:text-ink'
            }`}
          >
            <input
              type="checkbox"
              checked={on}
              onChange={() => toggle(key)}
              className="sr-only"
            />
            {Icon && <Icon className="size-4 shrink-0" aria-hidden />}
            {label}
          </label>
        )
      })}
    </div>
  )
}
