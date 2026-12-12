import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { clsx } from 'clsx'

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
}: {
  eyebrow?: string
  title: string
  description?: string
  actions?: ReactNode
  className?: string
}) {
  return (
    <div className={clsx('flex flex-col gap-4 md:flex-row md:items-end md:justify-between', className)}>
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h1 className="text-[30px] leading-[1.1] text-espresso sm:text-[36px]">{title}</h1>
        {description && (
          <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-muted">{description}</p>
        )}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  )
}

export function SectionCard({
  title,
  subtitle,
  action,
  children,
  className,
  contentClassName,
}: {
  title?: string
  subtitle?: string
  action?: ReactNode
  children: ReactNode
  className?: string
  contentClassName?: string
}) {
  return (
    <section className={clsx('card overflow-hidden', className)}>
      {(title || action) && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-espresso/[0.06] px-5 py-4">
          <div>
            {title && <h2 className="font-serif text-lg text-espresso">{title}</h2>}
            {subtitle && <p className="mt-1 max-w-xl text-xs leading-relaxed text-muted">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={clsx('p-5', contentClassName)}>{children}</div>
    </section>
  )
}

export function Divider({ className }: { className?: string }) {
  return <div className={clsx('hairline my-5', className)} />
}

export function Callout({
  children,
  tone = 'info',
  className,
}: {
  children: ReactNode
  tone?: 'info' | 'warning' | 'success'
  className?: string
}) {
  return (
    <div
      className={clsx(
        'rounded-2xl border px-4 py-3 text-xs leading-relaxed',
        tone === 'warning'
          ? 'border-clay/25 bg-clay/[0.06] text-[#7A4635]'
          : tone === 'success'
            ? 'border-sage/25 bg-sage/[0.07] text-[#4C5744]'
            : 'border-taupe/35 bg-taupe/[0.08] text-[#6D5948]',
        className,
      )}
    >
      {children}
    </div>
  )
}
