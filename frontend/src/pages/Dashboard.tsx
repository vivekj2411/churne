import { Link } from 'react-router-dom'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  ArrowRight,
  ArrowUpRight,
  Calculator,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingDown,
  Users,
  Wallet,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { useApi } from '../hooks/useApi'
import { PageHeader, PageTransition, SectionCard, Callout } from '../components/ui/Section'
import { StatCard, MiniBar, ProbabilityBar } from '../components/ui/Gauge'
import { RiskBadge } from '../components/ui/Badges'
import { RiskDonut } from '../components/charts/RiskDonut'
import { ChartTooltip } from '../components/charts/ChartTooltip'
import { ErrorPanel, Skeleton } from '../components/ui/States'
import { compactCurrency, currencyPrecise, number, percent } from '../lib/format'

export function Dashboard() {
  const { data, loading, error, refetch } = useApi(api.getDashboard, [])
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => setMounted(true), 80)
    return () => window.clearTimeout(timer)
  }, [])

  if (loading && !data) {
    return (
      <PageTransition>
        <PageHeader
          eyebrow="Workspace overview"
          title="The retention picture, now."
          description="Loading the scored customer book, model outputs and business metrics."
        />
        <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <Skeleton key={item} className="h-[130px] rounded-3xl" />
          ))}
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-12">
          <Skeleton className="h-[360px] rounded-3xl lg:col-span-5" />
          <Skeleton className="h-[360px] rounded-3xl lg:col-span-7" />
          <Skeleton className="h-[380px] rounded-3xl lg:col-span-7" />
          <Skeleton className="h-[380px] rounded-3xl lg:col-span-5" />
        </div>
      </PageTransition>
    )
  }

  if (error || !data) {
    return (
      <PageTransition>
        <PageHeader eyebrow="Workspace overview" title="The retention picture, now." />
        <ErrorPanel message={error ?? 'Dashboard data is unavailable.'} onRetry={refetch} className="mt-6" />
      </PageTransition>
    )
  }

  const totals = data.totals
  const test = data.model.test_metrics
  const risk = Object.fromEntries(data.risk_distribution.map((row) => [row.risk_band, row]))
  const high = risk.high
  const maxRiskRevenue = Math.max(...data.risk_distribution.map((row) => row.monthly_revenue), 1)
  const contractRows = ['Month-to-month', 'One year', 'Two year']
    .map((contract) => data.contracts.find((row) => row.contract === contract))
    .filter(Boolean)
    .map((row) => row!)
  const tenureData = data.tenure_bands.map((row) => ({
    band: row.band,
    churn: Number((row.churn_rate * 100).toFixed(1)),
    predicted: Number((row.avg_probability * 100).toFixed(1)),
    n: row.n,
  }))

  return (
    <PageTransition>
      <PageHeader
        eyebrow="Workspace overview"
        title="The retention picture, now."
        description="A model-scored view of the customer book: who is at risk, where the revenue exposure sits, and how the model is behaving. All figures are derived from model outputs and observed dataset labels."
        actions={
          <>
            <Link to="/app/model-health" className="btn-secondary">
              <ShieldCheck className="h-4 w-4" />
              Model health
            </Link>
            <Link to="/app/customers?risk=high" className="btn-primary">
              <Target className="h-4 w-4" />
              High-risk queue
            </Link>
          </>
        }
      />

      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Customers scored"
          value={number(totals.total_customers)}
          hint={`${number(data.dataset.train_rows)} train · ${number(data.dataset.test_rows)} held-out test`}
          icon={<Users className="h-4 w-4" />}
        />
        <StatCard
          label="Observed churn"
          value={percent(totals.observed_churn_rate)}
          hint={`${number(totals.churned_customers)} churned in the public dataset`}
          icon={<TrendingDown className="h-4 w-4" />}
        />
        <StatCard
          label="High-risk customers"
          value={number(high?.count ?? 0)}
          hint={`${percent(high?.share ?? 0)} of the book · estimated risk ≥ 60%`}
          icon={<Target className="h-4 w-4" />}
          tone="danger"
        />
        <StatCard
          label="Monthly exposure"
          value={compactCurrency(totals.weighted_monthly_exposure)}
          hint="Σ predicted probability × monthly charges. An estimate, not savings."
          icon={<Wallet className="h-4 w-4" />}
          tone="warm"
        />
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-12">
        <SectionCard
          title="Risk distribution"
          subtitle={`Risk bands are aligned to the tuned action cutoff: low <${percent(data.model.risk_bands.low.max)} · medium ${percent(data.model.risk_bands.medium.min)}–${percent(data.model.risk_bands.medium.max)} · high ≥${percent(data.model.risk_bands.high.min)}.`}
          className="lg:col-span-5"
          action={
            <Link to="/app/customers" className="text-[10px] font-semibold text-mocha hover:text-espresso">
              View all →
            </Link>
          }
        >
          <RiskDonut rows={data.risk_distribution} total={totals.total_customers} />
          <div className="mt-5 grid grid-cols-2 gap-2 border-t border-espresso/[0.06] pt-4">
            <div>
              <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-muted">Predicted churners</p>
              <p className="mt-1 font-serif text-lg text-espresso">{number(totals.predicted_churners)}</p>
              <p className="text-[9px] text-muted">at the tuned threshold</p>
            </div>
            <div>
              <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-muted">High-risk revenue</p>
              <p className="mt-1 font-serif text-lg text-espresso">
                {compactCurrency(high?.monthly_revenue ?? 0)}
              </p>
              <p className="text-[9px] text-muted">monthly charges, high-risk group</p>
            </div>
          </div>
        </SectionCard>

        <SectionCard
          title="Where the exposure sits"
          subtitle="Monthly charges associated with each risk band. Exposure is descriptive, not a forecast of lost revenue."
          className="lg:col-span-7"
          action={<span className="chip">{percent(totals.avg_probability)} avg risk</span>}
        >
          <div className="space-y-5">
            {data.risk_distribution
              .slice()
              .reverse()
              .map((row) => (
                <div key={row.risk_band}>
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <RiskBadge band={row.risk_band} />
                      <span className="text-[11px] text-muted">{number(row.count)} customers</span>
                    </div>
                    <span className="text-xs font-semibold text-espresso">{compactCurrency(row.monthly_revenue)}/mo</span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-beige/50">
                    <div
                      className="h-full rounded-full transition-all duration-700"
                      style={{
                        width: `${Math.max((row.monthly_revenue / maxRiskRevenue) * 100, 2)}%`,
                        background: { low: '#7F8C72', medium: '#C7AA8B', high: '#B46A4F' }[row.risk_band],
                      }}
                    />
                  </div>
                  <div className="mt-1 flex justify-between text-[9px] text-muted">
                    <span>Observed churn {percent(row.churn_rate)}</span>
                    <span>Avg probability {percent(row.avg_probability)}</span>
                  </div>
                </div>
              ))}
          </div>
          <Callout className="mt-5">
            Total monthly charges across the book: <strong>{currencyPrecise(totals.total_monthly_revenue)}</strong>.
            The weighted exposure above is a prioritisation aid, not an accounting measure.
          </Callout>
        </SectionCard>

        <SectionCard
          title="Churn by contract"
          subtitle="Observed churn rate on the left axis; predicted high-risk share is shown in the table below."
          className="lg:col-span-7"
          action={
            <span className="text-[10px] text-muted">
              n = {number(totals.total_customers)} records
            </span>
          }
        >
          <div className="h-[235px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={contractRows} barCategoryGap="28%" margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 5" stroke="#E8DDCE" vertical={false} />
                <XAxis dataKey="contract" tick={{ fill: '#7C6D60', fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fill: '#7C6D60', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(value) => `${value}%`}
                  domain={[0, 50]}
                />
                <Tooltip
                  content={<ChartTooltip formatter={(value: number) => `${Number(value).toFixed(1)}%`} />}
                  cursor={{ fill: 'rgba(232,221,206,0.28)' }}
                />
                <Bar dataKey="churn_rate" name="Observed churn" radius={[6, 6, 0, 0]} fill="#96745A" />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 overflow-hidden rounded-xl border border-espresso/[0.07]">
            <table className="w-full text-left text-[10px]">
              <thead className="bg-beige/20 text-muted">
                <tr>
                  <th className="px-3 py-2 font-semibold">Contract</th>
                  <th className="px-3 py-2 font-semibold">Customers</th>
                  <th className="px-3 py-2 font-semibold">Avg risk</th>
                  <th className="px-3 py-2 text-right font-semibold">High risk</th>
                </tr>
              </thead>
              <tbody>
                {contractRows.map((row) => (
                  <tr key={row.contract} className="border-t border-espresso/[0.05]">
                    <td className="px-3 py-2 font-medium text-espresso">{row.contract}</td>
                    <td className="px-3 py-2 text-muted">{number(row.n)}</td>
                    <td className="px-3 py-2 text-muted">{percent(row.avg_probability)}</td>
                    <td className="px-3 py-2 text-right text-muted">
                      {number(row.high_risk)} ({percent(row.high_risk / row.n)})
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>

        <SectionCard
          title="Model snapshot"
          subtitle="Held-out test performance. Full comparison and calibration live in model health."
          className="lg:col-span-5"
          action={
            <Link to="/app/model-health" className="text-[10px] font-semibold text-mocha hover:text-espresso">
              Details →
            </Link>
          }
        >
          <div className="rounded-2xl bg-espresso px-4 py-4 text-cream">
            <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-cream/55">Selected algorithm</p>
            <p className="mt-1 font-serif text-xl">{data.model.algorithm}</p>
            <p className="mt-0.5 text-[10px] text-cream/60">{data.model.name} · {data.model.version}</p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              {[
                { label: 'ROC-AUC', value: test.roc_auc?.toFixed(3) ?? '—' },
                { label: 'PR-AUC', value: test.pr_auc?.toFixed(3) ?? '—' },
                { label: 'Recall', value: percent(test.recall) },
                { label: 'F1', value: test.f1?.toFixed(3) ?? '—' },
              ].map((metric) => (
                <div key={metric.label} className="rounded-xl border border-cream/10 bg-cream/[0.06] px-3 py-2">
                  <p className="text-[9px] uppercase tracking-[0.12em] text-cream/50">{metric.label}</p>
                  <p className="mt-0.5 font-serif text-lg">{metric.value}</p>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-4">
            <div className="flex items-center justify-between text-[10px] text-muted">
              <span>Decision threshold</span>
              <span className="font-semibold text-espresso">{test.threshold?.toFixed(2)}</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-beige">
              <div className="h-full rounded-full bg-mocha" style={{ width: `${(test.threshold ?? 0) * 100}%` }} />
            </div>
            <p className="mt-3 text-[10px] leading-relaxed text-muted">
              {data.model.selection_note}
            </p>
          </div>
        </SectionCard>

        <SectionCard
          title="Behavioral segments"
          subtitle={data.segmentation.note}
          className="lg:col-span-7"
          action={
            <Link to="/app/universe" className="flex items-center gap-1 text-[10px] font-semibold text-mocha hover:text-espresso">
              <Sparkles className="h-3 w-3" /> 3D universe
            </Link>
          }
        >
          <div className="space-y-3">
            {data.segments.map((segment) => (
              <div key={segment.segment_id} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 rounded-xl border border-espresso/[0.06] bg-ivory/40 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-espresso">{segment.name}</p>
                  <p className="text-[9px] text-muted">
                    {number(segment.n)} customers · {segment.avg_tenure} mo avg tenure · {currencyPrecise(segment.avg_monthly)}/mo
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-semibold text-espresso">{percent(segment.avg_probability)}</p>
                  <p className="text-[9px] text-muted">avg risk</p>
                </div>
                <div className="col-span-2">
                  <MiniBar value={segment.avg_probability} color="#96745A" />
                </div>
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard
          title="Churn by tenure"
          subtitle="Observed churn rate and average predicted risk across tenure bands."
          className="lg:col-span-5"
        >
          <div className="h-[245px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={tenureData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="churnFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#96745A" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#96745A" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 5" stroke="#E8DDCE" vertical={false} />
                <XAxis dataKey="band" tick={{ fill: '#7C6D60', fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fill: '#7C6D60', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(value) => `${value}%`}
                  domain={[0, 55]}
                />
                <Tooltip
                  content={<ChartTooltip formatter={(value: number) => `${Number(value).toFixed(1)}%`} />}
                  cursor={{ stroke: '#C7AA8B', strokeDasharray: '3 3' }}
                />
                <Area
                  type="monotone"
                  dataKey="churn"
                  name="Observed churn"
                  stroke="#96745A"
                  fill="url(#churnFill)"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="predicted"
                  name="Avg predicted risk"
                  stroke="#C7AA8B"
                  fill="transparent"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-muted">
            The dashed line shows the model's average estimated risk; the solid line shows what actually happened
            in the dataset for those customers. Divergence is a useful monitoring signal.
          </p>
        </SectionCard>

        <SectionCard
          title="High-risk watchlist"
          subtitle="Highest estimated churn probabilities in the current customer book."
          className="lg:col-span-12"
          contentClassName="p-0"
          action={
            <Link to="/app/customers?risk=high" className="btn-ghost text-[11px]">
              Open full queue <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          }
        >
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead>
                <tr className="border-b border-espresso/[0.06] bg-ivory/60">
                  <th className="table-header px-5 py-3">Customer</th>
                  <th className="table-header px-4 py-3">Segment</th>
                  <th className="table-header px-4 py-3">Tenure</th>
                  <th className="table-header px-4 py-3">Monthly</th>
                  <th className="table-header px-4 py-3">Contract</th>
                  <th className="table-header px-4 py-3 w-[180px]">Estimated risk</th>
                  <th className="table-header px-5 py-3 text-right">Profile</th>
                </tr>
              </thead>
              <tbody>
                {data.top_risk.map((customer) => (
                  <tr key={customer.customerID} className="border-b border-espresso/[0.04] transition hover:bg-beige/15">
                    <td className="px-5 py-3">
                      <span className="font-mono text-[11px] font-semibold text-espresso">{customer.customerID}</span>
                      <span className="ml-2">
                        <RiskBadge band={customer.risk_band} label={customer.risk_label} dot={false} />
                      </span>
                    </td>
                    <td className="px-4 py-3 text-muted">{customer.segment_name}</td>
                    <td className="px-4 py-3 text-muted">{customer.tenure} mo</td>
                    <td className="px-4 py-3 text-muted">{currencyPrecise(customer.MonthlyCharges)}</td>
                    <td className="px-4 py-3 text-muted">{customer.Contract}</td>
                    <td className="px-4 py-3">
                      <ProbabilityBar value={customer.predicted_probability} />
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Link
                        to={`/app/customers/${customer.customerID}`}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-mocha hover:text-espresso"
                      >
                        Inspect <ArrowUpRight className="h-3 w-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="divide-y divide-espresso/[0.06] md:hidden">
            {data.top_risk.map((customer) => (
              <Link
                key={customer.customerID}
                to={`/app/customers/${customer.customerID}`}
                className="block px-4 py-3 transition hover:bg-beige/15"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-espresso">{customer.customerID}</span>
                  <RiskBadge band={customer.risk_band} label={customer.risk_label} dot={false} />
                </div>
                <p className="mt-1 text-[10px] text-muted">
                  {customer.segment_name} · {customer.tenure} mo · {currencyPrecise(customer.MonthlyCharges)}/mo
                </p>
                <div className="mt-2">
                  <ProbabilityBar value={customer.predicted_probability} />
                </div>
              </Link>
            ))}
          </div>
          {mounted && data.top_risk.length === 0 && (
            <p className="px-5 py-8 text-center text-xs text-muted">No customers are currently scored as high risk.</p>
          )}
        </SectionCard>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
        <Callout>
          <strong>What the numbers mean.</strong> Estimated probabilities come from the saved model. Observed churn
          rates come from the public dataset labels and are shown for context only. The model was not trained on
          these UI aggregates.
        </Callout>
        <Callout tone="warning">
          <strong>Decision support, not automation.</strong> Risk scores prioritise human review. They are not a
          guarantee of churn and should not be used as the sole basis for pricing or service decisions.
          <Link to="/app/roi" className="ml-1 inline-flex items-center gap-1 font-semibold underline decoration-mocha/30">
            Try the ROI planner <Calculator className="h-3 w-3" />
          </Link>
        </Callout>
      </div>
    </PageTransition>
  )
}
