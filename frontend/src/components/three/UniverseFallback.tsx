import type { Customer, RiskBand } from '../../lib/api'
import { percent, riskColor } from '../../lib/format'
import { RiskBadge } from '../ui/Badges'

export function UniverseFallback({
  customers,
  onSelect,
  reason,
}: {
  customers: Customer[]
  onSelect: (customer: Customer) => void
  reason: string
}) {
  const segments = Array.from(new Set(customers.map((customer) => customer.segment_name ?? 'Unassigned')))
  return (
    <div className="flex h-full min-h-[460px] flex-col rounded-3xl border border-espresso/10 bg-gradient-to-br from-cream via-ivory to-beige/30 p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <p className="eyebrow">2D constellation</p>
          <h3 className="mt-1 font-serif text-xl text-espresso">Customer segments</h3>
        </div>
        <span className="chip">{reason}</span>
      </div>
      <div className="grid flex-1 grid-cols-1 gap-3 overflow-y-auto sm:grid-cols-2 xl:grid-cols-3">
        {segments.map((segment) => {
          const members = customers
            .filter((customer) => (customer.segment_name ?? 'Unassigned') === segment)
            .sort((a, b) => b.predicted_probability - a.predicted_probability)
          return (
            <div key={segment} className="rounded-2xl border border-espresso/10 bg-cream/85 p-3.5">
              <p className="font-serif text-sm text-espresso">{segment}</p>
              <p className="mt-0.5 text-[10px] text-muted">{members.length} sampled customers</p>
              <div className="mt-2.5 space-y-1.5">
                {members.slice(0, 3).map((customer) => (
                  <button
                    key={customer.customerID}
                    onClick={() => onSelect(customer)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-1.5 py-1 text-left transition hover:bg-beige/35"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-mono text-[9px] text-espresso">{customer.customerID}</span>
                      <span className="text-[9px] text-muted">{customer.tenure} months</span>
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ background: riskColor(customer.risk_band) }}
                      />
                      <span className="text-[10px] font-semibold tabular-nums text-espresso">
                        {percent(customer.predicted_probability)}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-2 border-t border-espresso/[0.06] pt-3">
        {(['low', 'medium', 'high'] as RiskBand[]).map((band) => (
          <RiskBadge key={band} band={band} />
        ))}
      </div>
    </div>
  )
}
