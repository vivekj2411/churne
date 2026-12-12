import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  CircleHelp,
  Eraser,
  Fingerprint,
  Gauge as GaugeIcon,
  Lightbulb,
  Loader2,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  UserRound,
  Wand2,
} from 'lucide-react'
import { api } from '../lib/api'
import type {
  Customer,
  FeatureProfile,
  SimulationResponse,
  ShapFactor,
} from '../lib/api'
import { useApi } from '../hooks/useApi'
import { useToast } from '../components/ui/Toast'
import { CustomerSearch } from '../components/CustomerSearch'
import { PageHeader, PageTransition, SectionCard, Callout, Divider } from '../components/ui/Section'
import { RiskBadge } from '../components/ui/Badges'
import { RiskGauge, KeyValue } from '../components/ui/Gauge'
import { ErrorPanel, Skeleton } from '../components/ui/States'
import { currencyPrecise, number, percent, signedPercent } from '../lib/format'

const NUMERIC_FIELDS = ['tenure', 'MonthlyCharges', 'TotalCharges'] as const
const FIELD_ORDER = [
  'Contract',
  'InternetService',
  'PaymentMethod',
  'PaperlessBilling',
  'Partner',
  'Dependents',
  'PhoneService',
  'MultipleLines',
  'OnlineSecurity',
  'OnlineBackup',
  'DeviceProtection',
  'TechSupport',
  'StreamingTV',
  'StreamingMovies',
] as const

const SERVICE_FIELDS = [
  'OnlineSecurity',
  'OnlineBackup',
  'DeviceProtection',
  'TechSupport',
  'StreamingTV',
  'StreamingMovies',
] as const

function baseFromCustomer(customer: Customer, defaults: Record<string, string | number>): Record<string, string | number> {
  return {
    Partner: customer.Partner,
    Dependents: customer.Dependents,
    tenure: customer.tenure,
    PhoneService: customer.PhoneService,
    MultipleLines: customer.MultipleLines,
    InternetService: customer.InternetService,
    OnlineSecurity: customer.OnlineSecurity,
    OnlineBackup: customer.OnlineBackup,
    DeviceProtection: customer.DeviceProtection,
    TechSupport: customer.TechSupport,
    StreamingTV: customer.StreamingTV,
    StreamingMovies: customer.StreamingMovies,
    Contract: customer.Contract,
    PaperlessBilling: customer.PaperlessBilling,
    PaymentMethod: customer.PaymentMethod,
    MonthlyCharges: customer.MonthlyCharges,
    TotalCharges:
      customer.TotalCharges ?? Number(defaults.TotalCharges ?? customer.MonthlyCharges * Math.max(customer.tenure, 1)),
  }
}

function normalizeProfile(profile: FeatureProfile): Record<string, string | number> {
  return { ...profile.defaults }
}

function FactorList({ factors }: { factors: ShapFactor[] }) {
  const top = factors.slice(0, 6)
  const max = Math.max(...top.map((factor) => Math.abs(factor.shap)), 0.01)
  return (
    <div className="space-y-2.5">
      {top.map((factor) => (
        <div key={factor.key}>
          <div className="mb-1 flex items-baseline justify-between gap-3">
            <span className="truncate text-[11px] font-medium text-espresso">{factor.feature}</span>
            <span className={`font-mono text-[9px] font-semibold ${factor.shap >= 0 ? 'text-clay' : 'text-[#5F6B54]'}`}>
              {factor.shap >= 0 ? '+' : ''}
              {factor.shap.toFixed(3)}
            </span>
          </div>
          <div className="relative h-1.5 rounded-full bg-beige/35">
            <div className="absolute inset-y-0 left-1/2 w-px bg-espresso/20" />
            <div
              className="absolute top-0 h-1.5 rounded-full"
              style={{
                width: `${Math.max((Math.abs(factor.shap) / max) * 50, 0.7)}%`,
                left: factor.shap >= 0 ? '50%' : `${50 - Math.max((Math.abs(factor.shap) / max) * 50, 0.7)}%`,
                background: factor.shap >= 0 ? '#B46A4F' : '#7F8C72',
              }}
            />
          </div>
          <p className="mt-0.5 truncate text-[9px] text-muted">
            {factor.value} · {factor.direction} estimated risk
          </p>
        </div>
      ))}
    </div>
  )
}

