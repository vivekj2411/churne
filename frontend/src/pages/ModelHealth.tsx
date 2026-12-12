import { Link } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BadgeCheck,
  BookOpen,
  Database,
  GitBranch,
  ScanSearch,
  ShieldCheck,
  Target,
  Thermometer,
} from 'lucide-react'
import { api } from '../lib/api'
import type { Calibration, Fairness, ModelHealth as ModelHealthData, TestMetrics } from '../lib/api'
import { useApi } from '../hooks/useApi'
import { PageHeader, PageTransition, SectionCard, Callout } from '../components/ui/Section'
import { StatCard } from '../components/ui/Gauge'
import { ErrorPanel, Skeleton } from '../components/ui/States'
import { formatDate, number, percent } from '../lib/format'

const PALETTE = ['#493629', '#96745A', '#C7AA8B', '#7F8C72', '#B46A4F']

interface CurveSeries {
  name: string
  color: string
  points: Array<{ x: number; y: number }>
  score: number
}

function CurveChart({
  series,
  xLabel,
  yLabel,
  diagonal = false,
  baseline,
}: {
  series: CurveSeries[]
  xLabel: string
  yLabel: string
  diagonal?: boolean
  baseline?: number
}) {
  const width = 340
  const height = 270
  const left = 40
  const right = width - 14
  const top = 14
  const bottom = height - 34
  const x = (value: number) => left + Math.min(Math.max(value, 0), 1) * (right - left)
  const y = (value: number) => bottom - Math.min(Math.max(value, 0), 1) * (bottom - top)
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label={`${yLabel} versus ${xLabel}`}>
      {[0, 0.25, 0.5, 0.75, 1].map((tick) => (
        <g key={tick}>
          <line x1={left} y1={y(tick)} x2={right} y2={y(tick)} stroke="#E8DDCE" strokeWidth="1" strokeDasharray="2 4" />
          <text x={left - 6} y={y(tick) + 3} textAnchor="end" fontSize="7" fill="#7C6D60">
            {tick.toFixed(2)}
          </text>
          <text x={x(tick)} y={bottom + 14} textAnchor="middle" fontSize="7" fill="#7C6D60">
            {tick.toFixed(2)}
          </text>
        </g>
      ))}
      <line x1={left} y1={bottom} x2={right} y2={bottom} stroke="#C7AA8B" strokeWidth="1" />
      <line x1={left} y1={top} x2={left} y2={bottom} stroke="#C7AA8B" strokeWidth="1" />
      {diagonal && (
        <line x1={x(0)} y1={y(0)} x2={x(1)} y2={y(1)} stroke="#D9CCBB" strokeWidth="1" strokeDasharray="4 4" />
      )}
      {baseline !== undefined && (
        <line x1={x(0)} y1={y(baseline)} x2={x(1)} y2={y(baseline)} stroke="#D9CCBB" strokeWidth="1" strokeDasharray="4 4" />
      )}
      {series.map((item) => (
        <polyline
          key={item.name}
          points={item.points.map((point) => `${x(point.x)},${y(point.y)}`).join(' ')}
          fill="none"
          stroke={item.color}
          strokeWidth="1.8"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      ))}
      <text x={(left + right) / 2} y={height - 4} textAnchor="middle" fontSize="8" fill="#7C6D60">
        {xLabel}
      </text>
      <text x="9" y={(top + bottom) / 2} textAnchor="middle" fontSize="8" fill="#7C6D60" transform={`rotate(-90 9 ${(top + bottom) / 2})`}>
        {yLabel}
      </text>
    </svg>
  )
}

