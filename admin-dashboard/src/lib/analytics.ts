import { supabase } from './supabase'

export type AnalyticsRange = '7d' | '30d' | '90d'

export const RANGE_OPTIONS: { value: AnalyticsRange; label: string; days: number }[] = [
  { value: '7d', label: 'Last 7 days', days: 7 },
  { value: '30d', label: 'Last 30 days', days: 30 },
  { value: '90d', label: 'Last 90 days', days: 90 },
]

/** One calendar day of check-ins. */
export interface DayPoint {
  /** 'YYYY-MM-DD' */
  day: string
  /** Short axis label, e.g. '11 Aug'. */
  label: string
  checkins: number
}

/** One hour of the day, 0-23, totalled across the whole range. */
export interface HourPoint {
  hour: number
  /** '6 am', '12 pm' */
  label: string
  checkins: number
}

export interface BuildingViewTotal {
  building_id: string
  name: string
  category: string
  view_count: number
}

export interface AnalyticsData {
  totalCheckins: number
  dailyAverage: number
  busiestDay: DayPoint | null
  busiestHour: HourPoint | null
  byDay: DayPoint[]
  byHour: HourPoint[]
  topBuildings: BuildingViewTotal[]
}

/** Local 'YYYY-MM-DD', matching the IST dates the database returns. */
function toDayKey(date: Date): string {
  const year = date.getFullYear()
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')
  return `${year}-${month}-${day}`
}

const dayLabelFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' })

/** 0 -> '12 am', 13 -> '1 pm'. */
export function hourLabel(hour: number): string {
  if (hour === 0) return '12 am'
  if (hour === 12) return '12 pm'
  return hour < 12 ? `${hour} am` : `${hour - 12} pm`
}

function rangeBounds(range: AnalyticsRange): { from: Date; to: Date; days: number } {
  const days = RANGE_OPTIONS.find((option) => option.value === range)?.days ?? 7

  // `to` is the start of tomorrow, so today's check-ins are included in a
  // half-open [from, to) range without an off-by-one at the boundary.
  const to = new Date()
  to.setHours(0, 0, 0, 0)
  to.setDate(to.getDate() + 1)

  const from = new Date(to)
  from.setDate(from.getDate() - days)

  return { from, to, days }
}

/**
 * The database only returns days that had at least one check-in. A line chart
 * drawn from those alone would silently close the gaps and imply activity on
 * quiet days, so every day in the range is materialised here — missing ones
 * as zero.
 */
function fillDays(counts: Map<string, number>, from: Date, days: number): DayPoint[] {
  const points: DayPoint[] = []

  for (let offset = 0; offset < days; offset += 1) {
    const date = new Date(from)
    date.setDate(date.getDate() + offset)
    const key = toDayKey(date)

    points.push({
      day: key,
      label: dayLabelFormat.format(date),
      checkins: counts.get(key) ?? 0,
    })
  }

  return points
}

/** All 24 hours, so the peak-hours chart keeps a stable shape. */
function fillHours(counts: Map<number, number>): HourPoint[] {
  return Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: hourLabel(hour),
    checkins: counts.get(hour) ?? 0,
  }))
}

export async function fetchAnalytics(range: AnalyticsRange): Promise<AnalyticsData> {
  const { from, to, days } = rangeBounds(range)
  const args = { from_ts: from.toISOString(), to_ts: to.toISOString() }

  const [dayResult, hourResult, buildingResult] = await Promise.all([
    supabase.rpc('checkins_by_day', args),
    supabase.rpc('checkins_by_hour', args),
    supabase.rpc('building_views_between', args),
  ])

  if (dayResult.error) throw new Error(dayResult.error.message)
  if (hourResult.error) throw new Error(hourResult.error.message)
  if (buildingResult.error) throw new Error(buildingResult.error.message)

  const byDay = fillDays(
    new Map((dayResult.data ?? []).map((row) => [row.day, row.checkins])),
    from,
    days,
  )
  const byHour = fillHours(
    new Map((hourResult.data ?? []).map((row) => [row.hour, row.checkins])),
  )

  const totalCheckins = byDay.reduce((sum, point) => sum + point.checkins, 0)

  const busiestDay =
    totalCheckins > 0
      ? byDay.reduce((best, point) => (point.checkins > best.checkins ? point : best))
      : null
  const busiestHour =
    totalCheckins > 0
      ? byHour.reduce((best, point) => (point.checkins > best.checkins ? point : best))
      : null

  return {
    totalCheckins,
    dailyAverage: totalCheckins / days,
    busiestDay,
    busiestHour,
    byDay,
    byHour,
    topBuildings: buildingResult.data ?? [],
  }
}
