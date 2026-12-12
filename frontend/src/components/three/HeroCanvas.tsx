import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { SceneBoundary } from './SceneBoundary'
import { HeroFallback } from './HeroFallback'
import { use3DAllowed } from '../../hooks/usePreferences'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { isLowPowerDevice, supportsWebGL } from './webgl'

const HeroScene = lazy(() => import('./HeroScene'))

export function HeroCanvas() {
  const allowed = use3DAllowed()
  const mobile = useMediaQuery('(max-width: 767px)')
  const [supported, setSupported] = useState<boolean | null>(null)
  const [inView, setInView] = useState(true)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setSupported(supportsWebGL() && !isLowPowerDevice())
  }, [])

  useEffect(() => {
    const node = containerRef.current
    if (!node || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { rootMargin: '120px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const show3D = allowed && supported === true

  return (
    <div ref={containerRef} className="relative h-full min-h-[420px] w-full">
      {show3D ? (
        <div className={inView ? 'h-full w-full' : 'h-full w-full opacity-0'}>
          <SceneBoundary fallback={<HeroFallback />}>
            <Suspense fallback={<HeroFallback />}>
              <HeroScene mobile={mobile} />
            </Suspense>
          </SceneBoundary>
        </div>
      ) : (
        <HeroFallback />
      )}
    </div>
  )
}