function CalibrationChart({ calibration }: { calibration: Calibration }) {
  const width = 320
  const height = 260
  const left = 38
  const right = width - 14
  const top = 12
  const bottom = height - 30
  const x = (value: number) => left + Math.min(Math.max(value, 0), 1) * (right - left)
  const y = (value: number) => bottom - Math.min(Math.max(value, 0), 1) * (bottom - top)
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label="Calibration curve">
      {[0, 0.25, 0.5, 0.75, 1].map((tick) => (
        <g key={tick}>
          <line x1={left} y1={y(tick)} x2={right} y2={y(tick)} stroke="#E8DDCE" strokeWidth="1" strokeDasharray="2 4" />
          <text x={left - 5} y={y(tick) + 3} textAnchor="end" fontSize="7" fill="#7C6D60">
            {tick.toFixed(2)}
          </text>
          <text x={x(tick)} y={bottom + 13} textAnchor="middle" fontSize="7" fill="#7C6D60">
            {tick.toFixed(2)}
          </text>
        </g>
      ))}
      <line x1={x(0)} y1={y(0)} x2={x(1)} y2={y(1)} stroke="#D9CCBB" strokeWidth="1" strokeDasharray="4 4" />
      <polyline
        points={calibration.points.map((point) => `${x(point.predicted)},${y(point.observed)}`).join(' ')}
        fill="none"
        stroke="#96745A"
        strokeWidth="2"
      />
      {calibration.points.map((point, index) => (
        <circle key={index} cx={x(point.predicted)} cy={y(point.observed)} r={Math.max(2.2, Math.sqrt(point.count) / 9)} fill="#493629" opacity="0.8" />
      ))}
      <text x={(left + right) / 2} y={height - 3} textAnchor="middle" fontSize="8" fill="#7C6D60">
        Mean predicted probability
      </text>
      <text x="8" y={(top + bottom) / 2} textAnchor="middle" fontSize="8" fill="#7C6D60" transform={`rotate(-90 8 ${(top + bottom) / 2})`}>
        Observed churn
      </text>
    </svg>
  )
}

function ConfusionMatrix({ metrics }: { metrics: TestMetrics }) {
  const cm = metrics.confusion_matrix
  const total = cm.tn + cm.fp + cm.fn + cm.tp || 1
  return (
    <div className="grid grid-cols-2 gap-1.5">
      {[
        { label: 'True negatives', value: cm.tn, tone: 'border-sage/25 bg-sage/[0.07]' },
        { label: 'False positives', value: cm.fp, tone: 'border-clay/20 bg-clay/[0.05]' },
        { label: 'False negatives', value: cm.fn, tone: 'border-clay/20 bg-clay/[0.05]' },
        { label: 'True positives', value: cm.tp, tone: 'border-sage/25 bg-sage/[0.07]' },
      ].map((cell) => (
        <div key={cell.label} className={`rounded-xl border px-3 py-2.5 ${cell.tone}`}>
          <p className="text-[9px] uppercase tracking-[0.12em] text-muted">{cell.label}</p>
          <p className="mt-0.5 font-serif text-xl text-espresso">{number(cell.value)}</p>
          <p className="text-[9px] text-muted">{percent(cell.value / total)} of test set</p>
        </div>
      ))}
      <div className="col-span-2 mt-1 rounded-xl border border-espresso/[0.07] bg-ivory/50 px-3 py-2 text-[10px] text-muted">
        Recall {percent(metrics.recall)} · Precision {percent(metrics.precision)} · Threshold{' '}
        {metrics.threshold.toFixed(2)} · n = {number(metrics.n)}
      </div>
    </div>
  )
}

function DriftRow({ feature, psi, status }: { feature: string; psi: number; status: string }) {
  const tone =
    status === 'Stable'
      ? 'border-sage/30 bg-sage/10 text-[#5F6B54]'
      : status === 'Monitor'
        ? 'border-taupe/40 bg-taupe/15 text-[#7E6049]'
        : 'border-clay/30 bg-clay/10 text-clay'
  return (
    <tr className="border-t border-espresso/[0.05]">
      <td className="px-3 py-2 font-medium text-espresso">{feature}</td>
      <td className="px-3 py-2 text-right font-mono text-[10px] text-muted">{psi.toFixed(4)}</td>
      <td className="px-3 py-2 text-right">
        <span className={`inline-flex rounded-full border px-2 py-0.5 text-[9px] font-semibold ${tone}`}>{status}</span>
      </td>
    </tr>
  )
}

