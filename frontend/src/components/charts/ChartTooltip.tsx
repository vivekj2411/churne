import type { ReactNode } from 'react'

export function ChartTooltip({
  active,
  payload,
  label,
  formatter,
}: {
  active?: boolean
  payload?: any[]
  label?: string | number
  formatter?: (value: any, name: string) => ReactNode
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-espresso/10 bg-cream/95 px-3 py-2 text-xs shadow-lift backdrop-blur">
      {label !== undefined && <p className="mb-1.5 font-semibold text-espresso">{label}</p>}
      <div className="space-y-1">
        {payload.map((item, index) => (
          <div key={`${item.name}-${index}`} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted">
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ background: item.color ?? item.payload?.fill ?? '#96745A' }}
              />
              {item.name}
            </span>
            <span className="font-semibold tabular-nums text-espresso">
              {formatter ? formatter(item.value, item.name) : item.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
