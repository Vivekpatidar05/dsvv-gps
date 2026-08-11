import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'

/**
 * Shown wherever there is genuinely nothing to display.
 *
 * The rule from the spec: an empty state must tell the admin what to do next.
 * "No buildings yet" is a dead end; "No buildings yet — add the first one" is
 * an instruction. So `action` is strongly encouraged, not decoration.
 */
interface EmptyStateAction {
  label: string
  /** Provide one or the other: `to` navigates, `onClick` runs in place. */
  to?: string
  onClick?: () => void
}

const ACTION_CLASSES =
  'mt-5 inline-flex items-center rounded-xl px-4 py-2.5 text-sm font-medium transition'

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon
  title: string
  description: string
  action?: EmptyStateAction
}) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="grid size-12 place-items-center rounded-2xl bg-saffron-lt">
        <Icon className="size-6 text-saffron" aria-hidden />
      </span>
      <p className="mt-4 font-heading font-medium">{title}</p>
      <p className="mt-1 max-w-sm text-sm text-muted">{description}</p>

      {action?.to && (
        <Link
          to={action.to}
          className={`${ACTION_CLASSES} bg-indigo text-white hover:bg-indigo-2`}
        >
          {action.label}
        </Link>
      )}

      {action?.onClick && !action.to && (
        <button
          type="button"
          onClick={action.onClick}
          className={`${ACTION_CLASSES} border border-line hover:bg-paper`}
        >
          {action.label}
        </button>
      )}
    </div>
  )
}
