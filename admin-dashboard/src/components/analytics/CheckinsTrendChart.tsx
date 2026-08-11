import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatNumber } from '@/lib/format'
import type { DayPoint } from '@/lib/analytics'

/**
 * Check-ins per day. An area rather than bars: this is a continuous quantity
 * over time, and the filled shape makes a quiet week read as a trough instead
 * of a row of stubs.
 */
export function CheckinsTrendChart({ data }: { data: DayPoint[] }) {
  // Ninety labels will not fit on a phone, so only every nth tick is drawn.
  const tickInterval = Math.max(0, Math.ceil(data.length / 10) - 1)

  return (
    <ResponsiveContainer width="100%" height={280}>
      <AreaChart data={data} margin={{ top: 8, right: 12, bottom: 4, left: -12 }}>
        <defs>
          <linearGradient id="checkinsFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-saffron)" stopOpacity={0.35} />
            <stop offset="100%" stopColor="var(--color-saffron)" stopOpacity={0.02} />
          </linearGradient>
        </defs>

        <CartesianGrid vertical={false} stroke="var(--color-line)" />
        <XAxis
          dataKey="label"
          interval={tickInterval}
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
        <Tooltip cursor={{ stroke: 'var(--color-line)' }} content={<TrendTooltip />} />
        <Area
          type="monotone"
          dataKey="checkins"
          stroke="var(--color-saffron)"
          strokeWidth={2}
          fill="url(#checkinsFill)"
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}

function TrendTooltip({
  active,
  payload,
}: {
  active?: boolean
  payload?: { payload: DayPoint }[]
}) {
  if (!active || !payload?.length) return null

  const point = payload[0].payload
  return (
    <div className="rounded-xl border border-line bg-white px-3 py-2 shadow-lift">
      <p className="text-sm font-medium">{point.label}</p>
      <p className="tabular mt-0.5 text-sm text-muted">
        {formatNumber(point.checkins)} {point.checkins === 1 ? 'check-in' : 'check-ins'}
      </p>
    </div>
  )
}
