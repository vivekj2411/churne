import { Suspense, lazy, useEffect, useState } from 'react'
import type { Customer, RiskBand } from '../../lib/api'
import { use3DAllowed } from '../../hooks/usePreferences'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { isLowPowerDevice, supportsWebGL } from './webgl'
import { SceneBoundary } from './SceneBoundary'
import { UniverseFallback } from './UniverseFallback'

const UniverseScene = lazy(() => import('./UniverseScene'))

export function UniverseCanvas({
  customers,
  selectedID,
  filter,
  onSelect,
  className = 'h-[560px]',
}: {
  customers: Customer[]
  selectedID: string | null
  filter: RiskBand | 'all'
  onSelect: (customer: Customer | null) => void
  className?: string
}) {
  const allowed = use3DAllowed()
  const mobile = useMediaQuery('(max-width: 767px)')
  const [supported, setSupported] = useState<boolean | null>(null)

  useEffect(() => {
    setSupported(supportsWebGL() && !isLowPowerDevice())
  }, [])

  const fallbackReason = !allowed
    ? '3D disabled in settings'
    : supported === false
      ? 'Device fallback'
      : 'Loading 2D view'

  if (!allowed || supported === false) {
    return (
      <div className={className}>
        <UniverseFallback customers={customers} onSelect={(customer) => onSelect(customer)} reason={fallbackReason} />
      </div>
    )
  }

  return (
    <div className={`${className} relative overflow-hidden rounded-3xl border border-espresso/10 bg-[radial-gradient(circle_at_50%_45%,rgba(199,170,139,0.22),transparent_62%)]`}>
      <SceneBoundary
        fallback={
          <UniverseFallback customers={customers} onSelect={(customer) => onSelect(customer)} reason="WebGL unavailable" />
        }
      >
        <Suspense
          fallback={
            <div className="flex h-full items-center justify-center text-xs text-muted">Preparing the universe…</div>
          }
        >
          <UniverseScene
            customers={customers}
            selectedID={selectedID}
            filter={filter}
            onSelect={onSelect}
            showLabels={!mobile}
            mobile={mobile}
          />
        </Suspense>
      </SceneBoundary>
      <div className="pointer-events-none absolute bottom-3 left-3 rounded-full border border-espresso/10 bg-cream/80 px-2.5 py-1 text-[9px] text-muted backdrop-blur">
        Drag to orbit · scroll to zoom · click a sphere
      </div>
    </div>
  )
}
