import { useId, useMemo } from 'react'
import { Sun, Sunrise, Sunset, X } from 'lucide-react'
import { photoLight } from '@/lib/sun'
import { INPUT_CLASSES } from './Field'

const POINTS = [
  { label: 'N', degrees: 0 },
  { label: 'NE', degrees: 45 },
  { label: 'E', degrees: 90 },
  { label: 'SE', degrees: 135 },
  { label: 'S', degrees: 180 },
  { label: 'SW', degrees: 225 },
  { label: 'W', degrees: 270 },
  { label: 'NW', degrees: 315 },
] as const

const timeFormat = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true })

const LIGHT_WORDS = {
  behind: 'sun behind the camera — the view is lit',
  side: 'sun from the side — long shadows, strong texture',
  facing: 'sun in the view — silhouettes rather than detail',
} as const

/**
 * Which way the camera points from a photo spot, as a compass bearing.
 *
 * Set by clicking the dial, a compass point, or typing degrees. Underneath,
 * today's golden hours with where the sun will be — the same judgement the
 * app shows visitors — so whoever sets it can see what it does.
 */
export function FacingPicker({
  value,
  onChange,
  latitude,
  longitude,
  error,
}: {
  /** Degrees as typed, or '' when not set. */
  value: string
  onChange: (value: string) => void
  latitude: number | null
  longitude: number | null
  error?: string
}) {
  const inputId = useId()
  const degrees = value.trim() === '' ? null : Number(value)
  const valid = degrees !== null && Number.isFinite(degrees) && degrees >= 0 && degrees < 360

  const light = useMemo(() => {
    if (latitude === null || longitude === null) return null
    return photoLight(new Date(), latitude, longitude, valid ? degrees : null)
  }, [latitude, longitude, valid, degrees])

  function fromDial(event: React.MouseEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - (box.left + box.width / 2)
    const y = event.clientY - (box.top + box.height / 2)
    if (Math.hypot(x, y) < 6) return
    const bearing = (Math.atan2(x, -y) * 180) / Math.PI
    onChange(String(Math.round((bearing + 360) % 360)))
  }

  return (
    <div className="grid gap-5 sm:grid-cols-[auto_1fr] sm:items-start">
      <svg
        viewBox="-60 -60 120 120"
        className="size-36 cursor-pointer select-none"
        onClick={fromDial}
        role="img"
        aria-label={valid ? `Camera faces ${degrees}°` : 'Direction not set'}
      >
        <circle r="54" fill="var(--color-paper)" stroke="var(--color-line)" strokeWidth="1.5" />
        {Array.from({ length: 36 }, (_, index) => {
          const angle = (index * 10 * Math.PI) / 180
          const long = index % 9 === 0
          return (
            <line
              key={index}
              x1={Math.sin(angle) * (long ? 44 : 49)}
              y1={-Math.cos(angle) * (long ? 44 : 49)}
              x2={Math.sin(angle) * 53}
              y2={-Math.cos(angle) * 53}
              stroke="var(--color-muted)"
              strokeWidth={long ? 1.5 : 0.75}
            />
          )
        })}
        {(['N', 'E', 'S', 'W'] as const).map((letter, index) => (
          <text
            key={letter}
            x={Math.sin((index * Math.PI) / 2) * 34}
            y={-Math.cos((index * Math.PI) / 2) * 34 + 4}
            textAnchor="middle"
            fontSize="11"
            fontWeight="600"
            fill={letter === 'N' ? 'var(--color-accent)' : 'var(--color-muted)'}
          >
            {letter}
          </text>
        ))}
        {valid && (
          <g transform={`rotate(${degrees})`}>
            <path d="M0 -48 L7 -30 L2 -30 L2 0 L-2 0 L-2 -30 L-7 -30 Z" fill="var(--color-brand)" />
            <circle r="4" fill="var(--color-brand)" />
          </g>
        )}
      </svg>

      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {POINTS.map((point) => (
            <button
              key={point.label}
              type="button"
              onClick={() => onChange(String(point.degrees))}
              aria-pressed={valid && degrees === point.degrees}
              className={`w-11 rounded-lg border py-1.5 text-xs font-medium transition ${
                valid && degrees === point.degrees
                  ? 'border-brand bg-brand text-white'
                  : 'border-line bg-white hover:border-brand/30 hover:text-brand'
              }`}
            >
              {point.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor={inputId} className="text-sm font-medium">
            Degrees
          </label>
          {/* Sized by its wrapper: INPUT_CLASSES makes inputs full width. */}
          <div className="w-32">
            <input
              id={inputId}
              type="number"
              min={0}
              max={359}
              step={1}
              value={value}
              onChange={(event) => onChange(event.target.value)}
              placeholder="0 = north"
              className={INPUT_CLASSES}
            />
          </div>
          {value !== '' && (
            <button
              type="button"
              onClick={() => onChange('')}
              className="flex items-center gap-1 text-xs font-medium text-muted hover:text-ink"
            >
              <X className="size-3.5" aria-hidden />
              Clear
            </button>
          )}
        </div>
        {error && (
          <p role="alert" className="text-xs text-clay">
            {error}
          </p>
        )}

        {light && light.length > 0 && (
          <div className="rounded-xl bg-paper px-3.5 py-3 text-xs">
            <p className="flex items-center gap-1.5 font-medium">
              <Sun className="size-3.5 text-accent" aria-hidden />
              Golden hours today, as the app will show them
            </p>
            <ul className="mt-1.5 space-y-1 text-muted">
              {light.map((entry) => {
                const morning = entry.window.start.getHours() < 12
                const Icon = morning ? Sunrise : Sunset
                return (
                  <li key={entry.window.start.toISOString()} className="flex items-start gap-1.5">
                    <Icon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                    <span>
                      <span className="tabular text-ink">
                        {timeFormat.format(entry.window.start)} – {timeFormat.format(entry.window.end)}
                      </span>
                      {entry.sun ? `: ${LIGHT_WORDS[entry.sun]}` : ': set a direction to see where the sun will be'}
                    </span>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
        {(latitude === null || longitude === null) && (
          <p className="text-xs text-muted">Place the pin above to preview the light.</p>
        )}
      </div>
    </div>
  )
}
