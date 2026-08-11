import type { LucideIcon } from 'lucide-react'
import { formatNumber } from '@/lib/format'
import { Skeleton } from './Skeleton'

interface StatCardProps {
  icon: LucideIcon
  label: string
  value: number
  /** Clarifies an ambiguous label, e.g. "Last 7 days" under "This week". */
  hint?: string
  /** Tailwind classes for the icon tile — a tint plus a matching text colour. */
  tone?: string
}

export function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  tone = 'bg-saffron-lt text-saffron',
}: StatCardProps) {
  return (
    <div className="rounded-card bg-white p-5 shadow-soft">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm text-muted">{label}</p>
          {/* .tabular is Outfit with tabular-nums, so the number does not
              jitter sideways when it changes width. */}
          <p className="tabular mt-2 text-3xl font-semibold">{formatNumber(value)}</p>
          {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
        </div>
        <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${tone}`}>
          <Icon className="size-5" aria-hidden />
        </span>
      </div>
    </div>
  )
}

export function StatCardSkeleton() {
  return (
    <div className="rounded-card bg-white p-5 shadow-soft">
      <div className="flex items-start justify-between gap-3">
        <div className="w-full">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="mt-3 h-8 w-16" />
        </div>
        <Skeleton className="size-10 shrink-0 rounded-xl" />
      </div>
    </div>
  )
}
