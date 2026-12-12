import { Link } from 'react-router-dom'
import {
  ArrowUpRight,
  BookOpen,
  BrainCircuit,
  CircleHelp,
  Info,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react'
import { api } from '../lib/api'
import type { BeeswarmFeature, GlobalFeature } from '../lib/api'
import { useApi } from '../hooks/useApi'
import { PageHeader, PageTransition, SectionCard, Callout } from '../components/ui/Section'
import { ErrorPanel, Skeleton } from '../components/ui/States'
import { number, percent } from '../lib/format'

function shade(value: number): string {
  const stops: Array<[number, [number, number, number]]> = [
    [0, [199, 170, 139]],
    [0.5, [150, 116, 90]],
    [1, [73, 54, 41]],
  ]
  const clamped = Math.min(Math.max(value, 0), 1)
  for (let index = 0; index < stops.length - 1; index += 1) {
    const [start, startColor] = stops[index]
    const [end, endColor] = stops[index + 1]
    if (clamped >= start && clamped <= end) {
      const ratio = end === start ? 0 : (clamped - start) / (end - start)
      const rgb = startColor.map((channel, channelIndex) =>
        Math.round(channel + (endColor[channelIndex] - channel) * ratio),
      )
      return `rgb(${rgb.join(', ')})`
    }
  }
  return 'rgb(73, 54, 41)'
}

function ImportanceRow({ feature, max, index }: { feature: GlobalFeature; max: number; index: number }) {
  return (
    <div className="group">
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="w-5 shrink-0 font-mono text-[9px] text-muted/60">{String(index + 1).padStart(2, '0')}</span>
          <span className="truncate text-[11px] font-medium text-espresso">{feature.feature}</span>
        </div>
        <span className="shrink-0 font-mono text-[9px] text-muted">
          {feature.mean_abs_shap.toFixed(3)} · {percent(feature.share / 100, 1)}
        </span>
      </div>
      <div className="ml-7 h-2 overflow-hidden rounded-full bg-beige/40">
        <div
          className="h-full rounded-full bg-mocha transition-all duration-700 group-hover:bg-espresso"
          style={{ width: `${Math.max((feature.mean_abs_shap / max) * 100, 1.5)}%` }}
        />
      </div>
    </div>
  )
}

function BeeswarmRow({ feature }: { feature: BeeswarmFeature }) {
  const maxAbs = Math.max(...feature.points.map((point) => Math.abs(point.x)), 0.001)
  const width = 600
  const height = 44
  const left = 10
  const right = width - 10
  const zero = left + (right - left) / 2
  const scale = (right - left) / 2 / maxAbs
  return (
    <div className="grid grid-cols-[104px_1fr] items-center gap-3">
      <div className="text-right">
        <p className="truncate text-[10px] font-medium text-espresso">{feature.feature}</p>
        <p className="text-[8px] text-muted">
          {feature.min} → {feature.max}
        </p>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label={`SHAP distribution for ${feature.feature}`}>
        <line x1={zero} y1="2" x2={zero} y2={height - 2} stroke="#D9CCBB" strokeWidth="1" strokeDasharray="2 3" />
        {feature.points.map((point, index) => {
          const cx = zero + point.x * scale
          const cy = height / 2 - point.y * (height * 0.72)
          return (
            <circle
              key={index}
              cx={Math.min(Math.max(cx, left), right)}
              cy={cy}
              r={2.15}
              fill={shade(point.color)}
              opacity={0.78}
            >
              <title>{`${feature.feature}: value ${point.value}; SHAP ${point.x}`}</title>
            </circle>
          )
        })}
      </svg>
    </div>
  )
}

export function Explainability() {
  const data = useApi(api.getExplainability, [])
  const modelInfo = useApi(api.getModelInfo, [])

  if (data.loading && !data.data) {
    return (
      <PageTransition>
        <PageHeader eyebrow="Explainability" title="A score with a reason." />
        <div className="mt-6 grid grid-cols-1 gap-3 lg:grid-cols-12">
          <Skeleton className="h-[520px] rounded-3xl lg:col-span-7" />
          <Skeleton className="h-[520px] rounded-3xl lg:col-span-5" />
        </div>
      </PageTransition>
    )
  }

  if (data.error || !data.data) {
    return (
      <PageTransition>
        <PageHeader eyebrow="Explainability" title="A score with a reason." />
        <ErrorPanel message={data.error ?? 'SHAP data is unavailable.'} onRetry={data.refetch} className="mt-6" />
      </PageTransition>
    )
  }

  const importance = data.data.importance
  const beeswarm = data.data.beeswarm
  const maxImportance = Math.max(...importance.map((feature) => feature.mean_abs_shap), 0.01)
  const totalShare = importance.reduce((sum, feature) => sum + feature.share, 0)
  const plots = modelInfo.data?.model.plots ?? {}

  return (
    <PageTransition>
      <PageHeader
        eyebrow="Explainability"
        title="A score with a reason."
        description="SHAP values attribute the model's output to the grouped business features for a given profile. Global importance shows what moves the model across customers; local explanations on each profile show why one customer scored the way they did."
        actions={
          <>
            <Link to="/app/model-health" className="btn-secondary">
              <ShieldCheck className="h-4 w-4" /> Model health
            </Link>
            <Link to="/app/customers?risk=high" className="btn-primary">
              <Users className="h-4 w-4" /> Inspect a profile
            </Link>
          </>
        }
      />

      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: 'Top driver',
            value: importance[0]?.feature ?? '—',
            hint: importance[0] ? `${percent(importance[0].share / 100, 1)} of total attribution` : '—',
            icon: BrainCircuit,
          },
          {
            label: 'Features grouped',
            value: number(importance.length),
            hint: 'one-hot categories mapped back to business terms',
            icon: ScanSearch,
          },
          {
            label: 'Beeswarm sample',
            value: number(beeswarm.sample_size),
            hint: 'held-out customers, reproducible sample',
            icon: Sparkles,
          },
          {
            label: 'Protected inputs',
            value: number(data.data.excluded_features.length),
            hint: 'excluded from model features',
            icon: ShieldCheck,
          },
        ].map((item) => {
          const Icon = item.icon
          return (
            <div key={item.label} className="card p-5">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">{item.label}</p>
                <Icon className="h-4 w-4 text-mocha" />
              </div>
              <p className="mt-1.5 truncate font-serif text-xl text-espresso">{item.value}</p>
              <p className="mt-1.5 text-[10px] leading-relaxed text-muted">{item.hint}</p>
            </div>
          )
        })}
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-12">
        <SectionCard
          title="Global feature importance"
          subtitle="Mean absolute grouped SHAP value on a reproducible held-out sample. Longer bars mean the feature moves the model more, not that it causes churn."
          className="lg:col-span-7"
          action={<span className="chip py-1 text-[9px]">{importance.length} grouped features</span>}
        >
          <div className="space-y-3">
            {importance.slice(0, 14).map((feature, index) => (
              <ImportanceRow key={feature.key} feature={feature} max={maxImportance} index={index} />
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-espresso/[0.06] pt-3 text-[9px] text-muted">
            <span>Total share represented: {percent(totalShare / 100, 1)}</span>
            <span>log-odds contribution · TreeSHAP</span>
          </div>
        </SectionCard>

        <div className="space-y-3 lg:col-span-5">
          <SectionCard title="Reading the attribution" subtitle="What SHAP can and cannot tell you.">
            <div className="space-y-3">
              {[
                {
                  title: 'It is a model explanation',
                  body: 'SHAP redistributes the model output among the inputs. If the model is wrong, the explanation faithfully describes a wrong decision.',
                },
                {
                  title: 'Association, not causation',
                  body: 'A positive contribution means the feature pushed this score up relative to the baseline. It does not prove that changing the feature would change real churn.',
                },
                {
                  title: 'Grouped for humans',
                  body: 'One-hot columns are summed back to their parent feature, so “Contract type” is one bar instead of three encoded columns.',
                },
                {
                  title: 'Sensitive fields are absent',
                  body: 'Gender and senior-citizen status are excluded from model inputs, so they cannot appear in SHAP. They are audited separately for fairness.',
                },
              ].map((item) => (
                <div key={item.title} className="rounded-2xl border border-espresso/[0.06] bg-ivory/40 p-3">
                  <p className="text-[11px] font-semibold text-espresso">{item.title}</p>
                  <p className="mt-1 text-[10px] leading-relaxed text-muted">{item.body}</p>
                </div>
              ))}
            </div>
          </SectionCard>

          <Callout tone="warning">
            <span className="flex items-start gap-2">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{data.data.caveat}</span>
            </span>
          </Callout>
        </div>
      </div>

      <SectionCard
        title="SHAP beeswarm"
        subtitle={`Each dot is one held-out customer. Horizontal position is the SHAP contribution; colour is the feature value (taupe low → espresso high). Sample n = ${number(beeswarm.sample_size)}.`}
        className="mt-3"
        action={<span className="chip py-1 text-[9px]">custom SVG · backend payload</span>}
      >
        {beeswarm.features.length === 0 ? (
          <p className="py-8 text-center text-xs text-muted">
            The beeswarm payload is empty. Re-run training to regenerate the SHAP sample.
          </p>
        ) : (
          <>
            <div className="space-y-1.5">
              {beeswarm.features.map((feature) => (
                <BeeswarmRow key={feature.key} feature={feature} />
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-espresso/[0.06] pt-3 text-[9px] text-muted">
              <span className="flex items-center gap-2">
                Feature value
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full" style={{ background: shade(0) }} />
                  low
                </span>
                <span className="h-1 w-16 rounded-full" style={{ background: `linear-gradient(90deg, ${shade(0)}, ${shade(0.5)}, ${shade(1)})` }} />
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full" style={{ background: shade(1) }} />
                  high
                </span>
              </span>
              <span>Hover a dot for its value and contribution.</span>
            </div>
          </>
        )}
      </SectionCard>

      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
        <SectionCard title="Precomputed importance plot" subtitle="Generated by the training pipeline and served by the API.">
          {plots.shap_importance ? (
            <img
              src={api.plotUrl(plots.shap_importance)}
              alt="Global SHAP feature importance plot from the training pipeline"
              className="w-full rounded-xl border border-espresso/[0.07] bg-white"
              loading="lazy"
            />
          ) : (
            <p className="py-8 text-center text-xs text-muted">Plot not available.</p>
          )}
        </SectionCard>
        <SectionCard title="Precomputed beeswarm plot" subtitle="The same sample rendered as a static evaluation artifact.">
          {plots.shap_beeswarm ? (
            <img
              src={api.plotUrl(plots.shap_beeswarm)}
              alt="SHAP beeswarm plot from the training pipeline"
              className="w-full rounded-xl border border-espresso/[0.07] bg-white"
              loading="lazy"
            />
          ) : (
            <p className="py-8 text-center text-xs text-muted">Plot not available.</p>
          )}
        </SectionCard>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
        <Callout>
          <span className="flex items-start gap-2">
            <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              <strong>Method.</strong> {data.data.method}
            </span>
          </span>
        </Callout>
        <Callout tone="success">
          <span className="flex items-start gap-2">
            <CircleHelp className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              <strong>Need a local explanation?</strong> Open any customer profile to see grouped SHAP drivers for
              that single profile, alongside the live prediction and recommendations.
              <Link to="/app/customers" className="ml-1 inline-flex items-center gap-1 font-semibold underline decoration-mocha/30">
                Browse customers <ArrowUpRight className="h-3 w-3" />
              </Link>
            </span>
          </span>
        </Callout>
      </div>
    </PageTransition>
  )
}
