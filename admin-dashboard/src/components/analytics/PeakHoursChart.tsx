import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatNumber } from '@/lib/format'
import { hourLabel, type HourPoint } from '@/lib/analytics'

/**
 * Check-ins by hour of the day, totalled across the range. Every hour is
 * drawn even when empty, so the shape of a day stays readable and the quiet
 * hours are visibly quiet rather than absent.
 *
 * Hours are bucketed in IST by the database — see schema.sql. Bucketing in
 * UTC would shift the whole chart by five and a half hours.
 */
export function PeakHoursChart({ data }: { data: HourPoint[] }) {
  const peak = data.reduce((best, point) => (point.checkins > best.checkins ? point : best))

  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} margin={{ top: 8, right: 12, bottom: 4, left: -12 }}>
        <CartesianGrid vertical={false} stroke="var(--color-line)" />
        <XAxis
          dataKey="hour"
          interval={2}
          tickFormatter={(hour: number) => `${hour}`}
          tick={{ fill: 'var(--color-muted)', fontSize: 12 }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          allowDecimals={false}
          tick={{ fill: 'var(--color-muted)', fontSize: 12 }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip cursor={{ fill: 'var(--color-paper)' }} content={<HourTooltip />} />
        <Bar dataKey="checkins" radius={[4, 4, 0, 0]}>
          {data.map((point) => (
            // The busiest hour is picked out in the accent — it is the single
            // number a warden actually acts on when rostering the gate.
            <Cell
              key={point.hour}
              fill={
                point.hour === peak.hour && peak.checkins > 0
                  ? 'var(--color-accent)'
                  : 'var(--color-brand)'
              }
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

function HourTooltip({
  active,
  payload,
}: {
  active?: boolean
  payload?: { payload: HourPoint }[]
}) {
  if (!active || !payload?.length) return null

  const point = payload[0].payload
  return (
    <div className="rounded-xl border border-line bg-white px-3 py-2 shadow-lift">
      <p className="text-sm font-medium">
        {point.label} – {hourLabel((point.hour + 1) % 24)}
      </p>
      <p className="tabular mt-0.5 text-sm text-muted">
        {formatNumber(point.checkins)} {point.checkins === 1 ? 'check-in' : 'check-ins'}
      </p>
    </div>
  )
}
