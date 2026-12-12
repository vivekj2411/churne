import type { ReactNode } from 'react'
import { clsx } from 'clsx'
import type { RiskBand } from '../../lib/api'
import { riskBadgeClass, priorityClass } from '../../lib/format'

export function RiskBadge({
  band,
  label,
  className,
  dot = true,
}: {
  band: RiskBand
  label?: string
  className?: string
  dot?: boolean
}) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold',
        riskBadgeClass(band),
        className,
      )}
    >
      {dot && (
        <span
          className="h-1.5 w-1.5 rounded-full"
          style={{ background: { low: '#7F8C72', medium: '#C7AA8B', high: '#B46A4F' }[band] }}
        />
      )}
      {label ?? `${band.charAt(0).toUpperCase()}${band.slice(1)} risk`}
    </span>
  )
}

export function PriorityBadge({ priority }: { priority: string }) {
  return (
    <span
      className={clsx(
        'inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold',
        priorityClass(priority),
      )}
    >
      {priority} priority
    </span>
  )
}

export function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={clsx('chip', className)}>{children}</span>
}
