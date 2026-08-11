import { Check } from 'lucide-react'
import { BUILDING_CATEGORIES } from '@/types/database'
import type { BuildingCategory } from '@/types/database'
import { BUILDING_CATEGORY_META } from '@/lib/categories'

/**
 * Each option carries the colour its marker will actually be on the map, so
 * the admin picks a category by recognising the pin they will see rather than
 * by reading a word in a dropdown.
 */
export function CategoryPicker({
  value,
  onChange,
}: {
  value: BuildingCategory
  onChange: (category: BuildingCategory) => void
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Category"
      className="grid grid-cols-2 gap-2 sm:grid-cols-3"
    >
      {BUILDING_CATEGORIES.map((category) => {
        const meta = BUILDING_CATEGORY_META[category]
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
            <span className={`size-3 shrink-0 rounded-full ${meta.dot}`} aria-hidden />
            <span className="flex-1 truncate">{meta.label}</span>
            {selected && <Check className="size-4 shrink-0 text-indigo" aria-hidden />}
          </button>
        )
      })}
    </div>
  )
}
