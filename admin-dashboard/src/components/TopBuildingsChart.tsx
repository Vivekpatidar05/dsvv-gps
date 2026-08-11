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
import { buildingCategoryMeta } from '@/lib/categories'
import { formatNumber, truncate } from '@/lib/format'
import type { BuildingViewCount } from '@/types/database'

/**
 * Horizontal bars, not vertical: building names here are long ("Chaitanya
 * Bhawan", "Shantikunj Annexe") and would need rotating to fit under a
 * vertical axis. Each bar takes its category colour, so the chart reads the
 * same way as the map markers.
 */
export function TopBuildingsChart({ data }: { data: BuildingViewCount[] }) {
  return (
    <ResponsiveContainer width="100%" height={Math.max(220, data.length * 38 + 40)}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 0 }}>
        <CartesianGrid horizontal={false} stroke="var(--color-line)" />
        <XAxis
          type="number"
          allowDecimals={false}
          tick={{ fill: 'var(--color-muted)', fontSize: 12 }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          type="category"
          dataKey="name"
          width={130}
          tick={{ fill: 'var(--color-ink)', fontSize: 12 }}
          tickFormatter={(name: string) => truncate(name, 16)}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip cursor={{ fill: 'var(--color-paper)' }} content={<ChartTooltip />} />
        <Bar dataKey="view_count" radius={[0, 6, 6, 0]} maxBarSize={26}>
          {data.map((row) => (
            <Cell key={row.building_id} fill={buildingCategoryMeta(row.category).color} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

interface TooltipPayload {
  payload: BuildingViewCount
}

/** Recharts' default tooltip ignores the design system, so we supply our own. */
function ChartTooltip({
  active,
  payload,
}: {
  active?: boolean
  payload?: TooltipPayload[]
}) {
  if (!active || !payload?.length) return null

  const row = payload[0].payload
  const meta = buildingCategoryMeta(row.category)

  return (
    <div className="rounded-xl border border-line bg-white px-3 py-2 shadow-lift">
      <p className="text-sm font-medium">{row.name}</p>
      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
        <span className={`size-2 rounded-full ${meta.dot}`} aria-hidden />
        {meta.label}
      </p>
      <p className="tabular mt-1.5 text-sm">
        {formatNumber(row.view_count)} {row.view_count === 1 ? 'view' : 'views'}
      </p>
    </div>
  )
}
