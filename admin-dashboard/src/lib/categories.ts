import type { BuildingCategory, TouristCategory } from '@/types/database'

/**
 * Category → colour, from the design system in PROJECT-SPEC.md. Used by the map
 * markers, the category pills on the list pages, and the dashboard chart, so
 * a category looks the same everywhere.
 *
 * Both forms are needed:
 *   `color` for SVG fills and inline styles (Recharts, Mapbox)
 *   `pill` / `dot` as literal Tailwind classes — the compiler scans source for
 *   complete class names, so `bg-${x}` would silently produce no CSS
 */
export interface CategoryMeta {
  label: string
  /** CSS colour, for SVG and inline styles. */
  color: string
  /** Tinted background + text, for pill-shaped tags. */
  pill: string
  /** Solid swatch, for the dot beside a picker option. */
  dot: string
}

export const BUILDING_CATEGORY_META: Record<BuildingCategory, CategoryMeta> = {
  academic: {
    label: 'Academic',
    color: 'var(--color-teal)',
    pill: 'bg-teal/10 text-teal',
    dot: 'bg-teal',
  },
  hostel: {
    label: 'Hostel',
    color: 'var(--color-hostel)',
    pill: 'bg-hostel/10 text-hostel',
    dot: 'bg-hostel',
  },
  temple: {
    label: 'Temple',
    color: 'var(--color-clay)',
    pill: 'bg-clay/10 text-clay',
    dot: 'bg-clay',
  },
  admin: {
    label: 'Administration',
    color: 'var(--color-sky)',
    pill: 'bg-sky/10 text-sky',
    dot: 'bg-sky',
  },
  sports: {
    label: 'Sports',
    color: 'var(--color-leaf)',
    pill: 'bg-leaf/10 text-leaf',
    dot: 'bg-leaf',
  },
  // PROJECT-SPEC.md assigns no colour to `facility`, so this one is my choice —
  // violet, because it is the only brand colour not already spoken for.
  facility: {
    label: 'Facility',
    color: 'var(--color-indigo-2)',
    pill: 'bg-indigo-2/10 text-indigo-2',
    dot: 'bg-indigo-2',
  },
}

/** Tourist spots are all saffron on the map, but keep distinct labels. */
export const TOURIST_CATEGORY_META: Record<TouristCategory, CategoryMeta> = {
  temple: {
    label: 'Temple',
    color: 'var(--color-saffron)',
    pill: 'bg-saffron/10 text-saffron',
    dot: 'bg-saffron',
  },
  heritage: {
    label: 'Heritage',
    color: 'var(--color-saffron)',
    pill: 'bg-saffron/10 text-saffron',
    dot: 'bg-saffron',
  },
  garden: {
    label: 'Garden',
    color: 'var(--color-saffron)',
    pill: 'bg-saffron/10 text-saffron',
    dot: 'bg-saffron',
  },
  research: {
    label: 'Research',
    color: 'var(--color-saffron)',
    pill: 'bg-saffron/10 text-saffron',
    dot: 'bg-saffron',
  },
}

/** Used when the database holds a category this build of the app predates. */
const UNKNOWN_CATEGORY: Omit<CategoryMeta, 'label'> = {
  color: 'var(--color-muted)',
  pill: 'bg-muted/10 text-muted',
  dot: 'bg-muted',
}

export function buildingCategoryMeta(category: string): CategoryMeta {
  return (
    BUILDING_CATEGORY_META[category as BuildingCategory] ?? {
      label: category,
      ...UNKNOWN_CATEGORY,
    }
  )
}

export function touristCategoryMeta(category: string): CategoryMeta {
  return (
    TOURIST_CATEGORY_META[category as TouristCategory] ?? {
      label: category,
      ...UNKNOWN_CATEGORY,
    }
  )
}
