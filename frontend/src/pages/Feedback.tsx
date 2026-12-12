import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUpRight,
  CheckCircle2,
  Database,
  Download,
  History,
  MessageSquarePlus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react'
import { api } from '../lib/api'
import type { Customer, FeedbackRecord } from '../lib/api'
import { useApi } from '../hooks/useApi'
import { useToast } from '../components/ui/Toast'
import { CustomerSearch } from '../components/CustomerSearch'
import { Modal } from '../components/ui/Modal'
import { PageHeader, PageTransition, SectionCard, Callout, Divider } from '../components/ui/Section'
import { RiskBadge } from '../components/ui/Badges'
import { StatCard } from '../components/ui/Gauge'
import { EmptyPanel, ErrorPanel, Skeleton } from '../components/ui/States'
import { formatDateTime, number, percent } from '../lib/format'

function OutcomePill({ observed }: { observed: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${
        observed
          ? 'border-clay/25 bg-clay/[0.06] text-clay'
          : 'border-sage/25 bg-sage/[0.06] text-[#5F6B54]'
      }`}
    >
      {observed ? <XCircle className="h-2.5 w-2.5" /> : <CheckCircle2 className="h-2.5 w-2.5" />}
      {observed ? 'Churned' : 'Stayed'}
    </span>
  )
}

function FeedbackRow({
  record,
  onDelete,
}: {
  record: FeedbackRecord
  onDelete: (record: FeedbackRecord) => void
}) {
  const correct = record.predicted_label === (record.observed_churn ? 1 : 0)
  return (
    <tr className="group border-b border-espresso/[0.04] transition hover:bg-beige/15">
      <td className="px-4 py-3">
        <Link
          to={`/app/customers/${record.customerID}`}
          className="font-mono text-[10px] font-semibold text-espresso hover:text-mocha"
        >
          {record.customerID}
        </Link>
        <p className="mt-0.5 text-[9px] text-muted">{record.segment_name ?? 'Unassigned'}</p>
      </td>
      <td className="px-3 py-3">
        {record.risk_band ? <RiskBadge band={record.risk_band} dot={false} /> : <span className="text-[10px] text-muted">—</span>}
      </td>
      <td className="px-3 py-3 text-[10px] text-muted">{percent(record.prediction_probability)}</td>
      <td className="px-3 py-3">
        <OutcomePill observed={record.observed_churn} />
      </td>
      <td className="px-3 py-3">
        <span className={`text-[10px] font-semibold ${correct ? 'text-[#5F6B54]' : 'text-clay'}`}>
          {correct ? 'Match' : 'Miss'}
        </span>
      </td>
      <td className="px-3 py-3 text-[9px] text-muted">{formatDateTime(record.updated_at)}</td>
      <td className="px-4 py-3 text-right">
        <div className="flex items-center justify-end gap-1">
          <Link to={`/app/customers/${record.customerID}`} className="rounded-lg p-1.5 text-muted transition hover:bg-beige/40 hover:text-espresso" title="Open profile">
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
          <button
            onClick={() => onDelete(record)}
            className="rounded-lg p-1.5 text-muted transition hover:bg-clay/10 hover:text-clay"
            title="Delete feedback record"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </td>
    </tr>
  )
}

export function Feedback() {
  const { pushToast } = useToast()
  const feedback = useApi(() => api.getFeedback(200), [])
  const performance = useApi(api.getFeedbackPerformance, [])
  const [selected, setSelected] = useState<Customer | null>(null)
  const [outcome, setOutcome] = useState<boolean | null>(null)
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [clearOpen, setClearOpen] = useState(false)
  const [clearing, setClearing] = useState(false)

  const existing = useApi(
    () => (selected ? api.getCustomerFeedback(selected.customerID) : Promise.resolve(null)),
    [selected?.customerID],
  )

  useEffect(() => {
    const record = existing.data?.feedback
    if (record) {
      setOutcome(record.observed_churn)
      setNotes(record.notes ?? '')
    } else if (selected) {
      setOutcome(null)
      setNotes('')
    }
  }, [existing.data, selected])

  const refreshAll = () => {
    feedback.refetch()
    performance.refetch()
    existing.refetch()
  }

  const submit = async () => {
    if (!selected) {
      pushToast('Choose a customer first.', 'error')
      return
    }
    if (outcome === null) {
      pushToast('Record whether the customer churned or stayed.', 'error')
      return
    }
    setSaving(true)
    try {
      await api.submitFeedback({
        customerID: selected.customerID,
        observed_churn: outcome,
        notes: notes.trim() || undefined,
      })
      pushToast('Outcome saved to the separate feedback ledger. The production model was not retrained.', 'success')
      refreshAll()
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not save feedback', 'error')
    } finally {
      setSaving(false)
    }
  }

  const deleteRecord = async (record: FeedbackRecord) => {
    try {
      await api.deleteFeedback(record.id)
      pushToast(`Deleted feedback for ${record.customerID}.`, 'info')
      refreshAll()
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not delete feedback', 'error')
    }
  }

  const clearLedger = async () => {
    setClearing(true)
    try {
      const result = await api.clearFeedback()
      pushToast(`${result.deleted} feedback record${result.deleted === 1 ? '' : 's'} cleared.`, 'success')
      setClearOpen(false)
      refreshAll()
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not clear feedback', 'error')
    } finally {
      setClearing(false)
    }
  }

  const records = feedback.data?.items ?? []
  const stats = performance.data
  const metrics = stats?.metrics
  const cm = stats?.confusion_matrix
  const currentTest = stats?.current_model_test

  return (
    <PageTransition>
      <PageHeader
        eyebrow="Learning loop"
        title="Observe, then improve — carefully."
        description="Recorded outcomes live in a separate ledger. They let reviewers compare the model against reality and prepare a future retraining run. The production model never updates itself from this data."
        actions={
          <>
            <a
              href={records.length > 0 ? api.exportFeedbackUrl : undefined}
              aria-disabled={records.length === 0}
              className={`btn-secondary ${records.length === 0 ? 'pointer-events-none opacity-50' : ''}`}
            >
              <Download className="h-4 w-4" /> Export CSV
            </a>
            <button
              onClick={() => setClearOpen(true)}
              disabled={records.length === 0}
              className="btn-primary"
            >
              <Trash2 className="h-4 w-4" /> Clear demo ledger
            </button>
          </>
        }
      />

      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Feedback records"
          value={number(records.length)}
          hint="one latest record per customer"
          icon={<History className="h-4 w-4" />}
        />
        <StatCard
          label="Observed churn"
          value={stats ? number(stats.class_balance.churned) : '—'}
          hint={stats ? `${number(stats.class_balance.stayed)} stayed in the feedback sample` : '—'}
          icon={<XCircle className="h-4 w-4" />}
          tone="danger"
        />
        <StatCard
          label="Feedback accuracy"
          value={metrics ? percent(metrics.accuracy) : '—'}
          hint={metrics ? 'on the convenience feedback sample only' : 'not enough records yet'}
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <StatCard
          label="Holdout accuracy"
          value={currentTest ? percent(currentTest.accuracy) : '—'}
          hint="reference: the untouched model holdout"
          icon={<ShieldCheck className="h-4 w-4" />}
          tone="warm"
        />
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-12">
        <SectionCard
          title="Record an outcome"
          subtitle="Search a scored customer and store what actually happened. This is a demo ledger; do not enter real personal data."
          className="lg:col-span-4"
          action={<MessageSquarePlus className="h-4 w-4 text-mocha" />}
        >
          <CustomerSearch
            onSelect={(customer) => setSelected(customer)}
            placeholder="Search a customer to label…"
            compact
          />

          {selected && (
            <div className="mt-3 rounded-2xl border border-espresso/[0.08] bg-ivory/50 p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-[11px] font-semibold text-espresso">{selected.customerID}</p>
                  <p className="mt-0.5 text-[9px] text-muted">
                    {selected.segment_name} · {selected.tenure} mo · {percent(selected.predicted_probability)} estimated risk
                  </p>
                </div>
                <RiskBadge band={selected.risk_band} label={selected.risk_label} dot={false} />
              </div>

              {existing.data?.feedback && (
                <div className="mt-2 rounded-xl border border-sage/20 bg-sage/[0.05] px-2.5 py-2">
                  <p className="text-[9px] text-[#4C5744]">
                    Existing record: {existing.data.feedback.observed_churn ? 'churned' : 'stayed'} · updated{' '}
                    {formatDateTime(existing.data.feedback.updated_at)}
                  </p>
                </div>
              )}

              <Divider className="my-3" />

              <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">Observed outcome</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setOutcome(true)}
                  className={`rounded-xl border px-3 py-2.5 text-left transition ${
                    outcome === true ? 'border-clay/40 bg-clay/[0.07]' : 'border-espresso/10 bg-cream hover:bg-beige/20'
                  }`}
                >
                  <span className="block text-[11px] font-semibold text-clay">Churned</span>
                  <span className="text-[9px] text-muted">Left subsequently</span>
                </button>
                <button
                  onClick={() => setOutcome(false)}
                  className={`rounded-xl border px-3 py-2.5 text-left transition ${
                    outcome === false ? 'border-sage/40 bg-sage/[0.07]' : 'border-espresso/10 bg-cream hover:bg-beige/20'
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
                className="input mt-2 min-h-[72px] resize-y text-[11px]"
              />
              <button onClick={submit} disabled={saving || outcome === null || !selected} className="btn-primary mt-2 w-full">
                <MessageSquarePlus className="h-3.5 w-3.5" />
                {saving ? 'Saving…' : existing.data?.feedback ? 'Update outcome' : 'Save outcome'}
              </button>
              <p className="mt-2 text-[9px] leading-relaxed text-muted">
                Saving does not modify the dataset label and does not retrain the model.
              </p>
            </div>
          )}

          <Callout className="mt-3">
            The feedback table is a demo ledger. Use dataset customer IDs and hypothetical outcomes only. The export is
            designed for a reviewed, versioned retraining process — not automatic learning.
          </Callout>
        </SectionCard>

        <div className="space-y-3 lg:col-span-8">
          <SectionCard
            title="Recorded outcomes"
            subtitle={stats?.note ?? 'One latest record per customer, ordered by most recently updated.'}
            action={
              <button onClick={() => refreshAll()} className="btn-ghost text-[10px]">
                <RefreshCw className="h-3 w-3" /> Refresh
              </button>
            }
            contentClassName="p-0"
          >
            {feedback.error ? (
              <div className="p-4">
                <ErrorPanel message={feedback.error} onRetry={feedback.refetch} className="border-0 shadow-none" />
              </div>
            ) : feedback.loading && !feedback.data ? (
              <div className="space-y-2 p-4">
                {Array.from({ length: 5 }).map((_, index) => (
                  <Skeleton key={index} className="h-12 w-full" />
                ))}
              </div>
            ) : records.length === 0 ? (
              <EmptyPanel
                title="The ledger is empty"
                description="Record an observed churn or stay outcome for a customer to start comparing model estimates with reality. Feedback is deliberately separate from training data."
                icon={<Database className="h-5 w-5" />}
                className="border-0 shadow-none"
              />
            ) : (
              <>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[760px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-espresso/[0.06] bg-ivory/60">
                        <th className="table-header px-4 py-3">Customer</th>
                        <th className="table-header px-3 py-3">Risk band</th>
                        <th className="table-header px-3 py-3">Predicted</th>
                        <th className="table-header px-3 py-3">Observed</th>
                        <th className="table-header px-3 py-3">Outcome</th>
                        <th className="table-header px-3 py-3">Updated</th>
                        <th className="table-header px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {records.map((record) => (
                        <FeedbackRow key={record.id} record={record} onDelete={deleteRecord} />
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="divide-y divide-espresso/[0.06] md:hidden">
                  {records.map((record) => {
                    const correct = record.predicted_label === (record.observed_churn ? 1 : 0)
                    return (
                      <div key={record.id} className="px-4 py-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <Link to={`/app/customers/${record.customerID}`} className="font-mono text-[11px] font-semibold text-espresso">
                              {record.customerID}
                            </Link>
                            <p className="mt-0.5 text-[9px] text-muted">
                              {record.segment_name} · predicted {percent(record.prediction_probability)}
                            </p>
                          </div>
                          <OutcomePill observed={record.observed_churn} />
                        </div>
                        <div className="mt-2 flex items-center justify-between text-[9px]">
                          <span className={correct ? 'font-semibold text-[#5F6B54]' : 'font-semibold text-clay'}>
                            {correct ? 'Prediction matched' : 'Prediction missed'}
                          </span>
                          <div className="flex items-center gap-1">
                            <button onClick={() => deleteRecord(record)} className="rounded p-1 text-muted hover:text-clay" aria-label="Delete feedback">
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                            <Link to={`/app/customers/${record.customerID}`} className="rounded p-1 text-muted hover:text-espresso" aria-label="Open profile">
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </Link>
                          </div>
                        </div>
                        <p className="mt-1 text-[8px] text-muted">{formatDateTime(record.updated_at)}</p>
                      </div>
                    )
                  })}
                </div>
              </>
            )}
          </SectionCard>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SectionCard
              title="Observed feedback metrics"
              subtitle="Computed only on recorded outcomes. This is a convenience sample, not a replacement for the holdout."
            >
              {metrics ? (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { label: 'Accuracy', value: percent(metrics.accuracy) },
                      { label: 'Precision', value: percent(metrics.precision) },
                      { label: 'Recall', value: percent(metrics.recall) },
                      { label: 'F1', value: metrics.f1.toFixed(3) },
                      { label: 'ROC-AUC', value: metrics.roc_auc !== null ? metrics.roc_auc.toFixed(3) : '—' },
                      { label: 'Brier', value: metrics.brier.toFixed(3) },
                    ].map((item) => (
                      <div key={item.label} className="rounded-xl border border-espresso/[0.07] bg-ivory/50 px-3 py-2">
                        <p className="text-[9px] uppercase tracking-[0.12em] text-muted">{item.label}</p>
                        <p className="mt-0.5 font-serif text-lg text-espresso">{item.value}</p>
                      </div>
                    ))}
                  </div>
                  {cm && (
                    <div className="mt-3 grid grid-cols-4 gap-1 text-center">
                      {[
                        { label: 'TN', value: cm.tn },
                        { label: 'FP', value: cm.fp },
                        { label: 'FN', value: cm.fn },
                        { label: 'TP', value: cm.tp },
                      ].map((cell) => (
                        <div key={cell.label} className="rounded-lg border border-espresso/[0.07] bg-cream px-1 py-1.5">
                          <p className="text-[8px] uppercase tracking-[0.1em] text-muted">{cell.label}</p>
                          <p className="font-serif text-sm text-espresso">{number(cell.value)}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <p className="py-6 text-center text-[10px] leading-relaxed text-muted">
                  No labelled feedback yet. Metrics appear after at least one outcome is recorded; ROC-AUC also needs
                  both classes present.
                </p>
              )}
            </SectionCard>

            <SectionCard title="Retraining is not automatic" subtitle="Guardrails for a future model refresh.">
              <div className="space-y-2.5">
                {[
                  {
                    title: 'Quarantined ledger',
                    body: 'Feedback is stored separately from training labels. It never flows into the live model automatically.',
                  },
                  {
                    title: 'Reviewed refresh',
                    body: 'A future retraining run must be versioned, evaluated on a clean holdout and reviewed before deployment.',
                  },
                  {
                    title: 'Feedback can be biased',
                    body: 'Who receives follow-up is not random. Recorded outcomes are a convenience sample and can over-represent engaged customers.',
                  },
                  {
                    title: 'Export, then audit',
                    body: 'Use the CSV export as an input to a governed process, not as an unconditional training set.',
                  },
                ].map((item) => (
                  <div key={item.title} className="rounded-xl border border-espresso/[0.06] bg-ivory/40 px-3 py-2">
                    <p className="text-[10px] font-semibold text-espresso">{item.title}</p>
                    <p className="mt-0.5 text-[9px] leading-relaxed text-muted">{item.body}</p>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-[9px] leading-relaxed text-muted">{stats?.retraining.note}</p>
            </SectionCard>
          </div>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
        <Callout>
          <strong>What this loop is for.</strong> It shows the operational shape of a learning loop: capture an outcome,
          compare it with the prediction, inspect the aggregate, export for review. It does not claim that the live
          model has improved.
        </Callout>
        <Callout tone="warning">
          <strong>Do not enter real personal data.</strong> This is a portfolio demo using public dataset customer IDs.
          Recorded outcomes and notes are local demo data and are cleared by the reset action.
        </Callout>
      </div>

      <Modal
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        title="Clear the demo feedback ledger?"
        description="This removes every recorded outcome from the local SQLite database. The customer book and the model are not changed."
        size="sm"
      >
        <div className="flex items-center gap-3 rounded-xl border border-clay/20 bg-clay/[0.05] px-3 py-2.5">
          <Trash2 className="h-4 w-4 shrink-0 text-clay" />
          <p className="text-[11px] leading-relaxed text-[#7A4635]">
            {records.length} record{records.length === 1 ? '' : 's'} will be deleted. This cannot be undone.
          </p>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={() => setClearOpen(false)} className="btn-secondary" disabled={clearing}>
            Cancel
          </button>
          <button onClick={clearLedger} className="btn-primary bg-clay hover:bg-[#9E5A41]" disabled={clearing}>
            {clearing ? 'Clearing…' : 'Clear ledger'}
          </button>
        </div>
      </Modal>
    </PageTransition>
  )
}
