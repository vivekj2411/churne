import type { ReactNode } from 'react'
import { AlertCircle, Inbox, RefreshCw } from 'lucide-react'
import { clsx } from 'clsx'

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx('skeleton rounded-xl', className)} />
}

export function LoadingPanel({
  label = 'Loading data…',
  className,
}: {
  label?: string
  className?: string
}) {
  return (
    <div className={clsx('card flex min-h-[220px] flex-col items-center justify-center gap-3 p-8', className)}>
      <span className="relative flex h-9 w-9 items-center justify-center">
        <span className="absolute h-9 w-9 animate-ping rounded-full bg-taupe/20" />
        <span className="h-4 w-4 rounded-full bg-mocha" />
      </span>
      <p className="text-sm text-muted">{label}</p>
    </div>
  )
}

export function ErrorPanel({
  message,
  onRetry,
  className,
}: {
  message: string
  onRetry?: () => void
  className?: string
}) {
  return (
    <div className={clsx('card flex min-h-[220px] flex-col items-center justify-center gap-3 p-8 text-center', className)}>
      <span className="rounded-full bg-clay/10 p-3 text-clay">
        <AlertCircle className="h-5 w-5" />
      </span>
      <div>
        <p className="font-serif text-lg text-espresso">The data could not be loaded</p>
        <p className="mt-1 max-w-md text-sm text-muted">{message}</p>
        <p className="mt-2 text-xs text-muted/80">
          Check that the FastAPI server is running on port 8000.
        </p>
      </div>
      {onRetry && (
        <button onClick={onRetry} className="btn-secondary mt-1">
          <RefreshCw className="h-3.5 w-3.5" />
          Try again
        </button>
      )}
    </div>
  )
}

export function EmptyPanel({
  title,
  description,
  action,
  icon,
  className,
}: {
  title: string
  description: string
  action?: ReactNode
  icon?: ReactNode
  className?: string
}) {
  return (
    <div className={clsx('card flex flex-col items-center justify-center gap-3 px-6 py-12 text-center', className)}>
      <span className="rounded-full border border-espresso/10 bg-beige/30 p-3 text-mocha">
        {icon ?? <Inbox className="h-5 w-5" />}
      </span>
      <div>
        <p className="font-serif text-lg text-espresso">{title}</p>
        <p className="mt-1 max-w-md text-sm leading-relaxed text-muted">{description}</p>
      </div>
      {action}
    </div>
  )
}