export function Simulator() {
  const [params, setParams] = useSearchParams()
  const customerID = params.get('customer') ?? ''
  const { pushToast } = useToast()

  const profile = useApi(api.getFeatureProfile, [])
  const detail = useApi(
    () => (customerID ? api.getCustomer(customerID) : Promise.resolve(null)),
    [customerID],
  )
  const highRisk = useApi(
    () => api.getCustomers({ risk: 'high', sort: 'risk_desc', page_size: 6 }),
    [],
  )

  const [base, setBase] = useState<Record<string, string | number> | null>(null)
  const [current, setCurrent] = useState<Record<string, string | number> | null>(null)
  const [simulation, setSimulation] = useState<SimulationResponse | null>(null)
  const [simLoading, setSimLoading] = useState(false)
  const [simError, setSimError] = useState<string | null>(null)

  useEffect(() => {
    if (!profile.data) return
    if (customerID && detail.data) {
      const next = baseFromCustomer(detail.data.customer, profile.data.defaults)
      setBase(next)
      setCurrent(next)
      return
    }
    if (!customerID && !detail.loading) {
      const next = normalizeProfile(profile.data)
      setBase(next)
      setCurrent(next)
    }
  }, [profile.data, customerID, detail.data, detail.loading])

  useEffect(() => {
    if (!base || !current) return
    let active = true
    setSimLoading(true)
    setSimError(null)
    const timer = window.setTimeout(() => {
      api
        .simulate({ base, changes: current })
        .then((result) => {
          if (active) setSimulation(result)
        })
        .catch((err: unknown) => {
          if (active) setSimError(err instanceof Error ? err.message : 'Simulation failed')
        })
        .finally(() => {
          if (active) setSimLoading(false)
        })
    }, 260)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [base, current])

  const changedCount = simulation?.changed_attributes.length ?? 0

  const presetList = useMemo<Array<{ id: string; label: string; description: string; changes: Record<string, string | number> }>>(() => {
    const monthly = Number(base?.MonthlyCharges ?? 0)
    const tenure = Number(base?.tenure ?? 0)
    return [
      {
        id: 'contract',
        label: 'Move to a one-year contract',
        description: 'Contract type is one of the strongest associations in the model.',
        changes: { Contract: 'One year' },
      },
      {
        id: 'support',
        label: 'Add the support bundle',
        description: 'Enable security, backup, protection and tech support.',
        changes: {
          OnlineSecurity: 'Yes',
          OnlineBackup: 'Yes',
          DeviceProtection: 'Yes',
          TechSupport: 'Yes',
        },
      },
      {
        id: 'billing',
        label: 'Switch to automatic payment',
        description: 'Replace electronic check with bank transfer (automatic).',
        changes: { PaymentMethod: 'Bank transfer (automatic)' },
      },
      {
        id: 'price',
        label: 'Reduce monthly charges by 15%',
        description: 'A hypothetical right-sizing of the current package.',
        changes: { MonthlyCharges: Math.round(monthly * 0.85 * 100) / 100 },
      },
      {
        id: 'tenure',
        label: 'Add 12 months of tenure',
        description: 'A hypothetical “still here in a year” scenario.',
        changes: {
          tenure: Math.min(100, tenure + 12),
          TotalCharges: Math.round((Number(base?.TotalCharges ?? 0) + monthly * 12) * 100) / 100,
        },
      },
    ] as Array<{ id: string; label: string; description: string; changes: Record<string, string | number> }>
  }, [base])

  const applyPreset = (preset: { changes: Record<string, string | number> }) => {
    if (!base) return
    setCurrent({ ...base, ...preset.changes })
    pushToast('Scenario preset applied. The model will recalculate.', 'info')
  }

  const reset = () => {
    if (base) setCurrent({ ...base })
  }

  const loadCustomer = (customer: Customer) => {
    setParams({ customer: customer.customerID })
    pushToast(`Loaded ${customer.customerID} as the base profile.`, 'success')
  }

  if (profile.loading && !profile.data) {
    return (
      <PageTransition>
        <PageHeader eyebrow="What-if simulator" title="Test a lever before you pull it." />
        <div className="mt-6 grid grid-cols-1 gap-3 lg:grid-cols-12">
          <Skeleton className="h-[620px] rounded-3xl lg:col-span-7" />
          <Skeleton className="h-[620px] rounded-3xl lg:col-span-5" />
        </div>
      </PageTransition>
    )
  }

  if (profile.error || !profile.data) {
    return (
      <PageTransition>
        <PageHeader eyebrow="What-if simulator" title="Test a lever before you pull it." />
        <ErrorPanel
          message={profile.error ?? 'The feature profile is unavailable.'}
          onRetry={profile.refetch}
          className="mt-6"
        />
      </PageTransition>
    )
  }

  const featureProfile = profile.data
  const customer = detail.data?.customer ?? null
  const original = simulation?.original_probability ?? detail.data?.prediction.probability ?? 0
  const simulated = simulation?.simulated_probability ?? original
  const improved = simulated < original
  const unchanged = Math.abs(simulated - original) < 0.0005

  const renderControl = (field: string) => {
    if (!current) return null
    const value = current[field]
    const label = featureProfile.labels[field] ?? field

    if ((NUMERIC_FIELDS as readonly string[]).includes(field)) {
      const meta = featureProfile.numeric[field]
      const numericValue = Number(value ?? 0)
      const min = field === 'tenure' ? 0 : 0
      const max = meta?.max ?? (field === 'tenure' ? 100 : 10000)
      const step = field === 'tenure' ? 1 : 0.01
      return (
        <div key={field} className="rounded-xl border border-espresso/[0.07] bg-ivory/40 p-3">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor={`sim-${field}`} className="text-[11px] font-semibold text-espresso">
              {label}
            </label>
            <div className="flex items-center gap-1">
              <span className="text-[10px] text-muted">{field === 'tenure' ? 'months' : 'USD'}</span>
              <input
                id={`sim-${field}`}
                type="number"
                min={min}
                max={max}
                step={step}
                value={numericValue}
                onChange={(event) => {
                  const next = Number(event.target.value)
                  if (Number.isNaN(next)) return
                  setCurrent((state) => (state ? { ...state, [field]: next } : state))
                }}
                className="input w-24 px-2 py-1 text-right text-[11px]"
              />
            </div>
          </div>
          <input
            type="range"
            min={min}
            max={max}
            step={step}
            value={Math.min(Math.max(numericValue, min), max)}
            onChange={(event) =>
              setCurrent((state) => (state ? { ...state, [field]: Number(event.target.value) } : state))
            }
            className="mt-2.5 w-full accent-[#96745A]"
            aria-label={`${label} slider`}
          />
          <div className="flex justify-between text-[9px] text-muted">
            <span>{number(min)}</span>
            <span>median {meta ? (field === 'tenure' ? number(meta.median) : currencyPrecise(meta.median)) : '—'}</span>
            <span>{field === 'tenure' ? number(max) : currencyPrecise(max)}</span>
          </div>
        </div>
      )
    }

    const options = featureProfile.categorical[field]?.values ?? ['Yes', 'No']
    return (
      <label key={field} className="flex items-center justify-between gap-2 rounded-xl border border-espresso/[0.07] bg-ivory/40 px-3 py-2">
        <span className="text-[11px] font-medium text-espresso">{label}</span>
        <select
          value={String(value)}
          onChange={(event) =>
            setCurrent((state) => (state ? { ...state, [field]: event.target.value } : state))
          }
          className="input w-auto max-w-[190px] px-2 py-1 text-[11px]"
        >
          {options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </label>
    )
  }

  return (
    <PageTransition>
      <PageHeader
        eyebrow="What-if simulator"
        title="Test a lever before you pull it."
        description="Change the profile and the saved pipeline recalculates both the base and the hypothetical scenario. Every result is an estimate for a hypothetical customer, not a promise of retention."
        actions={
          <>
            {customerID && (
              <Link to={`/app/customers/${customerID}`} className="btn-secondary">
                <UserRound className="h-4 w-4" /> Original profile
              </Link>
            )}
            <button onClick={reset} disabled={!base || changedCount === 0} className="btn-primary">
              <RotateCcw className="h-4 w-4" /> Reset scenario
            </button>
          </>
        }
      />

      <div className="mt-6 grid grid-cols-1 gap-3 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-7">
          <SectionCard
            title="Base profile"
            subtitle={
              customer
                ? `${customer.customerID} · ${customer.segment_name ?? 'Unassigned segment'}`
                : 'A representative default profile assembled from dataset medians.'
            }
            action={
              customer ? (
                <RiskBadge band={customer.risk_band} label={customer.risk_label} />
              ) : (
                <span className="chip">Default profile</span>
              )
            }
          >
            {customerID && detail.data === null ? (
              <div className="flex items-center gap-2 py-6 text-xs text-muted">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading the customer profile…
              </div>
            ) : (
              <>
                <div className="rounded-2xl border border-espresso/[0.07] bg-cream p-3">
                  <p className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                    <Fingerprint className="h-3 w-3" /> Load a different customer
                  </p>
                  <CustomerSearch onSelect={loadCustomer} placeholder="Search a scored customer…" compact />
                  {!customerID && (highRisk.data?.items.length ?? 0) > 0 && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      <span className="text-[9px] uppercase tracking-[0.12em] text-muted">Or start from:</span>
                      {highRisk.data?.items.slice(0, 4).map((item) => (
                        <button
                          key={item.customerID}
                          onClick={() => loadCustomer(item)}
                          className="rounded-full border border-espresso/10 bg-ivory px-2 py-0.5 font-mono text-[9px] text-espresso transition hover:border-mocha/40 hover:bg-beige/30"
                        >
                          {item.customerID}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {customer && (
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div className="rounded-xl border border-espresso/[0.07] bg-ivory/50 px-3 py-2">
                      <p className="text-[9px] uppercase tracking-[0.12em] text-muted">Tenure</p>
                      <p className="mt-0.5 text-[11px] font-semibold text-espresso">{customer.tenure} months</p>
                    </div>
                    <div className="rounded-xl border border-espresso/[0.07] bg-ivory/50 px-3 py-2">
                      <p className="text-[9px] uppercase tracking-[0.12em] text-muted">Monthly</p>
                      <p className="mt-0.5 text-[11px] font-semibold text-espresso">
                        {currencyPrecise(customer.MonthlyCharges)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-espresso/[0.07] bg-ivory/50 px-3 py-2">
                      <p className="text-[9px] uppercase tracking-[0.12em] text-muted">Contract</p>
                      <p className="mt-0.5 truncate text-[11px] font-semibold text-espresso">{customer.Contract}</p>
                    </div>
                    <div className="rounded-xl border border-espresso/[0.07] bg-ivory/50 px-3 py-2">
                      <p className="text-[9px] uppercase tracking-[0.12em] text-muted">Observed</p>
                      <p className={`mt-0.5 text-[11px] font-semibold ${customer.actual_churn ? 'text-clay' : 'text-[#5F6B54]'}`}>
                        {customer.actual_churn ? 'Churned' : 'Stayed'}
                      </p>
                    </div>
                  </div>
                )}

                <Divider />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                    <SlidersHorizontal className="h-3 w-3" /> Scenario controls
                  </p>
                  <span className="text-[10px] text-muted">
                    {changedCount} changed attribute{changedCount === 1 ? '' : 's'}
                  </span>
                </div>

                <div className="mt-3 space-y-2">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {NUMERIC_FIELDS.map(renderControl)}
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {FIELD_ORDER.filter((field) => field === 'Contract' || field === 'InternetService' || field === 'PaymentMethod').map(renderControl)}
                  </div>
                  <div className="rounded-xl border border-espresso/[0.07] bg-ivory/30 p-2">
                    <p className="mb-2 px-1 text-[9px] font-semibold uppercase tracking-[0.14em] text-muted">
                      Services & account
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {FIELD_ORDER.filter(
                        (field) => field !== 'Contract' && field !== 'InternetService' && field !== 'PaymentMethod',
                      ).map(renderControl)}
                    </div>
                    {SERVICE_FIELDS.length > 0 && (
                      <p className="mt-2 px-1 text-[9px] leading-relaxed text-muted">
                        “No internet service” is a valid dataset value for internet-dependent services.
                      </p>
                    )}
                  </div>
                </div>
              </>
            )}
          </SectionCard>

          <SectionCard
            title="Scenario presets"
            subtitle="Starting points for a conversation — not recommended actions in themselves."
            action={<Lightbulb className="h-4 w-4 text-mocha" />}
          >
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {presetList.map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => applyPreset(preset)}
                  className="group rounded-2xl border border-espresso/[0.08] bg-ivory/50 p-3 text-left transition hover:border-mocha/35 hover:bg-beige/20"
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-espresso">{preset.label}</span>
                    <Wand2 className="h-3.5 w-3.5 text-mocha/70 transition group-hover:text-mocha" />
                  </span>
                  <span className="mt-1 block text-[9px] leading-relaxed text-muted">{preset.description}</span>
                </button>
              ))}
            </div>
            <Callout tone="warning" className="mt-3">
              Presets change inputs to the model only. They do not change the customer's real record, and a lower
              simulated probability does not prove that an intervention would retain the customer.
            </Callout>
          </SectionCard>
        </div>

        <div className="space-y-3 lg:col-span-5">
          <SectionCard
            title="Scenario result"
            subtitle="Live re-scoring by the saved pipeline."
            action={
              simLoading ? (
                <span className="flex items-center gap-1.5 text-[10px] text-muted">
                  <Loader2 className="h-3 w-3 animate-spin" /> scoring
                </span>
              ) : (
                <span className="chip">
                  <BadgeCheck className="h-3 w-3 text-sage" /> live model
                </span>
              )
            }
          >
            {simError ? (
              <Callout tone="warning">{simError}</Callout>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-2xl border border-espresso/[0.08] bg-ivory/50 px-3 py-3 text-center">
                    <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-muted">Base</p>
                    <p className="mt-1 font-serif text-[30px] leading-none text-espresso">{percent(original)}</p>
                    <p className="mt-1.5 text-[9px] text-muted">
                      {simulation?.original_risk_label ?? detail.data?.prediction.risk_label ?? '—'}
                    </p>
                  </div>
                  <div
                    className={`rounded-2xl border px-3 py-3 text-center ${
                      improved ? 'border-sage/30 bg-sage/[0.07]' : unchanged ? 'border-espresso/10 bg-ivory/50' : 'border-clay/25 bg-clay/[0.05]'
                    }`}
                  >
                    <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-muted">Scenario</p>
                    <p className="mt-1 font-serif text-[30px] leading-none text-espresso">{percent(simulated)}</p>
                    <p className="mt-1.5 text-[9px] text-muted">
                      {simulation?.simulated_risk_label ?? '—'}
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-center gap-2 rounded-xl border border-espresso/[0.07] bg-cream px-3 py-2">
                  {unchanged ? (
                    <span className="text-[11px] text-muted">No change from the base profile yet.</span>
                  ) : (
                    <>
                      <span className={`flex items-center gap-1 text-sm font-semibold ${improved ? 'text-[#5F6B54]' : 'text-clay'}`}>
                        {improved ? <ArrowDownRight className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
                        {signedPercent(simulation?.delta ?? 0, 2)}
                      </span>
                      <span className="text-[10px] text-muted">
                        {improved ? 'lower estimated churn risk' : 'higher estimated churn risk'}
                      </span>
                    </>
                  )}
                </div>

                <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="flex flex-col items-center rounded-2xl border border-espresso/[0.06] bg-ivory/30 p-2">
                    <RiskGauge
                      probability={original}
                      band={simulation?.original_risk_band ?? detail.data?.prediction.risk_band ?? 'low'}
                      label="Base profile"
                      size={180}
                    />
                  </div>
                  <div className="flex flex-col items-center rounded-2xl border border-espresso/[0.06] bg-ivory/30 p-2">
                    <RiskGauge
                      probability={simulated}
                      band={simulation?.simulated_risk_band ?? 'low'}
                      label="Scenario"
                      size={180}
                    />
                  </div>
                </div>

                <div className="mt-3 rounded-xl border border-espresso/[0.07] bg-ivory/40 px-3 py-2">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-muted">Decision threshold</span>
                    <span className="font-semibold text-espresso">
                      {(simulation?.threshold ?? detail.data?.prediction.threshold ?? 0).toFixed(2)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-beige">
                    <div
                      className="h-full rounded-full bg-mocha"
                      style={{ width: `${Math.min(Math.max((simulation?.threshold ?? 0) * 100, 0), 100)}%` }}
                    />
                  </div>
                  <p className="mt-2 text-[9px] leading-relaxed text-muted">
                    The model flags a customer when the estimated probability is at or above the threshold. The
                    threshold was tuned on out-of-fold predictions to favour recall.
                  </p>
                </div>
              </>
            )}
          </SectionCard>

          <SectionCard title="What moved" subtitle="Only attributes that differ from the base profile.">
            {simulation && simulation.changed_attributes.length > 0 ? (
              <div className="space-y-2">
                {simulation.changed_attributes.map((change) => (
                  <div
                    key={change.field}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-espresso/[0.07] bg-ivory/40 px-3 py-2"
                  >
                    <span className="text-[11px] font-medium text-espresso">{change.label}</span>
                    <span className="flex items-center gap-1.5 text-[10px]">
                      <span className="rounded bg-beige/40 px-1.5 py-0.5 text-muted">{String(change.from ?? '—')}</span>
                      <ArrowRight className="h-3 w-3 text-mocha" />
                      <span className="rounded bg-espresso px-1.5 py-0.5 font-semibold text-cream">{String(change.to)}</span>
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center gap-2 py-6 text-center">
                <GaugeIcon className="h-5 w-5 text-mocha/70" />
                <p className="text-xs font-medium text-espresso">The scenario matches the base profile</p>
                <p className="max-w-xs text-[10px] leading-relaxed text-muted">
                  Change a contract, service or charge on the left to see how the live model responds.
                </p>
              </div>
            )}
          </SectionCard>

          {simulation && simulation.top_factors.length > 0 && (
            <SectionCard
              title="Drivers in the scenario"
              subtitle="Grouped SHAP contributions for the simulated profile (log-odds)."
              action={<Sparkles className="h-4 w-4 text-mocha" />}
            >
              <FactorList factors={simulation.top_factors} />
            </SectionCard>
          )}

          <SectionCard title="Quick facts" contentClassName="p-0">
            <div className="px-5 py-2">
              <KeyValue label="Model version" value={<span className="font-mono">{simulation?.model_version ?? '—'}</span>} />
              <KeyValue
                label="Base probability"
                value={simulation ? percent(simulation.original_probability, 2) : '—'}
              />
              <KeyValue
                label="Scenario probability"
                value={simulation ? percent(simulation.simulated_probability, 2) : '—'}
              />
              <KeyValue
                label="Estimated delta"
                value={simulation ? signedPercent(simulation.delta, 2) : '—'}
              />
              <KeyValue
                label="Customers scored"
                value={number(featureProfile.customers)}
              />
            </div>
          </SectionCard>

          <div className="flex gap-2 rounded-2xl border border-espresso/[0.07] bg-cream/70 p-3">
            <CircleHelp className="mt-0.5 h-4 w-4 shrink-0 text-mocha" />
            <p className="text-[10px] leading-relaxed text-muted">
              {simulation?.disclaimer ??
                'This is a hypothetical model scenario. It is not a forecast, a causal estimate or a guarantee.'}
            </p>
          </div>

          <button
            onClick={() => {
              if (base) setCurrent({ ...base })
              setParams({})
              pushToast('Simulator reset to the default profile.', 'info')
            }}
            className="btn-secondary w-full"
          >
            <Eraser className="h-3.5 w-3.5" /> Clear customer & reset
          </button>
        </div>
      </div>
    </PageTransition>
  )
}
