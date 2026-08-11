/** Indian numbering — 1,23,456 rather than 123,456. */
const numberFormat = new Intl.NumberFormat('en-IN')

const dateTimeFormat = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
})

const relativeFormat = new Intl.RelativeTimeFormat('en-IN', { numeric: 'auto' })

export function formatNumber(value: number): string {
  return numberFormat.format(value)
}

export function formatDateTime(iso: string): string {
  return dateTimeFormat.format(new Date(iso))
}

const DIVISIONS: { limit: number; seconds: number; unit: Intl.RelativeTimeFormatUnit }[] = [
  { limit: 60, seconds: 1, unit: 'second' },
  { limit: 3600, seconds: 60, unit: 'minute' },
  { limit: 86400, seconds: 3600, unit: 'hour' },
  { limit: 604800, seconds: 86400, unit: 'day' },
  { limit: 2629800, seconds: 604800, unit: 'week' },
  { limit: Infinity, seconds: 2629800, unit: 'month' },
]

/** "3 minutes ago", "yesterday" — friendlier than a timestamp in a live list. */
export function formatRelativeTime(iso: string): string {
  const elapsedSeconds = (Date.now() - new Date(iso).getTime()) / 1000

  if (elapsedSeconds < 45) return 'just now'

  const division = DIVISIONS.find((entry) => elapsedSeconds < entry.limit) ?? DIVISIONS.at(-1)!
  return relativeFormat.format(-Math.round(elapsedSeconds / division.seconds), division.unit)
}

/** Truncates long building names so a chart axis stays readable. */
export function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}
