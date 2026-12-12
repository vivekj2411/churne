import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  ArrowUpRight,
  CircleDot,
  Hand,
  Maximize2,
  MousePointerClick,
  Orbit,
  RotateCcw,
  Sparkles,
  Users,
} from 'lucide-react'
import { api } from '../lib/api'
import type { Customer, RiskBand } from '../lib/api'
import { useApi } from '../hooks/useApi'
import { usePreferences } from '../hooks/usePreferences'
import { PageHeader, PageTransition, SectionCard, Callout } from '../components/ui/Section'
import { RiskBadge } from '../components/ui/Badges'
import { RiskGauge, KeyValue } from '../components/ui/Gauge'
import { ErrorPanel, Skeleton } from '../components/ui/States'
import { UniverseCanvas } from '../components/three/UniverseCanvas'
import { compactCurrency, number, percent, riskColor } from '../lib/format'

const BANDS: Array<{ value: RiskBand | 'all'; label: string }> = [
  { value: 'all', label: 'All risk' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
]

export function Universe() {
  const { preferences } = usePreferences()
  const universe = useApi(() => api.getUniverse(96), [])
  const segments = useApi(api.getSegments, [])
  const [filter, setFilter] = useState<RiskBand | 'all'>('all')
  const [segmentFilter, setSegmentFilter] = useState<string>('all')
  const [selectedID, setSelectedID] = useState<string | null>(null)
  const [limitNotice, setLimitNotice] = useState(false)

  const customers = useMemo(() => {
    const sample = universe.data?.customers ?? []
    return segmentFilter === 'all'
      ? sample
      : sample.filter((customer) => (customer.segment_name ?? 'Unassigned') === segmentFilter)
  }, [universe.data, segmentFilter])

  const selected = customers.find((customer) => customer.customerID === selectedID) ?? null

  useEffect(() => {
    if (selectedID && !customers.some((customer) => customer.customerID === selectedID)) {
      setSelectedID(null)
    }
  }, [customers, selectedID])

  useEffect(() => {
    if (universe.data) {
      setLimitNotice(universe.data.sample_size < 96)
    }
  }, [universe.data])

  if (universe.loading && !universe.data) {
    return (
      <PageTransition>
        <PageHeader eyebrow="Customer universe" title="Risk, in three dimensions." />
        <div className="mt-6 grid grid-cols-1 gap-3 lg:grid-cols-12">
          <Skeleton className="h-[560px] rounded-3xl lg:col-span-8" />
          <Skeleton className="h-[560px] rounded-3xl lg:col-span-4" />
        </div>
      </PageTransition>
    )
  }

  if (universe.error || !universe.data) {
    return (
      <PageTransition>
        <PageHeader eyebrow="Customer universe" title="Risk, in three dimensions." />
        <ErrorPanel message={universe.error ?? 'Universe data is unavailable.'} onRetry={universe.refetch} className="mt-6" />
      </PageTransition>
    )
  }

  const counts = universe.data.counts
  const totalScored = (counts.low ?? 0) + (counts.medium ?? 0) + (counts.high ?? 0)
  const segmentProfiles = segments.data?.segments ?? []

  return (
    <PageTransition>
      <PageHeader
        eyebrow="Customer universe"
        title="Risk, in three dimensions."
        description="A stratified sample of the scored customer book, rendered as connected spheres. Position follows behavioural segment, colour follows estimated risk and size follows churn probability. Click any sphere to inspect the customer."
        actions={
          <>
            <button
              onClick={() => {
                setFilter('all')
                setSegmentFilter('all')
                setSelectedID(null)
              }}
              className="btn-secondary"
            >
              <RotateCcw className="h-4 w-4" /> Reset view
            </button>
            <Link to="/app/customers" className="btn-primary">
              <Users className="h-4 w-4" /> Open customer book
            </Link>
          </>
        }
      />

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          {
            label: 'Customers scored',
            value: number(totalScored),
            hint: 'full scored book',
            color: '#493629',
          },
          {
            label: 'High risk',
            value: number(counts.high ?? 0),
            hint: `${percent(totalScored ? (counts.high ?? 0) / totalScored : 0)} of the book`,
            color: '#B46A4F',
          },
          {
            label: 'In this view',
            value: number(customers.length),
            hint: limitNotice ? 'stratified sample · capped at 96' : 'stratified sample',
            color: '#96745A',
          },
          {
            label: 'Segments',
            value: number(segmentProfiles.length || new Set(customers.map((c) => c.segment_name)).size),
            hint: 'K-means behavioural clusters',
            color: '#7F8C72',
          },
        ].map((item) => (
          <div key={item.label} className="card relative overflow-hidden p-5">
            <div className="absolute -right-6 -top-8 h-24 w-24 rounded-full opacity-30 blur-2xl" style={{ background: item.color }} />
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">{item.label}</p>
            <p className="mt-1.5 font-serif text-[28px] leading-none text-espresso">{item.value}</p>
            <p className="mt-2 text-[10px] text-muted">{item.hint}</p>
          </div>
        ))}
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <div className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-espresso/[0.06] px-4 py-3">
              <div className="flex flex-wrap items-center gap-1 rounded-full border border-espresso/10 bg-ivory/70 p-1">
                {BANDS.map((band) => (
                  <button
                    key={band.value}
                    onClick={() => setFilter(band.value)}
                    className={`rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${
                      filter === band.value
                        ? 'bg-espresso text-cream'
                        : 'text-muted hover:bg-beige/40 hover:text-espresso'
                    }`}
                  >
                    {band.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <span className="hidden items-center gap-1.5 text-[10px] text-muted sm:flex">
                  <MousePointerClick className="h-3 w-3" /> click a sphere
                </span>
                <span className="chip py-1 text-[9px]">
                  <Sparkles className="h-3 w-3 text-mocha" />
                  {preferences.disable3D || preferences.reduceMotion ? '2D fallback' : 'Live 3D'}
                </span>
              </div>
            </div>
            <p className="border-b border-espresso/[0.05] bg-ivory/35 px-4 py-2 text-[10px] text-muted">
              Action cutoff: probability ≥ {percent(universe.data?.threshold ?? 0)}. Medium and high bands are action-positive;
              low is below the tuned cutoff.
            </p>

            {customers.length === 0 ? (
              <div className="flex h-[520px] flex-col items-center justify-center gap-2 px-6 text-center">
                <Orbit className="h-7 w-7 text-mocha/70" />
                <p className="font-serif text-lg text-espresso">No sampled customers in this filter</p>
                <p className="max-w-sm text-xs text-muted">
                  The 3D view uses a stratified sample. Reset the segment filter or choose a different risk band.
                </p>
                <button
                  onClick={() => {
                    setFilter('all')
                    setSegmentFilter('all')
                  }}
                  className="btn-secondary mt-2"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reset view
                </button>
              </div>
            ) : (
              <UniverseCanvas
                customers={customers}
                selectedID={selectedID}
                filter={filter}
                onSelect={(customer) => setSelectedID(customer?.customerID ?? null)}
                className="h-[540px] sm:h-[600px]"
              />
            )}
          </div>

        </div>

        <div className="space-y-3 lg:col-span-4">
          {selected ? (
            <SectionCard
              title="Selected customer"
              subtitle={selected.segment_name ?? 'Unassigned segment'}
              action={
                <button
                  onClick={() => setSelectedID(null)}
                  className="rounded-full border border-espresso/10 p-1.5 text-muted transition hover:bg-beige/30 hover:text-espresso"
                  aria-label="Clear selection"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              }
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-mono text-sm font-semibold text-espresso">{selected.customerID}</p>
                  <p className="mt-0.5 text-[10px] text-muted">
                    {selected.tenure} months · {selected.Contract}
                  </p>
                </div>
                <RiskBadge band={selected.risk_band} label={selected.risk_label} />
              </div>
              <div className="mt-2">
                <RiskGauge
                  probability={selected.predicted_probability}
                  band={selected.risk_band}
                  label={selected.risk_label}
                  size={210}
                  hint="Estimated churn probability from the saved pipeline."
                />
              </div>
              <div className="mt-2">
                <KeyValue label="Monthly charges" value={compactCurrency(selected.MonthlyCharges)} />
                <KeyValue label="Internet" value={selected.InternetService} />
                <KeyValue label="Tech support" value={selected.TechSupport} />
                <KeyValue label="Payment" value={selected.PaymentMethod} />
                <KeyValue label="Dataset label" value={selected.actual_churn ? 'Churned' : 'Stayed'} />
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <Link to={`/app/customers/${selected.customerID}`} className="btn-secondary px-3 text-[11px]">
                  Profile <ArrowUpRight className="h-3 w-3" />
                </Link>
                <Link to={`/app/simulator?customer=${selected.customerID}`} className="btn-primary px-3 text-[11px]">
                  What-if
                </Link>
              </div>
            </SectionCard>
          ) : (
            <SectionCard title="How to read the universe" subtitle="Same data, spatial metaphor.">
              <div className="space-y-3">
                {[
                  {
                    icon: Orbit,
                    title: 'Position is segment',
                    body: 'Each ring is a behavioural cluster learned with K-means on tenure, spend and service usage.',
                  },
                  {
                    icon: CircleDot,
                    title: 'Colour is estimated risk',
                    body: 'Sage is low, taupe is medium and clay is high. Hue comes from the model probability, not the observed label.',
                  },
                  {
                    icon: Maximize2,
                    title: 'Size is probability',
                    body: 'Larger spheres carry a higher estimated churn probability. High-risk spheres also glow softly.',
                  },
                  {
                    icon: Hand,
                    title: 'Explore freely',
                    body: 'Drag to orbit, scroll to zoom, and click a sphere. The view auto-rotates until you select a customer.',
                  },
                ].map((item) => {
                  const Icon = item.icon
                  return (
                    <div key={item.title} className="flex gap-3 rounded-2xl border border-espresso/[0.06] bg-ivory/50 p-3">
                      <span className="mt-0.5 rounded-xl border border-espresso/10 bg-cream p-1.5 text-mocha">
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <div>
                        <p className="text-[11px] font-semibold text-espresso">{item.title}</p>
                        <p className="mt-0.5 text-[10px] leading-relaxed text-muted">{item.body}</p>
                      </div>
                    </div>
                  )
                })}
              </div>
            </SectionCard>
          )}

          <SectionCard
            title="Segment lens"
            subtitle="Filter the sample by behavioural cluster."
            action={
              <button
                onClick={() => setSegmentFilter('all')}
                className="text-[10px] font-semibold text-mocha hover:text-espresso"
              >
                Clear
              </button>
            }
          >
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() => setSegmentFilter('all')}
                className={`rounded-full border px-2.5 py-1 text-[10px] font-medium transition ${
                  segmentFilter === 'all'
                    ? 'border-espresso bg-espresso text-cream'
                    : 'border-espresso/10 bg-ivory text-muted hover:text-espresso'
                }`}
              >
                All segments
              </button>
              {(segmentProfiles.length
                ? segmentProfiles.map((segment) => ({ id: String(segment.segment_id), name: segment.name }))
                : Array.from(new Set(customers.map((customer) => customer.segment_name ?? 'Unassigned'))).map(
                    (name) => ({ id: name, name }),
                  )
              ).map((segment) => (
                <button
                  key={segment.id}
                  onClick={() => setSegmentFilter(segment.name)}
                  className={`rounded-full border px-2.5 py-1 text-[10px] font-medium transition ${
                    segmentFilter === segment.name
                      ? 'border-espresso bg-espresso text-cream'
                      : 'border-espresso/10 bg-ivory text-muted hover:text-espresso'
                  }`}
                >
                  {segment.name}
                </button>
              ))}
            </div>
            <div className="mt-4 space-y-2">
              {(segments.data?.segments ?? []).slice(0, 5).map((segment) => (
                <button
                  key={segment.segment_id}
                  onClick={() => setSegmentFilter(segment.name)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-espresso/[0.06] bg-ivory/40 px-3 py-2 text-left transition hover:bg-beige/20"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[11px] font-semibold text-espresso">{segment.name}</span>
                    <span className="text-[9px] text-muted">
                      {number(segment.n)} customers · {segment.avg_tenure} mo
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="h-2 w-2 rounded-full" style={{ background: riskColor(segment.avg_probability >= 0.6 ? 'high' : segment.avg_probability >= 0.3 ? 'medium' : 'low') }} />
                    <span className="text-[10px] font-semibold text-espresso">{percent(segment.avg_probability)}</span>
                  </span>
                </button>
              ))}
            </div>
          </SectionCard>
        </div>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: '-60px' }}
        transition={{ duration: 0.5 }}
        className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2"
      >
        <Callout>
          <strong>A sample, not the whole book.</strong> The universe loads a stratified sample of up to 96 customers
          across risk bands so the scene stays responsive. Counts in the header describe the full scored book; the
          spheres describe the sample only.
        </Callout>
        <Callout tone="warning">
          <strong>Visual metaphor, real scores.</strong> Position and size are presentation choices. Churn
          probabilities are generated by the saved model for each real dataset profile and are not guarantees.
          <Link to="/app/model-health" className="ml-1 font-semibold underline decoration-mocha/30">
            Read the model card
          </Link>
        </Callout>
      </motion.div>
    </PageTransition>
  )
}

export type { Customer }
