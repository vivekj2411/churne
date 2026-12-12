import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowUpRight,
  BadgeCheck,
  ChevronRight,
  ClipboardList,
  Lightbulb,
  Search,
  SlidersHorizontal,
  Sparkles,
  Target,
  UserRound,
} from 'lucide-react'
import { api } from '../lib/api'
import type { Customer, Recommendation } from '../lib/api'
import { useApi } from '../hooks/useApi'
import { CustomerSearch } from '../components/CustomerSearch'
import { PageHeader, PageTransition, SectionCard, Callout } from '../components/ui/Section'
import { RiskBadge, PriorityBadge } from '../components/ui/Badges'
import { RiskGauge, KeyValue, ProbabilityBar } from '../components/ui/Gauge'
import { EmptyPanel, ErrorPanel, Skeleton } from '../components/ui/States'
import { currencyPrecise, percent } from '../lib/format'

const PRIORITY_ORDER: Array<'High' | 'Medium' | 'Low'> = ['High', 'Medium', 'Low']

function RecommendationCard({ item, index }: { item: Recommendation; index: number }) {
  return (
    <article className="rounded-2xl border border-espresso/[0.08] bg-cream p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-espresso/10 bg-ivory font-mono text-[9px] font-semibold text-mocha">
            {String(index + 1).padStart(2, '0')}
          </span>
          <div>
            <h3 className="text-[13px] font-semibold leading-snug text-espresso">{item.title}</h3>
            <p className="mt-0.5 text-[9px] uppercase tracking-[0.12em] text-muted">
              {item.category} · {item.id}
            </p>
          </div>
        </div>
        <PriorityBadge priority={item.priority} />
      </div>
      <p className="mt-3 text-[11px] leading-relaxed text-muted">{item.reason}</p>
      <div className="mt-3 rounded-xl border border-taupe/25 bg-taupe/[0.06] px-3 py-2">
        <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-[#6D5948]">
          <ChevronRight className="mt-0.5 h-3 w-3 shrink-0" />
          <span>
            <strong className="font-semibold">Suggested action.</strong> {item.action}
          </span>
        </p>
      </div>
      <p className="mt-2 flex items-center gap-1.5 text-[9px] text-muted/80">
        <BadgeCheck className="h-3 w-3 text-sage" />
        {item.evidence}
      </p>
    </article>
  )
}

export function Recommendations() {
  const [params, setParams] = useSearchParams()
  const queryCustomer = params.get('customer') ?? ''
  const [selectedID, setSelectedID] = useState(queryCustomer)

  const queue = useApi(
    () => api.getCustomers({ risk: 'high', sort: 'risk_desc', page_size: 10 }),
    [],
  )

  useEffect(() => {
    if (!selectedID && queue.data?.items.length) {
      setSelectedID(queue.data.items[0].customerID)
    }
  }, [queue.data, selectedID])

  useEffect(() => {
    if (queryCustomer) setSelectedID(queryCustomer)
  }, [queryCustomer])

  const detail = useApi(
    () => (selectedID ? api.getCustomer(selectedID) : Promise.resolve(null)),
    [selectedID],
  )

  const choose = (customer: Customer) => {
    setSelectedID(customer.customerID)
    setParams({ customer: customer.customerID })
  }

  const recommendations = detail.data?.recommendations
  const grouped = useMemo(() => {
    const items = recommendations?.recommendations ?? []
    return PRIORITY_ORDER.map((priority) => ({
      priority,
      items: items.filter((item) => item.priority === priority),
    })).filter((group) => group.items.length > 0)
  }, [recommendations])

  if (queue.loading && !queue.data) {
    return (
      <PageTransition>
        <PageHeader eyebrow="Retention recommendations" title="Turn a score into a next step." />
        <div className="mt-6 grid grid-cols-1 gap-3 lg:grid-cols-12">
          <Skeleton className="h-[560px] rounded-3xl lg:col-span-4" />
          <Skeleton className="h-[560px] rounded-3xl lg:col-span-8" />
        </div>
      </PageTransition>
    )
  }

  return (
    <PageTransition>
      <PageHeader
        eyebrow="Retention recommendations"
        title="Turn a score into a next step."
        description="Deterministic, auditable rules read the customer profile and SHAP associations. They prioritise a human conversation; they are not automated actions and they cannot guarantee retention."
        actions={
          selectedID ? (
            <>
              <Link to={`/app/customers/${selectedID}`} className="btn-secondary">
                <UserRound className="h-4 w-4" /> Full profile
              </Link>
              <Link to={`/app/simulator?customer=${selectedID}`} className="btn-primary">
                <SlidersHorizontal className="h-4 w-4" /> Test a scenario
              </Link>
            </>
          ) : undefined
        }
      />

      <div className="mt-6 grid grid-cols-1 gap-3 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-4">
          <SectionCard
            title="Find a customer"
            subtitle="Search any scored customer or pick from the high-risk queue."
            action={<Search className="h-4 w-4 text-mocha" />}
          >
            <CustomerSearch
              onSelect={(customer) => choose(customer)}
              placeholder="Search by customer ID or segment…"
              compact
            />
          </SectionCard>

          <SectionCard
            title="High-risk queue"
            subtitle="Sorted by estimated churn probability. Recommendations are generated on selection."
            action={
              <Link to="/app/customers?risk=high" className="text-[10px] font-semibold text-mocha hover:text-espresso">
                Full queue →
              </Link>
            }
            contentClassName="p-2"
          >
            {queue.error ? (
              <div className="p-2">
                <ErrorPanel message={queue.error} onRetry={queue.refetch} className="border-0 shadow-none" />
              </div>
            ) : queue.data?.items.length === 0 ? (
              <p className="px-3 py-6 text-center text-xs text-muted">No high-risk customers are currently scored.</p>
            ) : (
              <div className="max-h-[520px] space-y-1 overflow-y-auto">
                {queue.data?.items.map((customer) => (
                  <button
                    key={customer.customerID}
                    onClick={() => choose(customer)}
                    className={`w-full rounded-xl px-3 py-2.5 text-left transition ${
                      selectedID === customer.customerID
                        ? 'bg-espresso text-cream'
                        : 'hover:bg-beige/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`font-mono text-[10px] font-semibold ${selectedID === customer.customerID ? 'text-cream' : 'text-espresso'}`}>
                        {customer.customerID}
                      </span>
                      <span className={`text-[11px] font-semibold tabular-nums ${selectedID === customer.customerID ? 'text-cream' : 'text-espresso'}`}>
                        {percent(customer.predicted_probability)}
                      </span>
                    </div>
                    <p className={`mt-0.5 truncate text-[9px] ${selectedID === customer.customerID ? 'text-cream/65' : 'text-muted'}`}>
                      {customer.segment_name} · {customer.tenure} mo · {currencyPrecise(customer.MonthlyCharges)}/mo
                    </p>
                    <div className="mt-1.5">
                      <div className={`h-1 overflow-hidden rounded-full ${selectedID === customer.customerID ? 'bg-cream/20' : 'bg-beige/60'}`}>
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(customer.predicted_probability * 100, 100)}%`,
                            background: selectedID === customer.customerID ? '#FAF8F3' : '#B46A4F',
                          }}
                        />
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </SectionCard>

          <SectionCard title="Rule engine" subtitle="What generates these suggestions.">
            <ul className="space-y-2.5">
              {[
                'Profile rules: contract, tenure, payment method, monthly charges and support services.',
                'SHAP ordering: the strongest model associations are surfaced in the summary, not treated as causes.',
                'Priorities: High / Medium / Low are rule-defined and capped at five suggestions.',
                'No sensitive attributes: gender and senior-citizen status are never read by the rule engine.',
              ].map((item) => (
                <li key={item} className="flex gap-2 text-[10px] leading-relaxed text-muted">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-mocha" />
                  {item}
                </li>
              ))}
            </ul>
          </SectionCard>
        </div>

        <div className="space-y-3 lg:col-span-8">
          {detail.error ? (
            <ErrorPanel message={detail.error} onRetry={detail.refetch} />
          ) : detail.loading && !detail.data ? (
            <SectionCard>
              <div className="space-y-3">
                <Skeleton className="h-6 w-48" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
              </div>
            </SectionCard>
          ) : detail.data && recommendations ? (
            <>
              <div className="card overflow-hidden">
                <div className="grid grid-cols-1 gap-0 sm:grid-cols-[240px_1fr]">
                  <div className="border-b border-espresso/[0.06] bg-cream px-5 py-5 sm:border-b-0 sm:border-r">
                    <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-muted">Selected customer</p>
                    <p className="mt-1 font-mono text-sm font-semibold text-espresso">{detail.data.customer.customerID}</p>
                    <p className="mt-0.5 text-[10px] text-muted">{detail.data.customer.segment_name}</p>
                    <div className="mt-2 flex items-center gap-2">
                      <RiskBadge
                        band={detail.data.prediction.risk_band}
                        label={detail.data.prediction.risk_label}
                      />
                      <span className="text-[10px] text-muted">{percent(detail.data.prediction.probability)}</span>
                    </div>
                    <div className="mt-1">
                      <RiskGauge
                        probability={detail.data.prediction.probability}
                        band={detail.data.prediction.risk_band}
                        label={detail.data.prediction.risk_label}
                        size={190}
                      />
                    </div>
                  </div>
                  <div className="px-5 py-5">
                    <div className="flex items-start gap-2">
                      <span className="rounded-xl border border-espresso/10 bg-ivory p-2 text-mocha">
                        <ClipboardList className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-muted">Recommendation summary</p>
                        <p className="mt-1 text-[12px] leading-relaxed text-espresso">{recommendations.summary}</p>
                      </div>
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <div className="rounded-xl border border-espresso/[0.07] bg-ivory/50 px-3 py-2">
                        <p className="text-[9px] uppercase tracking-[0.12em] text-muted">Tenure</p>
                        <p className="mt-0.5 text-[11px] font-semibold text-espresso">
                          {detail.data.customer.tenure} mo
                        </p>
                      </div>
                      <div className="rounded-xl border border-espresso/[0.07] bg-ivory/50 px-3 py-2">
                        <p className="text-[9px] uppercase tracking-[0.12em] text-muted">Monthly</p>
                        <p className="mt-0.5 text-[11px] font-semibold text-espresso">
                          {currencyPrecise(detail.data.customer.MonthlyCharges)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-espresso/[0.07] bg-ivory/50 px-3 py-2">
                        <p className="text-[9px] uppercase tracking-[0.12em] text-muted">Contract</p>
                        <p className="mt-0.5 truncate text-[11px] font-semibold text-espresso">
                          {detail.data.customer.Contract}
                        </p>
                      </div>
                      <div className="rounded-xl border border-espresso/[0.07] bg-ivory/50 px-3 py-2">
                        <p className="text-[9px] uppercase tracking-[0.12em] text-muted">Support</p>
                        <p className="mt-0.5 text-[11px] font-semibold text-espresso">
                          {[detail.data.customer.OnlineSecurity, detail.data.customer.TechSupport].filter((v) => v === 'Yes').length}/2
                        </p>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Link to={`/app/customers/${detail.data.customer.customerID}`} className="btn-secondary px-3 py-1.5 text-[11px]">
                        Open profile <ArrowUpRight className="h-3 w-3" />
                      </Link>
                      <Link to={`/app/simulator?customer=${detail.data.customer.customerID}`} className="btn-ghost text-[11px]">
                        <Target className="h-3 w-3" /> Test a retention lever
                      </Link>
                    </div>
                  </div>
                </div>
              </div>

              <SectionCard
                title="Suggested sequence"
                subtitle="Ordered by rule priority. Each item is a conversation prompt, not an automated decision."
                action={<Lightbulb className="h-4 w-4 text-mocha" />}
              >
                {grouped.length === 0 ? (
                  <EmptyPanel
                    title="No rules triggered"
                    description="The rule engine did not find a specific retention pattern. Keep the customer in normal service and re-score later."
                    className="border-0 shadow-none"
                  />
                ) : (
                  <div className="space-y-4">
                    {grouped.map((group) => (
                      <div key={group.priority}>
                        <div className="mb-2 flex items-center gap-2">
                          <PriorityBadge priority={group.priority} />
                          <span className="text-[10px] text-muted">
                            {group.items.length} suggestion{group.items.length === 1 ? '' : 's'}
                          </span>
                          <span className="h-px flex-1 bg-espresso/[0.06]" />
                        </div>
                        <div className="grid grid-cols-1 gap-2.5">
                          {group.items.map((item, index) => (
                            <RecommendationCard key={item.id} item={item} index={index} />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <Callout tone="warning" className="mt-4">
                  {recommendations.disclaimer}
                </Callout>
              </SectionCard>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <SectionCard
                  title="Top model associations"
                  subtitle={recommendations.evidence_note}
                  action={<Sparkles className="h-4 w-4 text-mocha" />}
                >
                  <div className="space-y-2.5">
                    {(recommendations.top_factors ?? []).map((factor) => (
                      <div key={factor.key}>
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-[11px] font-medium text-espresso">{factor.feature}</span>
                          <span className={`font-mono text-[9px] font-semibold ${factor.shap >= 0 ? 'text-clay' : 'text-[#5F6B54]'}`}>
                            {factor.shap >= 0 ? '+' : ''}
                            {factor.shap.toFixed(3)}
                          </span>
                        </div>
                        <p className="text-[9px] text-muted">
                          {factor.value} · {factor.direction} risk
                        </p>
                      </div>
                    ))}
                  </div>
                </SectionCard>

                <SectionCard title="Profile at a glance">
                  <KeyValue label="Customer" value={<span className="font-mono">{detail.data.customer.customerID}</span>} />
                  <KeyValue label="Internet service" value={detail.data.customer.InternetService} />
                  <KeyValue label="Payment method" value={detail.data.customer.PaymentMethod} />
                  <KeyValue label="Paperless billing" value={detail.data.customer.PaperlessBilling} />
                  <KeyValue label="Observed label" value={detail.data.customer.actual_churn ? 'Churned' : 'Stayed'} />
                  <KeyValue label="Model version" value={detail.data.prediction.model_version} mono />
                </SectionCard>
              </div>
            </>
          ) : (
            <EmptyPanel
              title="Select a customer"
              description="Choose a customer from the high-risk queue or search the scored book to generate recommendations."
              icon={<Lightbulb className="h-5 w-5" />}
            />
          )}
        </div>
      </div>

      {selectedID && detail.data && (
        <div className="mt-3 rounded-2xl border border-espresso/[0.07] bg-cream/70 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[10px] text-muted">
              Estimated risk for {selectedID}: {percent(detail.data.prediction.probability)} · threshold{' '}
              {detail.data.prediction.threshold.toFixed(2)} · model {detail.data.prediction.model_version}
            </p>
            <div className="flex items-center gap-2">
              <span className="text-[9px] text-muted">Risk position</span>
              <div className="w-28">
                <ProbabilityBar value={detail.data.prediction.probability} showValue={false} />
              </div>
            </div>
          </div>
        </div>
      )}
    </PageTransition>
  )
}
