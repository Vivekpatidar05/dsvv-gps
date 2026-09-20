import { buildingCategoryMeta, touristCategoryMeta } from '@/lib/categories'

/**
 * Pill-shaped tag with a tinted background, per the design system.
 *
 * `kind` picks which colour map to read: building categories each have their
 * own marker colour, while every tourist spot takes the accent.
 */
export function CategoryPill({
  category,
  kind = 'building',
}: {
  category: string
  kind?: 'building' | 'tourist'
}) {
  const meta = kind === 'tourist' ? touristCategoryMeta(category) : buildingCategoryMeta(category)

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${meta.pill}`}
    >
      <span className={`size-1.5 rounded-full ${meta.dot}`} aria-hidden />
      {meta.label}
    </span>
  )
}

/**
 * Inactive records still exist for the admin but are hidden from visitors by
 * the row level security policy, so "Hidden" describes it better than
 * "Inactive".
 */
export function StatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
        active ? 'bg-teal/10 text-teal' : 'bg-muted/10 text-muted'
      }`}
    >
      <span
        className={`size-1.5 rounded-full ${active ? 'bg-teal' : 'bg-muted'}`}
        aria-hidden
      />
      {active ? 'Live' : 'Hidden'}
    </span>
  )
}
