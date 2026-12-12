import { Link, useLocation } from 'react-router-dom'
import { ArrowLeft, Compass, Home } from 'lucide-react'
import { Brand } from '../components/Brand'
import { PageTransition } from '../components/ui/Section'

export function NotFound() {
  const location = useLocation()
  const insideApp = location.pathname.startsWith('/app')

  return (
    <PageTransition>
      <div className="page-gradient flex min-h-[70vh] flex-col items-center justify-center px-6 py-20 text-center">
        {!insideApp && (
          <div className="mb-10">
            <Brand />
          </div>
        )}
        <span className="flex h-16 w-16 items-center justify-center rounded-full border border-espresso/10 bg-cream/80 shadow-soft">
          <Compass className="h-6 w-6 text-mocha" />
        </span>
        <p className="eyebrow mt-6">404 · Off the map</p>
        <h1 className="mt-2 max-w-xl text-[34px] leading-tight text-espresso sm:text-[44px]">
          This page has drifted out of the customer universe.
        </h1>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-muted">
          The address <code className="rounded bg-beige/50 px-1.5 py-0.5 font-mono text-[11px] text-espresso">{location.pathname}</code>{' '}
          does not exist. Head back to the workspace or start from the overview.
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Link to={insideApp ? '/app' : '/'} className="btn-primary">
            <Home className="h-4 w-4" />
            {insideApp ? 'Back to overview' : 'Back to landing'}
          </Link>
          <Link to="/app/customers" className="btn-secondary">
            <ArrowLeft className="h-4 w-4" />
            Browse customers
          </Link>
        </div>
      </div>
    </PageTransition>
  )
}
