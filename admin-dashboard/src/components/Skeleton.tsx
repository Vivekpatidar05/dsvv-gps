/**
 * A grey block that stands in for content while it loads.
 *
 * The house rule is skeletons over spinners: a skeleton shows the shape of
 * what is coming, so the layout does not jump when data lands, and the page
 * feels like it is filling in rather than stalling.
 */
export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-line/70 ${className}`} aria-hidden />
}

/**
 * Wrapper that announces loading to screen readers, which see no skeleton.
 *
 * Pass `className="contents"` when the group sits directly inside a grid: it
 * removes this wrapper from the layout so the skeletons become grid items
 * themselves, instead of stacking inside a single cell.
 */
export function SkeletonGroup({
  label,
  className = '',
  children,
}: {
  label: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <div role="status" aria-live="polite" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  )
}
