import { Check } from 'lucide-react'
import type { CategoryMeta } from '@/lib/categories'

/**
 * Each option carries the colour its marker will actually be on the map, so
 * the admin picks a category by recognising the pin they will see rather than
 * by reading a word in a dropdown.
 *
 * Generic over the category union, so buildings and tourist spots share it
 * while each keeps its own type-checked set of values.
 */
export function CategoryPicker<T extends string>({
  value,
  categories,
  meta,
  onChange,
}: {
  value: T
  categories: readonly T[]
  meta: Record<T, CategoryMeta>
  onChange: (category: T) => void
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Category"
      className="grid grid-cols-2 gap-2 sm:grid-cols-3"
    >
      {categories.map((category) => {
        const entry = meta[category]
        const selected = value === category

        return (
          <button
            key={category}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(category)}
            className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-sm font-medium transition ${
              selected
                ? 'border-indigo bg-indigo/5 text-ink'
                : 'border-line bg-white text-muted hover:border-indigo/30 hover:text-ink'
            }`}
          >
            <span className={`size-3 shrink-0 rounded-full ${entry.dot}`} aria-hidden />
            <span className="flex-1 truncate">{entry.label}</span>
            {selected && <Check className="size-4 shrink-0 text-indigo" aria-hidden />}
          </button>
        )
      })}
    </div>
  )
}