function FairnessTable({ fairness }: { fairness: Fairness }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-left text-[10px]">
        <thead>
          <tr className="border-b border-espresso/[0.06] text-muted">
            <th className="px-3 py-2 font-semibold">Attribute</th>
            <th className="px-3 py-2 font-semibold">Group</th>
            <th className="px-3 py-2 text-right font-semibold">n</th>
            <th className="px-3 py-2 text-right font-semibold">Observed</th>
            <th className="px-3 py-2 text-right font-semibold">Predicted+</th>
            <th className="px-3 py-2 text-right font-semibold">Recall</th>
            <th className="px-3 py-2 text-right font-semibold">F1</th>
            <th className="px-3 py-2 text-right font-semibold">ROC-AUC</th>
          </tr>
        </thead>
        <tbody>
          {fairness.groups.map((group) => (
            <tr key={`${group.attribute}-${group.group}`} className="border-t border-espresso/[0.05]">
              <td className="px-3 py-2 text-muted">{group.attribute}</td>
              <td className="px-3 py-2 font-medium text-espresso">{group.group}</td>
              <td className="px-3 py-2 text-right text-muted">{number(group.n)}</td>
              <td className="px-3 py-2 text-right text-muted">{percent(group.observed_churn_rate)}</td>
              <td className="px-3 py-2 text-right text-muted">{percent(group.predicted_positive_rate)}</td>
              <td className="px-3 py-2 text-right text-muted">{percent(group.recall)}</td>
              <td className="px-3 py-2 text-right text-muted">{group.f1.toFixed(3)}</td>
              <td className="px-3 py-2 text-right text-muted">{group.roc_auc !== null ? group.roc_auc.toFixed(3) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function ModelHealth() {
  const health = useApi(api.getModelHealth, [])
  const metrics = useApi(api.getModelMetrics, [])
  const modelInfo = useApi(api.getModelInfo, [])

  if ((health.loading && !health.data) || (metrics.loading && !metrics.data)) {
    return (
      <PageTransition>
        <PageHeader eyebrow="Model health & fairness" title="Show the working." />
        <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <Skeleton key={item} className="h-[130px] rounded-3xl" />
          ))}
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-12">
          <Skeleton className="h-[380px] rounded-3xl lg:col-span-6" />
          <Skeleton className="h-[380px] rounded-3xl lg:col-span-6" />
          <Skeleton className="h-[420px] rounded-3xl lg:col-span-12" />
        </div>
      </PageTransition>
    )
  }

  if (health.error || !health.data) {
    return (
      <PageTransition>
        <PageHeader eyebrow="Model health & fairness" title="Show the working." />
        <ErrorPanel message={health.error ?? 'Model health data is unavailable.'} onRetry={health.refetch} className="mt-6" />
      </PageTransition>
    )
  }

  const data: ModelHealthData = health.data
  const test = data.test_metrics
  const validation = data.validation_metrics
  const curves = metrics.data?.curves
  const comparison = metrics.data?.comparison ?? []
  const plots = modelInfo.data?.model.plots ?? {}
  const bestByTest = Math.max(...comparison.map((row) => row.test.roc_auc ?? 0), 0)

  const rocSeries: CurveSeries[] = Object.entries(curves?.roc ?? {}).map(([name, item], index) => ({
    name,
    color: PALETTE[index % PALETTE.length],
    points: item.points,
    score: item.auc,
  }))
  const prSeries: CurveSeries[] = Object.entries(curves?.pr ?? {}).map(([name, item], index) => ({
    name,
    color: PALETTE[index % PALETTE.length],
    points: item.points,
    score: item.ap,
  }))

  return (
    <PageTransition>
      <PageHeader
        eyebrow="Model health & fairness"
        title="Show the working."
        description="The complete evaluation record: out-of-fold validation, a one-time holdout read, calibration, fairness audit, drift method and honest limitations. Nothing here is a production guarantee."
        actions={
          <>
            <Link to="/app/explainability" className="btn-secondary">
              <ScanSearch className="h-4 w-4" /> Explainability
            </Link>
            <Link to="/app/settings" className="btn-primary">
              <BookOpen className="h-4 w-4" /> Project & docs
            </Link>
          </>
        }
      />

      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Holdout ROC-AUC"
          value={test.roc_auc !== null ? test.roc_auc.toFixed(3) : '—'}
          hint={`95% CI ${data.roc_auc_ci.low?.toFixed(3) ?? '—'}–${data.roc_auc_ci.high?.toFixed(3) ?? '—'}`}
          icon={<Activity className="h-4 w-4" />}
        />
        <StatCard
          label="Holdout PR-AUC"
          value={test.pr_auc.toFixed(3)}
          hint={`Precision ${percent(test.precision)} · Recall ${percent(test.recall)}`}
          icon={<Target className="h-4 w-4" />}
          tone="warm"
        />
        <StatCard
          label="Calibration error"
          value={percent(data.calibration.ece)}
          hint={`Brier ${data.calibration.brier.toFixed(3)} · lower is better`}
          icon={<Thermometer className="h-4 w-4" />}
        />
        <StatCard
          label="Holdout accuracy"
          value={percent(test.accuracy)}
          hint={`Majority baseline ${percent(data.majority_class_accuracy)} · ${number(data.dataset.test_rows)} held-out rows`}
          icon={<Database className="h-4 w-4" />}
        />
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-12">
        <SectionCard
          title="ROC curves"
          subtitle="Held-out test set. The diagonal is random ranking."
          className="lg:col-span-6"
          action={<span className="chip py-1 text-[9px]">one-time holdout</span>}
        >
          {rocSeries.length > 0 ? (
            <>
              <CurveChart series={rocSeries} xLabel="False positive rate" yLabel="True positive rate" diagonal />
              <div className="mt-2 flex flex-wrap gap-3">
                {rocSeries.map((item) => (
                  <span key={item.name} className="flex items-center gap-1.5 text-[9px] text-muted">
                    <span className="h-1.5 w-3 rounded-full" style={{ background: item.color }} />
                    {item.name} · {item.score.toFixed(3)}
                  </span>
                ))}
              </div>
            </>
          ) : (
            <p className="py-8 text-center text-xs text-muted">Curve data unavailable.</p>
          )}
        </SectionCard>

        <SectionCard
          title="Precision–recall curves"
          subtitle="Held-out test set. The dashed line is the observed churn baseline."
          className="lg:col-span-6"
          action={<span className="chip py-1 text-[9px]">baseline {percent(curves?.baseline ?? 0)}</span>}
        >
          {prSeries.length > 0 ? (
            <>
              <CurveChart
                series={prSeries}
                xLabel="Recall"
                yLabel="Precision"
                baseline={curves?.baseline}
              />
              <div className="mt-2 flex flex-wrap gap-3">
                {prSeries.map((item) => (
                  <span key={item.name} className="flex items-center gap-1.5 text-[9px] text-muted">
                    <span className="h-1.5 w-3 rounded-full" style={{ background: item.color }} />
                    {item.name} · AP {item.score.toFixed(3)}
                  </span>
                ))}
              </div>
            </>
          ) : (
            <p className="py-8 text-center text-xs text-muted">Curve data unavailable.</p>
          )}
        </SectionCard>
      </div>

      <SectionCard
        title="Model comparison"
        subtitle="Selection uses out-of-fold PR-AUC. Brier, ECE and log loss expose calibration alongside ranking; the holdout column is shown for transparency after selection, not used to choose the model."
        className="mt-3"
        action={<span className="chip py-1 text-[9px]">{comparison.length} algorithms</span>}
        contentClassName="p-0"
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-[10px]">
            <thead>
              <tr className="border-b border-espresso/[0.06] bg-ivory/60 text-muted">
                <th className="px-4 py-3 font-semibold">Model</th>
                <th className="px-3 py-3 text-right font-semibold">CV ROC-AUC</th>
                <th className="px-3 py-3 text-right font-semibold">OOF PR-AUC</th>
                <th className="px-3 py-3 text-right font-semibold">OOF ROC-AUC</th>
                <th className="px-3 py-3 text-right font-semibold">OOF Brier</th>
                <th className="px-3 py-3 text-right font-semibold">OOF ECE</th>
                <th className="px-3 py-3 text-right font-semibold">OOF Log loss</th>
                <th className="px-3 py-3 text-right font-semibold">Holdout ROC-AUC</th>
                <th className="px-4 py-3 text-right font-semibold">Selected</th>
              </tr>
            </thead>
            <tbody>
              {comparison.map((row) => {
                const selected = row.model === metrics.data?.final_model
                return (
                  <tr key={row.model} className={`border-b border-espresso/[0.04] ${selected ? 'bg-taupe/[0.08]' : ''}`}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-espresso">{row.model}</p>
                      <p className="text-[9px] text-muted">{row.algorithm}</p>
                    </td>
                    <td className="px-3 py-3 text-right text-muted">
                      {row.cv_roc_auc_mean.toFixed(3)}
                      <span className="text-[8px] text-muted/70"> ±{row.cv_roc_auc_std.toFixed(3)}</span>
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-espresso">{row.validation.pr_auc.toFixed(3)}</td>
                    <td className="px-3 py-3 text-right text-muted">{row.validation.roc_auc.toFixed(3)}</td>
                    <td className="px-3 py-3 text-right text-muted">{row.validation.brier.toFixed(3)}</td>
                    <td className="px-3 py-3 text-right text-muted">{percent(row.validation.ece)}</td>
                    <td className="px-3 py-3 text-right text-muted">{row.validation.log_loss.toFixed(3)}</td>
                    <td className="px-3 py-3 text-right text-muted">
                      {row.test.roc_auc.toFixed(3)}
                      {row.test.roc_auc >= bestByTest && (
                        <span className="ml-1 text-[8px] text-sage">best</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {selected ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-sage/30 bg-sage/10 px-2 py-0.5 text-[9px] font-semibold text-[#5F6B54]">
                          <BadgeCheck className="h-2.5 w-2.5" /> Selected
                        </span>
                      ) : (
                        <span className="text-[9px] text-muted">—</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className="border-t border-espresso/[0.06] px-4 py-3 text-[10px] leading-relaxed text-muted">
          {metrics.data?.selection_note ?? 'The final model is chosen on out-of-fold PR-AUC, not the holdout.'}
        </div>
      </SectionCard>

      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-12">
        <SectionCard
          title="Calibration"
          subtitle="Predicted probability versus observed churn frequency on the holdout. Points near the diagonal are well calibrated."
          className="lg:col-span-5"
        >
          <CalibrationChart calibration={data.calibration} />
          <div className="mt-3 grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-espresso/[0.07] bg-ivory/50 px-3 py-2">
              <p className="text-[9px] uppercase tracking-[0.12em] text-muted">Brier</p>
              <p className="mt-0.5 font-serif text-lg text-espresso">{data.calibration.brier.toFixed(3)}</p>
            </div>
            <div className="rounded-xl border border-espresso/[0.07] bg-ivory/50 px-3 py-2">
              <p className="text-[9px] uppercase tracking-[0.12em] text-muted">ECE</p>
              <p className="mt-0.5 font-serif text-lg text-espresso">{percent(data.calibration.ece)}</p>
            </div>
          </div>
          <p className="mt-2 text-[9px] leading-relaxed text-muted">{data.calibration.note}</p>
          <p className="mt-1 text-[9px] leading-relaxed text-muted">{data.calibration_method}</p>
        </SectionCard>

        <SectionCard
          title="Confusion matrix"
          subtitle={`Held-out test set at the tuned threshold of ${test.threshold.toFixed(2)}.`}
          className="lg:col-span-3"
        >
          <ConfusionMatrix metrics={test} />
          <div className="mt-3 space-y-1.5">
            <div className="flex justify-between text-[10px]">
              <span className="text-muted">Predicted positive rate</span>
              <span className="font-semibold text-espresso">{percent(test.predicted_positive_rate)}</span>
            </div>
            <div className="flex justify-between text-[10px]">
              <span className="text-muted">Observed churn rate</span>
              <span className="font-semibold text-espresso">{percent(test.observed_churn_rate)}</span>
            </div>
            <div className="flex justify-between text-[10px]">
              <span className="text-muted">Validation F1</span>
              <span className="font-semibold text-espresso">{validation.f1.toFixed(3)}</span>
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Selected configuration" subtitle="From the saved model metadata." className="lg:col-span-4">
          <div className="space-y-2">
            {[
              { label: 'Algorithm', value: data.model_name ?? '—' },
              { label: 'Model version', value: data.model_version, mono: true },
              { label: 'Threshold', value: data.threshold.toFixed(2) },
              { label: 'Training date', value: formatDate(data.trained_at) },
              { label: 'Python', value: data.environment.python ?? '—' },
              { label: 'scikit-learn', value: data.environment.scikit_learn ?? '—' },
              { label: 'pandas', value: data.environment.pandas ?? '—' },
            ].map((item) => (
              <div key={item.label} className="flex items-center justify-between gap-2 border-b border-espresso/5 py-1.5 last:border-0">
                <span className="text-[10px] text-muted">{item.label}</span>
                <span className={`text-right text-[10px] font-semibold text-espresso ${item.mono ? 'font-mono' : ''}`}>
                  {item.value}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-3 rounded-xl border border-taupe/25 bg-taupe/[0.06] px-3 py-2 text-[9px] leading-relaxed text-[#6D5948]">
            {data.protected_features_note}
          </div>
        </SectionCard>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-12">
        <SectionCard
          title="Fairness audit"
          subtitle={data.fairness.governance_note}
          className="lg:col-span-8"
          action={
            <span className="chip py-1 text-[9px]">
              <ShieldCheck className="h-3 w-3 text-sage" /> post-hoc only
            </span>
          }
          contentClassName="p-0"
        >
          <FairnessTable fairness={data.fairness} />
          <div className="border-t border-espresso/[0.06] px-4 py-3">
            <div className="flex flex-wrap gap-2">
              {data.fairness.disparities.map((item) => (
                <div key={item.attribute} className="rounded-xl border border-espresso/[0.08] bg-ivory/50 px-3 py-2">
                  <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-muted">{item.attribute}</p>
                  <p className="mt-0.5 text-[10px] text-espresso">
                    DPD {percent(item.demographic_parity_difference)} · EOD {percent(item.equal_opportunity_difference)}
                  </p>
                  <span
                    className={`mt-1 inline-flex rounded-full border px-2 py-0.5 text-[8px] font-semibold ${
                      item.flag === 'Review'
                        ? 'border-clay/30 bg-clay/10 text-clay'
                        : 'border-sage/30 bg-sage/10 text-[#5F6B54]'
                    }`}
                  >
                    {item.flag}
                  </span>
                </div>
              ))}
            </div>
            {data.fairness.base_rate_context && (
              <p className="mt-3 rounded-xl border border-clay/20 bg-clay/[0.05] px-3 py-2 text-[9px] leading-relaxed text-[#6D5948]">
                {data.fairness.base_rate_context}
              </p>
            )}
            <p className="mt-3 text-[9px] leading-relaxed text-muted">{data.fairness.tolerance_note}</p>
          </div>
        </SectionCard>

        <SectionCard
          title="Drift monitoring"
          subtitle={data.drift.note}
          className="lg:col-span-4"
          action={<GitBranch className="h-4 w-4 text-mocha" />}
        >
          <table className="w-full text-left text-[10px]">
            <thead>
              <tr className="text-muted">
                <th className="px-1 py-1.5 font-semibold">Feature</th>
                <th className="px-1 py-1.5 text-right font-semibold">PSI</th>
                <th className="px-1 py-1.5 text-right font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {data.drift.features.map((feature) => (
                <DriftRow key={feature.feature} feature={feature.feature} psi={feature.psi} status={feature.status} />
              ))}
            </tbody>
          </table>
          <div className="mt-3 rounded-xl border border-espresso/[0.07] bg-ivory/40 px-3 py-2">
            <p className="text-[9px] text-muted">
              Reference: {data.drift.reference_window} · Monitoring: {data.drift.monitoring_window}
            </p>
            <p className="mt-1 text-[9px] leading-relaxed text-muted">{data.drift.production_status}</p>
          </div>
        </SectionCard>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-12">
        <SectionCard title="Limitations" subtitle="Read these before using any score." className="lg:col-span-7">
          <ul className="space-y-2.5">
            {data.limitations.map((item) => (
              <li key={item} className="flex gap-2 text-[10px] leading-relaxed text-muted">
                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-mocha/70" />
                {item}
              </li>
            ))}
          </ul>
        </SectionCard>

        <SectionCard title="Evaluation artifacts" subtitle="Static plots generated by the training run." className="lg:col-span-5">
          <div className="grid grid-cols-2 gap-2">
            {[
              { key: 'confusion_matrix', label: 'Confusion matrix' },
              { key: 'calibration', label: 'Calibration' },
              { key: 'model_comparison', label: 'Model comparison' },
              { key: 'roc_curves', label: 'ROC curves' },
            ].map((item) =>
              plots[item.key] ? (
                <a
                  key={item.key}
                  href={api.plotUrl(plots[item.key])}
                  target="_blank"
                  rel="noreferrer"
                  className="group overflow-hidden rounded-xl border border-espresso/[0.07] bg-white"
                >
                  <img
                    src={api.plotUrl(plots[item.key])}
                    alt={`${item.label} from the training pipeline`}
                    className="h-24 w-full object-contain p-1 transition group-hover:opacity-85"
                    loading="lazy"
                  />
                  <p className="flex items-center justify-between border-t border-espresso/[0.05] px-2 py-1 text-[9px] text-muted">
                    {item.label} <ArrowUpRight className="h-2.5 w-2.5" />
                  </p>
                </a>
              ) : null,
            )}
          </div>
          <DiscoverabilityNote />
        </SectionCard>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
        <Callout>
          <strong>How to read the numbers.</strong> ROC-AUC measures ranking across thresholds; PR-AUC is more sensitive
          to the minority churn class; recall is the share of real churners the model flags. Always predicting “stay”
          scores {percent(data.majority_class_accuracy)} accuracy but catches zero churners. At the tuned threshold the
          model trades some accuracy for {percent(test.recall)} recall because missed churners are weighted 2.25× more
          heavily than false positives. A high score on this public sample does not guarantee performance on another
          population.
        </Callout>
        <Callout tone="warning">
          <strong>Governance guardrails.</strong> Gender and senior-citizen status are excluded from model inputs.
          Fairness metrics are observational, feedback is quarantined from training, and retraining requires a reviewed,
          versioned run. This is decision support, not automated action.
        </Callout>
      </div>
    </PageTransition>
  )
}

function DiscoverabilityNote() {
  return (
    <div className="mt-3 rounded-xl border border-espresso/[0.07] bg-ivory/40 px-3 py-2">
      <p className="text-[9px] leading-relaxed text-muted">
        Plots open in a new tab. The model card in <span className="font-semibold text-espresso">docs/MODEL_CARD.md</span>{' '}
        contains the same metrics in text form for review.
      </p>
    </div>
  )
}
