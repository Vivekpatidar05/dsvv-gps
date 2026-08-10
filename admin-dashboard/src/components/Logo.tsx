import { MapPin } from 'lucide-react'

const MARK_SIZES = {
  sm: 'size-8 rounded-lg',
  md: 'size-10 rounded-xl',
  lg: 'size-14 rounded-2xl',
} as const

const ICON_SIZES = {
  sm: 'size-4',
  md: 'size-5',
  lg: 'size-7',
} as const

export type LogoSize = keyof typeof MARK_SIZES

/** The saffron tile on its own — used where space is tight. */
export function LogoMark({ size = 'md' }: { size?: LogoSize }) {
  return (
    <span className={`grid shrink-0 place-items-center bg-saffron ${MARK_SIZES[size]}`}>
      <MapPin className={`text-white ${ICON_SIZES[size]}`} strokeWidth={2.5} aria-hidden />
    </span>
  )
}

/**
 * Full lockup: mark plus wordmark. `onDark` switches the text to white for the
 * indigo header bars.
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
