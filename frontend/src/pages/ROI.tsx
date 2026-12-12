import { useEffect, useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Calculator,
  CircleDollarSign,
  Info,
  RotateCcw,
  ShieldCheck,
  Target,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react'
import { api } from '../lib/api'
import type { RoiResponse } from '../lib/api'
import { useApi } from '../hooks/useApi'
import { PageHeader, PageTransition, SectionCard, Callout } from '../components/ui/Section'
import { StatCard } from '../components/ui/Gauge'
import { ChartTooltip } from '../components/charts/ChartTooltip'
import { ErrorPanel, Skeleton } from '../components/ui/States'
import { compactCurrency, currency, currencyPrecise, number, percent } from '../lib/format'

type Assumptions = RoiResponse['assumptions']

const FIELD_META: Array<{
  key: keyof Assumptions
  label: string
  hint: string
  min: number
  max: number
  step: number
  format: (value: number) => string
}> = [
  {
    key: 'customers',
    label: 'Customers in the campaign',
    hint: 'The cohort you would actually contact.',
    min: 0,
    max: 2000,
    step: 1,
    format: (value) => number(value),
  },
  {
    key: 'monthly_revenue_per_customer',
    label: 'Monthly revenue per customer',
    hint: 'Use the cohort average or your own figure.',
    min: 0,
    max: 200,
    step: 0.5,
    format: (value) => currencyPrecise(value),
  },
  {
    key: 'churn_probability',
    label: 'Assumed churn probability',
    hint: 'A scenario assumption, not a model output.',
    min: 0,
    max: 1,
    step: 0.01,
    format: (value) => percent(value),
  },
  {
    key: 'campaign_cost_per_customer',
    label: 'Intervention cost per customer',
    hint: 'Offer, outreach and processing cost.',
    min: 0,
    max: 200,
    step: 0.5,
    format: (value) => currencyPrecise(value),
  },
  {
    key: 'expected_retention_rate',
    label: 'Expected retention rate',
    hint: 'Of at-risk customers, the share the campaign keeps.',
    min: 0,
    max: 1,
    step: 0.01,
    format: (value) => percent(value),
  },
  {
    key: 'clv_months',
    label: 'Value horizon (months)',
    hint: 'How long retained revenue is counted.',
    min: 0,
    max: 120,
    step: 1,
    format: (value) => `${number(value)} mo`,
  },
]

function sensitivity(
  assumptions: Assumptions,
  retention: number,
  campaignCost: number,
): { net: number; roi: number | null } {
  const atRisk = assumptions.customers * assumptions.churn_probability
  const retained = atRisk * retention
  const retainedValue = retained * assumptions.monthly_revenue_per_customer * assumptions.clv_months
  const cost = assumptions.customers * campaignCost
  const net = retainedValue - cost
  return { net, roi: cost > 0 ? net / cost : null }
}

export function ROI() {
  const cohort = useApi(api.getRoiCohort, [])
  const [assumptions, setAssumptions] = useState<Assumptions | null>(null)

  useEffect(() => {
    if (cohort.data && !assumptions) {
      setAssumptions(cohort.data.suggested_assumptions)
    }
  }, [cohort.data, assumptions])

  const roi = useApi<RoiResponse | null>(
    () => (assumptions ? api.postRoi(assumptions) : Promise.resolve(null)),
    [assumptions],
  )

  const sensitivityRows = useMemo(() => {
    if (!assumptions) return []
    const retentions = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6]
    const costs = [10, 15, 20, 25, 30]
    return retentions.map((retention) => ({
      retention,
      cells: costs.map((cost) => ({
        cost,
        ...sensitivity(assumptions, retention, cost),
      })),
    }))
  }, [assumptions])

  const update = (key: keyof Assumptions, value: number) => {
    setAssumptions((current) => (current ? { ...current, [key]: value } : current))
  }

  if (cohort.loading && !cohort.data) {
    return (
      <PageTransition>
        <PageHeader eyebrow="Retention ROI" title="Cost the decision, openly." />
        <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <Skeleton key={item} className="h-[130px] rounded-3xl" />
          ))}
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-12">
          <Skeleton className="h-[520px] rounded-3xl lg:col-span-5" />
          <Skeleton className="h-[520px] rounded-3xl lg:col-span-7" />
        </div>
      </PageTransition>
    )
  }

  if (cohort.error || !cohort.data) {
    return (
      <PageTransition>
        <PageHeader eyebrow="Retention ROI" title="Cost the decision, openly." />
        <ErrorPanel
          message={cohort.error ?? 'The ROI cohort is unavailable.'}
          onRetry={cohort.refetch}
          className="mt-6"
        />
      </PageTransition>
    )
  }

  const cohortData = cohort.data
  const result = roi.data

  return (
    <PageTransition>
      <PageHeader
        eyebrow="Retention ROI"
        title="Cost the decision, openly."
        description="A transparent what-if calculator. Every assumption is editable and echoed back by the API; the arithmetic is simple, auditable and explicitly hypothetical. No savings figure is presented as measured."
        actions={
          <button
            onClick={() => setAssumptions(cohortData.suggested_assumptions)}
            className="btn-secondary"
          >
            <RotateCcw className="h-4 w-4" /> Reset to cohort
          </button>
        }
      />

      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="High-risk cohort"
          value={number(cohortData.high_risk_customers)}
          hint={`${percent(cohortData.average_probability_high_risk)} avg estimated risk`}
          icon={<Users className="h-4 w-4" />}
        />
        <StatCard
          label="Monthly revenue at risk"
          value={compactCurrency(cohortData.high_risk_monthly_revenue)}
          hint="Sum of monthly charges in the high-risk band"
          icon={<Wallet className="h-4 w-4" />}
          tone="warm"
        />
        <StatCard
          label="Model-weighted exposure"
          value={compactCurrency(cohortData.model_weighted_monthly_exposure)}
          hint="Σ probability × monthly charges across the book"
          icon={<Target className="h-4 w-4" />}
        />
        <StatCard
          label="Scenario net benefit"
          value={result ? compactCurrency(result.net_benefit) : '—'}
          hint="Retained value minus intervention cost"
          icon={<TrendingUp className="h-4 w-4" />}
          tone={result && result.net_benefit < 0 ? 'danger' : 'warm'}
        />
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-5">
          <SectionCard
            title="Scenario assumptions"
            subtitle="Start from the high-risk cohort, then change any assumption. The API recomputes the arithmetic."
            action={<Calculator className="h-4 w-4 text-mocha" />}
          >
            {assumptions ? (
              <div className="space-y-4">
                {FIELD_META.map((field) => {
                  const value = Number(assumptions[field.key])
                  return (
                    <div key={field.key}>
                      <div className="flex items-center justify-between gap-3">
                        <label htmlFor={`roi-${field.key}`} className="text-[11px] font-semibold text-espresso">
                          {field.label}
                        </label>
                        <input
                          id={`roi-${field.key}`}
                          type="number"
                          min={field.min}
                          max={field.max}
                          step={field.step}
                          value={value}
                          onChange={(event) => {
                            const next = Number(event.target.value)
                            if (!Number.isNaN(next)) update(field.key, next)
                          }}
                          className="input w-28 px-2 py-1 text-right text-[11px]"
                        />
                      </div>
                      <input
                        type="range"
                        min={field.min}
                        max={field.max}
                        step={field.step === 1 ? 1 : field.step}
                        value={Math.min(Math.max(value, field.min), field.max)}
                        onChange={(event) => update(field.key, Number(event.target.value))}
                        className="mt-2 w-full accent-[#96745A]"
                        aria-label={`${field.label} slider`}
                      />
                      <div className="flex items-center justify-between text-[9px] text-muted">
                        <span>{field.hint}</span>
                        <span className="font-medium text-espresso/70">{field.format(value)}</span>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <Skeleton className="h-72 w-full" />
            )}
            <Callout className="mt-4">
              These are your assumptions. The churn probability is not read from the model here; use the cohort
              average as a starting point, not a forecast.
            </Callout>
          </SectionCard>

          <SectionCard title="Cohort context" subtitle={cohortData.note}>
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: 'Avg monthly charges', value: currencyPrecise(cohortData.average_monthly_charges_high_risk) },
                { label: 'Avg risk', value: percent(cohortData.average_probability_high_risk) },
                { label: 'High-risk monthly', value: compactCurrency(cohortData.high_risk_monthly_revenue) },
                { label: 'Weighted exposure', value: compactCurrency(cohortData.model_weighted_monthly_exposure) },
              ].map((item) => (
                <div key={item.label} className="rounded-xl border border-espresso/[0.07] bg-ivory/50 px-3 py-2">
                  <p className="text-[9px] uppercase tracking-[0.12em] text-muted">{item.label}</p>
                  <p className="mt-0.5 font-serif text-base text-espresso">{item.value}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[10px] leading-relaxed text-muted">
              Cohort figures describe the current customer snapshot. They are not a measured campaign outcome and do
              not establish that any intervention will retain a customer.
            </p>
          </SectionCard>
        </div>

        <div className="space-y-3 lg:col-span-7">
          <SectionCard
            title="Scenario economics"
            subtitle="All figures are hypothetical and driven by the assumptions on the left."
            action={
              result ? (
                <span className="chip">
                  <CircleDollarSign className="h-3 w-3 text-mocha" /> API-calculated
                </span>
              ) : undefined
            }
          >
            {roi.error ? (
              <Callout tone="warning">{roi.error}</Callout>
            ) : !result ? (
              <Skeleton className="h-72 w-full" />
            ) : (
              <>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {[
                    {
                      label: 'At-risk customers',
                      value: number(Math.round(result.at_risk_customers)),
                      hint: 'customers × assumed churn probability',
                    },
                    {
                      label: 'Revenue at risk',
                      value: currency(result.revenue_at_risk),
                      hint: `monthly revenue at risk × ${number(result.assumptions.clv_months)} months`,
                    },
                    {
                      label: 'Intervention cost',
                      value: currency(result.intervention_cost),
                      hint: 'customers × cost per customer',
                    },
                    {
                      label: 'Retained customers',
                      value: number(Math.round(result.retained_customers)),
                      hint: 'at-risk × expected retention rate',
                    },
                    {
                      label: 'Retained value',
                      value: currency(result.retained_value),
                      hint: 'retained customers × revenue × horizon',
                    },
                    {
                      label: 'Net benefit',
                      value: currency(result.net_benefit),
                      hint: 'retained value − intervention cost',
                      tone: result.net_benefit < 0 ? 'text-clay' : 'text-[#5F6B54]',
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-2xl border border-espresso/[0.07] bg-ivory/40 px-4 py-3"
                    >
                      <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-muted">{item.label}</p>
                      <p className={`mt-1 font-serif text-xl ${'tone' in item && item.tone ? item.tone : 'text-espresso'}`}>
                        {item.value}
                      </p>
                      <p className="mt-0.5 text-[9px] text-muted">{item.hint}</p>
                    </div>
                  ))}
                </div>

                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div className="rounded-xl border border-espresso/[0.07] bg-cream px-3 py-2">
                    <p className="text-[9px] uppercase tracking-[0.12em] text-muted">ROI ratio</p>
                    <p className="mt-0.5 font-serif text-lg text-espresso">
                      {result.roi_ratio !== null ? `${result.roi_ratio.toFixed(2)}×` : '—'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-espresso/[0.07] bg-cream px-3 py-2">
                    <p className="text-[9px] uppercase tracking-[0.12em] text-muted">Break-even retention</p>
                    <p className="mt-0.5 font-serif text-lg text-espresso">{result.break_even_display}</p>
                  </div>
                  <div className="rounded-xl border border-espresso/[0.07] bg-cream px-3 py-2">
                    <p className="text-[9px] uppercase tracking-[0.12em] text-muted">Payback</p>
                    <p className="mt-0.5 font-serif text-lg text-espresso">
                      {result.payback_months !== null ? `${result.payback_months.toFixed(1)} mo` : '—'}
                    </p>
                  </div>
                </div>

                <div className="mt-4 h-[220px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={[
                        { label: 'Revenue at risk', value: result.revenue_at_risk },
                        { label: 'Retained value', value: result.retained_value },
                        { label: 'Intervention cost', value: result.intervention_cost },
                        { label: 'Net benefit', value: result.net_benefit },
                      ]}
                      margin={{ top: 8, right: 8, left: -8, bottom: 0 }}
                      barCategoryGap="32%"
                    >
                      <CartesianGrid strokeDasharray="3 5" stroke="#E8DDCE" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: '#7C6D60', fontSize: 9 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fill: '#7C6D60', fontSize: 9 }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(value) => compactCurrency(Number(value))}
                      />
                      <Tooltip
                        content={<ChartTooltip formatter={(value: number) => currency(Number(value))} />}
                        cursor={{ fill: 'rgba(232,221,206,0.28)' }}
                      />
                      <Bar
                        dataKey="value"
                        name="USD"
                        radius={[6, 6, 0, 0]}
                        fill="#96745A"
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <Callout tone="warning" className="mt-3">
                  {result.disclaimer}
                </Callout>
              </>
            )}
          </SectionCard>

          <SectionCard
            title="Sensitivity grid"
            subtitle="Net benefit under different retention and per-customer cost assumptions, holding everything else fixed."
            action={<span className="chip py-1 text-[9px]">same arithmetic</span>}
          >
            {assumptions ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-[10px]">
                  <thead>
                    <tr>
                      <th className="px-2 py-2 text-muted">Retention ↓ / cost →</th>
                      {[10, 15, 20, 25, 30].map((cost) => (
                        <th key={cost} className="px-2 py-2 text-right text-muted">
                          ${cost}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sensitivityRows.map((row) => (
                      <tr key={row.retention} className="border-t border-espresso/[0.05]">
                        <td className="px-2 py-2 font-semibold text-espresso">{percent(row.retention, 0)}</td>
                        {row.cells.map((cell) => (
                          <td
                            key={cell.cost}
                            className={`px-2 py-2 text-right tabular-nums ${
                              cell.net >= 0 ? 'text-[#5F6B54]' : 'text-clay'
                            }`}
                          >
                            {compactCurrency(cell.net)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Skeleton className="h-40 w-full" />
            )}
            <p className="mt-3 text-[9px] leading-relaxed text-muted">
              Green cells are positive net benefit under these assumptions; clay cells are negative. This grid is an
              illustration of sensitivity, not a set of forecasts.
            </p>
          </SectionCard>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
        <Callout>
          <span className="flex items-start gap-2">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              <strong>How the arithmetic works.</strong> Revenue at risk = customers × churn probability × monthly
              revenue × horizon. Retained value applies the expected retention rate. Net benefit subtracts the
              campaign cost. Nothing is compounded and no measured uplift is assumed.
            </span>
          </span>
        </Callout>
        <Callout tone="success">
          <span className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              <strong>Use it as a conversation aid.</strong> The model estimates risk; the business chooses the
              campaign, the offer and the retention assumption. Human review remains required.
            </span>
          </span>
        </Callout>
      </div>
    </PageTransition>
  )
}
