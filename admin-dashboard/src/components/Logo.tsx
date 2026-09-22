/**
 * Heights for the emblem. It is wider than it is tall (168 × 126), so the
 * width follows from the height rather than being forced square.
 */
const MARK_SIZES = {
  sm: 'h-8',
  md: 'h-10',
  lg: 'h-14',
} as const

export type LogoSize = keyof typeof MARK_SIZES

/**
 * The university's emblem on its own — used where space is tight.
 *
 * The same crop as the mobile app's launcher icon and header, made by
 * mobile-app/scripts/make-logo-icons.mjs, so the dashboard and the app a
 * visitor installs carry one mark. Decorative: every place it appears, the
 * name is written beside it or the page title says whose dashboard this is.
 */
export function LogoMark({ size = 'md' }: { size?: LogoSize }) {
  return (
    <img
      src="/dsvv-emblem.png"
      alt=""
      aria-hidden
      className={`w-auto shrink-0 select-none ${MARK_SIZES[size]}`}
      draggable={false}
    />
  )
}

/**
 * Full lockup: mark plus wordmark. `onDark` switches the text to white for the
 * brand header bars.
 */
export function Logo({
  size = 'md',
  subtitle,
  onDark = false,
}: {
  size?: LogoSize
  subtitle?: string
  onDark?: boolean
}) {
  return (
    <span className="flex items-center gap-3">
      <LogoMark size={size} />
      <span className="leading-tight">
        <span
          className={`block font-heading font-semibold ${onDark ? 'text-white' : 'text-ink'} ${
            size === 'lg' ? 'text-2xl' : 'text-lg'
          }`}
        >
          DSVV GPS
        </span>
        {subtitle && (
          <span className={`block text-sm ${onDark ? 'text-white/70' : 'text-muted'}`}>
            {subtitle}
          </span>
        )}
      </span>
    </span>
  )
}
