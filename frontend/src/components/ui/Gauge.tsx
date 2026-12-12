import { motion } from 'framer-motion'
import { clsx } from 'clsx'
import type { ReactNode } from 'react'
import { probabilityColor } from '../../lib/format'
import type { RiskBand } from '../../lib/api'

export function RiskGauge({
  probability,
  band,
  label,
  size = 230,
  hint,
}: {
  probability: number
  band: RiskBand
  label?: string
  size?: number
  hint?: string
}) {
  const color = probabilityColor(probability)
  const percent = Math.min(Math.max(probability, 0), 1)
  return (
    <div className="flex flex-col items-center">
      <svg
        width={size}
        height={size * 0.6}
        viewBox="0 0 230 140"
        role="img"
        aria-label={`Estimated churn probability ${(probability * 100).toFixed(1)} percent`}
        className="overflow-visible"
      >
        <path
          d="M 22 118 A 93 93 0 0 1 208 118"
          fill="none"
          stroke="#E8DDCE"
          strokeWidth="14"
          strokeLinecap="round"
        />
        <motion.path
          d="M 22 118 A 93 93 0 0 1 208 118"
          fill="none"
          stroke={color}
          strokeWidth="14"
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray={`${percent} 1`}
          initial={{ strokeDasharray: '0 1' }}
          animate={{ strokeDasharray: `${percent} 1` }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        />
        {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
          const angle = Math.PI - tick * Math.PI
          const x = 115 + Math.cos(angle) * 77
          const y = 118 - Math.sin(angle) * 77
          return <circle key={tick} cx={x} cy={y} r={1.4} fill="#C7AA8B" opacity={0.7} />
        })}
        <text
          x="115"
          y="86"
          textAnchor="middle"
          className="fill-espresso"
          style={{ fontFamily: 'Fraunces Variable, Georgia, serif', fontSize: 35, fontWeight: 500 }}
        >
          {(probability * 100).toFixed(1)}%
        </text>
        <text
          x="115"
          y="107"
          textAnchor="middle"
          style={{ fontFamily: 'Manrope Variable, sans-serif', fontSize: 9.5, letterSpacing: 1.8 }}
          fill="#7C6D60"
        >
          ESTIMATED CHURN RISK
        </text>
      </svg>
      <div className="mt-1 flex flex-col items-center gap-1">
        <span
          className={clsx(
            'rounded-full border px-3 py-1 text-xs font-semibold',
            {
              low: 'border-sage/30 bg-sage/10 text-[#5F6B54]',
              medium: 'border-taupe/40 bg-taupe/15 text-[#7E6049]',
              high: 'border-clay/30 bg-clay/10 text-clay',
            }[band],
          )}
        >
          {label ?? `${band.charAt(0).toUpperCase()}${band.slice(1)} risk`}
        </span>
        {hint && <p className="mt-1 max-w-[240px] text-center text-[11px] leading-relaxed text-muted">{hint}</p>}
      </div>
    </div>
  )
}

export function ProbabilityBar({
  value,
  showValue = true,
  className,
  height = 'h-1.5',
}: {
  value: number
  showValue?: boolean
  className?: string
  height?: string
}) {
  return (
    <div className={clsx('flex items-center gap-2', className)}>
      <div className={clsx('flex-1 overflow-hidden rounded-full bg-beige/60', height)}>
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${Math.min(Math.max(value, 0), 1) * 100}%` }}
          transition={{ duration: 0.7, ease: 'easeOut' }}
          className="h-full rounded-full"
          style={{ background: probabilityColor(value) }}
        />
      </div>
      {showValue && (
        <span className="w-10 text-right text-[11px] font-semibold tabular-nums text-espresso">
          {(value * 100).toFixed(0)}%
        </span>
      )}
    </div>
  )
}

export function MiniBar({
  value,
  color = '#96745A',
  className,
}: {
  value: number
  color?: string
  className?: string
}) {
  return (
    <div className={clsx('h-1.5 overflow-hidden rounded-full bg-beige/60', className)}>
      <motion.div
        initial={{ width: 0 }}
        animate={{ width: `${Math.min(Math.max(value, 0), 1) * 100}%` }}
        transition={{ duration: 0.6 }}
        className="h-full rounded-full"
        style={{ background: color }}
      />
    </div>
  )
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = 'default',
}: {
  label: string
  value: ReactNode
  hint?: ReactNode
  icon?: ReactNode
  tone?: 'default' | 'warm' | 'danger'
}) {
  return (
    <div className="card card-hover relative overflow-hidden p-5">
      <div
        className={clsx(
          'absolute -right-8 -top-10 h-28 w-28 rounded-full opacity-40 blur-2xl',
          tone === 'danger' ? 'bg-clay/30' : tone === 'warm' ? 'bg-taupe/40' : 'bg-beige/50',
        )}
      />
      <div className="relative flex items-start justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">{label}</p>
        {icon && (
          <span className="rounded-xl border border-espresso/10 bg-cream/80 p-2 text-mocha">{icon}</span>
        )}
      </div>
      <p className="relative mt-2 font-serif text-[30px] leading-none text-espresso">{value}</p>
      {hint && <p className="relative mt-2 text-[11px] leading-relaxed text-muted">{hint}</p>}
    </div>
  )
}

export function KeyValue({ label, value, mono }: { label: string; value: ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-espresso/5 py-2.5 last:border-0">
      <span className="text-xs text-muted">{label}</span>
      <span className={clsx('text-right text-xs font-semibold text-espresso', mono && 'font-mono')}>
        {value}
      </span>
    </div>
  )
}
