import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock3,
  History,
  Lightbulb,
  MessageSquarePlus,
  ShieldAlert,
  SlidersHorizontal,
  UserRound,
} from 'lucide-react'
import { api } from '../lib/api'
import type { ShapFactor } from '../lib/api'
import { useApi } from '../hooks/useApi'
import { useToast } from '../components/ui/Toast'
import { PageTransition, SectionCard, Callout, Divider } from '../components/ui/Section'
import { RiskBadge, PriorityBadge } from '../components/ui/Badges'
import { RiskGauge, KeyValue } from '../components/ui/Gauge'
import { ErrorPanel, Skeleton } from '../components/ui/States'
import { currencyPrecise, formatDate, formatDateTime, percent } from '../lib/format'

function ShapBars({ factors }: { factors: ShapFactor[] }) {
  const top = factors.slice(0, 9)
  const max = Math.max(...top.map((factor) => Math.abs(factor.shap)), 0.01)
  return (
    <div className="space-y-2.5">
      {top.map((factor) => {
        const width = (Math.abs(factor.shap) / max) * 50
        const positive = factor.shap >= 0
        return (
          <div key={factor.key} className="group">
            <div className="mb-1 flex items-baseline justify-between gap-3">
              <div className="flex min-w-0 items-baseline gap-2">
                <span className="truncate text-[11px] font-medium text-espresso">{factor.feature}</span>
                <span className="truncate text-[9px] text-muted">{factor.value}</span>
              </div>
              <span
                className={`shrink-0 font-mono text-[9px] font-semibold ${
                  positive ? 'text-clay' : 'text-[#5F6B54]'
                }`}
              >
                {positive ? '+' : ''}
                {factor.shap.toFixed(3)}
              </span>
            </div>
            <div className="relative h-2 rounded-full bg-beige/35">
              <div className="absolute inset-y-0 left-1/2 w-px bg-espresso/20" />
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${Math.max(width, 0.7)}%` }}
                transition={{ duration: 0.7, ease: 'easeOut' }}
                className="absolute top-0 h-2 rounded-full"
                style={{
                  background: positive ? '#B46A4F' : '#7F8C72',
                  left: positive ? '50%' : `${50 - Math.max(width, 0.7)}%`,
                }}
              />
            </div>
          </div>
        )
      })}
      <div className="flex justify-between border-t border-espresso/[0.06] pt-2 text-[9px] text-muted">
        <span className="flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-[#7F8C72]" /> lowers model risk
        </span>
        <span className="flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-clay" /> raises model risk
        </span>
      </div>
    </div>
  )
}

export function CustomerProfile() {
  const { customerId = '' } = useParams()
  const navigate = useNavigate()
  const { pushToast } = useToast()
  const { data, loading, error, refetch } = useApi(() => api.getCustomer(customerId), [customerId])
  const feedback = useApi(() => api.getCustomerFeedback(customerId), [customerId])
  const [outcome, setOutcome] = useState<boolean | null>(null)
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (feedback.data?.feedback) {
      setOutcome(feedback.data.feedback.observed_churn)
      setNotes(feedback.data.feedback.notes ?? '')
    }
  }, [feedback.data])

  if (loading && !data) {
    return (
      <PageTransition>
        <div className="flex items-center gap-3">
          <Skeleton className="h-9 w-9 rounded-full" />
          <Skeleton className="h-8 w-56" />
        </div>
        <div className="mt-6 grid grid-cols-1 gap-3 lg:grid-cols-12">
          <Skeleton className="h-[430px] rounded-3xl lg:col-span-4" />
          <Skeleton className="h-[430px] rounded-3xl lg:col-span-8" />
        </div>
      </PageTransition>
    )
  }

  if (error || !data) {
    return (
      <PageTransition>
        <PageHeaderFallback />
        <ErrorPanel message={error ?? 'Customer not found'} onRetry={refetch} className="mt-6" />
      </PageTransition>
    )
  }

  const { customer, prediction, explanation, recommendations } = data
  const topFactors = explanation.factors.slice(0, 3)
  const driverText = topFactors
    .map((factor) => `${factor.feature.toLowerCase()} (${factor.value}, ${factor.direction} risk)`)
    .join(', ')
  const feedbackRecord = feedback.data?.feedback ?? null

  const submitFeedback = async () => {
    if (outcome === null) {
      pushToast('Choose whether the customer churned or stayed.', 'error')
      return
    }
    setSaving(true)
    try {
      await api.submitFeedback({ customerID: customer.customerID, observed_churn: outcome, notes: notes.trim() || undefined })
      pushToast('Outcome saved to the separate feedback ledger. The model was not retrained.', 'success')
      feedback.refetch()
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not save feedback', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <PageTransition>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate(-1)} className="rounded-full border border-espresso/10 bg-cream p-2 text-muted transition hover:text-espresso">
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <p className="eyebrow">Customer profile</p>
            <h1 className="mt-1 font-mono text-[22px] font-semibold tracking-tight text-espresso">
              {customer.customerID}
            </h1>
          </div>
          <div className="text-right">
            <RiskBadge band={prediction.risk_band} label={prediction.risk_label} />
            <p className="mt-1 text-[9px] text-muted">Action cutoff {percent(prediction.threshold)}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to={`/app/recommendations?customer=${customer.customerID}`} className="btn-secondary">
            <Lightbulb className="h-4 w-4" /> Recommendations
          </Link>
          <Link to={`/app/simulator?customer=${customer.customerID}`} className="btn-primary">
            <SlidersHorizontal className="h-4 w-4" /> Run a what-if
          </Link>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-3 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-4">
          <SectionCard title="Customer overview" subtitle={customer.segment_name ?? 'Unsegmented'}>
            <div className="flex items-center gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-beige/60 font-serif text-lg text-mocha">
                {customer.customerID.slice(0, 2)}
              </span>
              <div>
                <p className="text-xs font-semibold text-espresso">{customer.segment_name}</p>
                <p className="text-[10px] text-muted">
                  {customer.gender} · {customer.SeniorCitizen ? 'Senior' : 'Non-senior'} · {customer.Partner === 'Yes' ? 'Has partner' : 'Single'}
                </p>
              </div>
            </div>
            <div className="mt-4">
              <KeyValue label="Tenure" value={`${customer.tenure} months`} />
              <KeyValue label="Monthly charges" value={currencyPrecise(customer.MonthlyCharges)} />
              <KeyValue label="Total charges" value={customer.TotalCharges !== null ? currencyPrecise(customer.TotalCharges) : 'Missing · imputed'} />
              <KeyValue label="Contract" value={customer.Contract} />
              <KeyValue label="Internet service" value={customer.InternetService} />
              <KeyValue label="Payment method" value={customer.PaymentMethod} />
              <KeyValue label="Paperless billing" value={customer.PaperlessBilling} />
              <KeyValue label="Dependents" value={customer.Dependents} />
            </div>
            <Divider />
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">Services</p>
            <div className="flex flex-wrap gap-1.5">
              {[
                ['Phone', customer.PhoneService],
                ['Multiple lines', customer.MultipleLines],
                ['Security', customer.OnlineSecurity],
                ['Backup', customer.OnlineBackup],
                ['Protection', customer.DeviceProtection],
                ['Tech support', customer.TechSupport],
                ['Streaming TV', customer.StreamingTV],
                ['Movies', customer.StreamingMovies],
              ].map(([label, value]) => (
                <span
                  key={label}
                  className={`rounded-full border px-2 py-0.5 text-[9px] ${
                    value === 'Yes'
                      ? 'border-sage/30 bg-sage/10 text-[#5F6B54]'
                      : 'border-espresso/10 bg-ivory text-muted'
                  }`}
                >
                  {label}: {value}
                </span>
              ))}
            </div>
          </SectionCard>

          <SectionCard title="Dataset label" subtitle="Historical outcome, not a model input.">
            <div
              className={`flex items-center gap-3 rounded-2xl border px-4 py-3 ${
                customer.actual_churn
                  ? 'border-clay/20 bg-clay/[0.05]'
                  : 'border-sage/20 bg-sage/[0.05]'
              }`}
            >
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-full ${
                  customer.actual_churn ? 'bg-clay/15 text-clay' : 'bg-sage/15 text-[#5F6B54]'
                }`}
              >
                {customer.actual_churn ? <ShieldAlert className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
              </span>
              <div>
                <p className="text-xs font-semibold text-espresso">
                  {customer.actual_churn ? 'Churned in the dataset' : 'Stayed in the dataset'}
                </p>
                <p className="text-[10px] text-muted">
                  Split: {customer.split} · never used to compute this profile's prediction.
                </p>
              </div>
            </div>
            <p className="mt-3 text-[10px] leading-relaxed text-muted">
              Gender and senior-citizen status are displayed for transparency but excluded from model inputs.
              They are used only in post-hoc fairness auditing.
            </p>
          </SectionCard>

          <SectionCard
            title="Record an observed outcome"
            subtitle="Stored in the feedback ledger, separate from training labels."
            action={<History className="h-4 w-4 text-mocha" />}
          >
            {feedbackRecord ? (
              <div className="rounded-xl border border-sage/20 bg-sage/[0.05] p-3">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#4C5744]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Outcome recorded: {feedbackRecord.observed_churn ? 'churned' : 'stayed'}
                </p>
                <p className="mt-1 text-[9px] leading-relaxed text-muted">
                  Prediction at record time: {percent(feedbackRecord.prediction_probability)} ·{' '}
                  {formatDateTime(feedbackRecord.updated_at)} · model {feedbackRecord.model_version}
                </p>
                {feedbackRecord.notes && <p className="mt-2 text-[10px] text-muted">“{feedbackRecord.notes}”</p>}
                <button
                  onClick={() => {
                    setOutcome(feedbackRecord.observed_churn)
                    setNotes(feedbackRecord.notes ?? '')
                  }}
                  className="mt-2 text-[10px] font-semibold text-mocha underline decoration-mocha/30"
                >
                  Edit this record
                </button>
              </div>
            ) : null}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                onClick={() => setOutcome(true)}
                className={`rounded-xl border px-3 py-2.5 text-left transition ${
                  outcome === true
                    ? 'border-clay/40 bg-clay/[0.07]'
                    : 'border-espresso/10 bg-ivory/60 hover:bg-beige/20'
                }`}
              >
                <span className="block text-[11px] font-semibold text-clay">Churned</span>
                <span className="text-[9px] text-muted">Left subsequently</span>
              </button>
              <button
                onClick={() => setOutcome(false)}
                className={`rounded-xl border px-3 py-2.5 text-left transition ${
                  outcome === false
                    ? 'border-sage/40 bg-sage/[0.07]'
                    : 'border-espresso/10 bg-ivory/60 hover:bg-beige/20'
                }`}
              >
                <span className="block text-[11px] font-semibold text-[#5F6B54]">Stayed</span>
                <span className="text-[9px] text-muted">Remained a customer</span>
              </button>
            </div>
            <textarea
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Optional notes for the demo reviewer…"
              maxLength={500}
              className="input mt-2 min-h-[70px] resize-y text-[11px]"
            />
            <button onClick={submitFeedback} disabled={saving || outcome === null} className="btn-primary mt-2 w-full">
              <MessageSquarePlus className="h-3.5 w-3.5" />
              {saving ? 'Saving…' : feedbackRecord ? 'Update outcome' : 'Save outcome'}
            </button>
            <p className="mt-2 text-[9px] leading-relaxed text-muted">
              This does not change the original dataset label and does not retrain the model.
            </p>
          </SectionCard>
        </div>

        <div className="space-y-3 lg:col-span-8">
          <SectionCard
            title="Estimated churn risk"
            subtitle="Live prediction from the saved scikit-learn pipeline."
            action={<span className="chip">Threshold {prediction.threshold.toFixed(2)}</span>}
          >
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-[240px_1fr] sm:items-center">
              <RiskGauge
                probability={prediction.probability}
                band={prediction.risk_band}
                label={prediction.risk_label}
                hint="Model estimate on this profile. Not a guarantee."
              />
              <div className="space-y-3">
                <div className="rounded-2xl border border-espresso/10 bg-ivory/60 p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">What this means</p>
                  <p className="mt-2 text-sm leading-relaxed text-espresso">
                    This profile sits in the <strong>{prediction.risk_label.toLowerCase()}</strong> band. The model
                    estimates a <strong>{percent(prediction.probability)}</strong> chance of churn, compared with a
                    tuned decision threshold of {prediction.threshold.toFixed(2)}.
                  </p>
                  <p className="mt-2 text-[10px] leading-relaxed text-muted">
                    In the training data, the overall observed churn rate was {percent(0.2654)}. Compare the customer's
                    estimate with that baseline, not with certainty.
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: 'Predicted label', value: prediction.predicted_label ? 'Churn' : 'Stay' },
                    { label: 'Risk band', value: prediction.risk_band },
                    { label: 'Model', value: prediction.model_version.split('-')[1] ?? 'saved' },
                  ].map((item) => (
                    <div key={item.label} className="rounded-xl border border-espresso/[0.07] bg-cream px-3 py-2">
                      <p className="text-[9px] uppercase tracking-[0.12em] text-muted">{item.label}</p>
                      <p className="mt-0.5 truncate text-[11px] font-semibold capitalize text-espresso">{item.value}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </SectionCard>

          <SectionCard
            title="What drove this score"
            subtitle="SHAP contributions grouped by business feature. Bars show impact on the model's log-odds output."
            action={<span className="chip">Top {Math.min(9, explanation.factors.length)} drivers</span>}
          >
            <ShapBars factors={explanation.factors} />
            <div className="mt-4 rounded-xl border border-taupe/30 bg-taupe/[0.06] px-4 py-3">
              <p className="text-[11px] leading-relaxed text-[#6D5948]">
                <strong>In plain language.</strong> The model associated this customer's profile most strongly with{' '}
                {driverText}. These are associations learned from historical data; they do not establish cause and
                effect, and they do not mean an intervention will change the outcome.
              </p>
            </div>
            <div className="mt-3 flex items-center justify-between">
              <p className="text-[9px] text-muted">
                Base value {explanation.base_value.toFixed(3)} (log-odds) · probability {percent(explanation.probability)}
              </p>
              <Link to="/app/explainability" className="text-[10px] font-semibold text-mocha hover:text-espresso">
                About SHAP →
              </Link>
            </div>
          </SectionCard>

          <SectionCard
            title="Recommended next steps"
            subtitle={recommendations.summary}
            action={
              <Link to={`/app/recommendations?customer=${customer.customerID}`} className="btn-ghost text-[11px]">
                All recommendations <ArrowUpRight className="h-3 w-3" />
              </Link>
            }
          >
            <div className="space-y-2.5">
              {recommendations.recommendations.slice(0, 3).map((item) => (
                <div key={item.id} className="rounded-2xl border border-espresso/[0.07] bg-ivory/40 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-espresso">{item.title}</p>
                    <PriorityBadge priority={item.priority} />
                  </div>
                  <p className="mt-1.5 text-[10px] leading-relaxed text-muted">{item.reason}</p>
                  <p className="mt-1.5 text-[10px] leading-relaxed text-espresso/80">
                    <span className="font-semibold">Action:</span> {item.action}
                  </p>
                </div>
              ))}
            </div>
            <Callout tone="warning" className="mt-4">
              {recommendations.disclaimer}
            </Callout>
          </SectionCard>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SectionCard title="Model caveat" className="h-full">
              <div className="flex gap-3">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-mocha" />
                <p className="text-[10px] leading-relaxed text-muted">
                  {explanation.caveat} A high risk score means “similar profiles often churned in the historical
                  data”, not “this customer will leave”.
                </p>
              </div>
            </SectionCard>
            <SectionCard title="Next step" className="h-full">
              <div className="flex items-center gap-3">
                <Clock3 className="h-4 w-4 text-mocha" />
                <p className="flex-1 text-[10px] leading-relaxed text-muted">
                  Test whether contract or support changes move the estimate, then record the real outcome in the
                  learning loop.
                </p>
              </div>
              <Link to={`/app/simulator?customer=${customer.customerID}`} className="btn-secondary mt-3 w-full">
                <SlidersHorizontal className="h-3.5 w-3.5" /> Open simulator
              </Link>
            </SectionCard>
          </div>
        </div>
      </div>

      <p className="mt-5 flex items-center gap-1.5 text-[9px] text-muted">
        <UserRound className="h-3 w-3" /> Profile generated from the public IBM Telco dataset. No customer PII is
        present in this demo; customer IDs are dataset identifiers. Recorded outcomes are demo data.
        <span className="ml-auto flex items-center gap-1">
          <Clock3 className="h-3 w-3" /> Viewed {formatDate(new Date().toISOString())}
        </span>
      </p>
    </PageTransition>
  )
}

function PageHeaderFallback() {
  return (
    <div>
      <p className="eyebrow">Customer profile</p>
      <h1 className="mt-1 font-serif text-3xl text-espresso">Profile unavailable</h1>
    </div>
  )
}
