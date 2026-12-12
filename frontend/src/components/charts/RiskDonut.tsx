import { ResponsiveContainer, PieChart, Pie, Cell } from 'recharts'
import type { RiskRow } from '../../lib/api'
import { number } from '../../lib/format'

const COLORS: Record<string, string> = {
  low: '#7F8C72',
  medium: '#C7AA8B',
  high: '#B46A4F',
}

export function RiskDonut({ rows, total }: { rows: RiskRow[]; total: number }) {
  const data = rows.map((row) => ({ ...row, fill: COLORS[row.risk_band] }))
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
      <div className="relative h-[185px] w-full max-w-[200px]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="count"
              nameKey="label"
              innerRadius={58}
              outerRadius={82}
              paddingAngle={4}
              stroke="none"
              startAngle={90}
              endAngle={-270}
              isAnimationActive
              animationDuration={800}
            >
              {data.map((entry) => (
                <Cell key={entry.risk_band} fill={entry.fill} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-serif text-2xl text-espresso">{number(total)}</span>
          <span className="text-[10px] uppercase tracking-[0.16em] text-muted">customers</span>
        </div>
      </div>
      <div className="w-full flex-1 space-y-2.5">
        {data.map((row) => (
          <div key={row.risk_band} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-xs text-muted">
              <span className="h-2 w-2 rounded-full" style={{ background: row.fill }} />
              {row.label}
            </span>
            <span className="flex items-baseline gap-2">
              <span className="text-sm font-semibold tabular-nums text-espresso">{number(row.count)}</span>
              <span className="w-9 text-right text-[10px] tabular-nums text-muted">
                {(row.share * 100).toFixed(0)}%
              </span>
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function DonutLegendDot({ band }: { band: string }) {
  return <span className="h-2 w-2 rounded-full" style={{ background: COLORS[band] }} />
}

export { COLORS as RISK_CHART_COLORS }
