import { Link } from 'react-router-dom'
import {
  ArrowUpRight,
  BookOpen,
  Braces,
  CheckCircle2,
  Code2,
  Database,
  ExternalLink,
  GitBranch,
  ShieldCheck,
  Sparkles,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react'
import { api } from '../lib/api'
import { useApi } from '../hooks/useApi'
import { usePreferences } from '../hooks/usePreferences'
import { PageHeader, PageTransition, SectionCard, Callout, Divider } from '../components/ui/Section'
import { ErrorPanel, Skeleton } from '../components/ui/States'
import { formatDate, number, percent, titleCase } from '../lib/format'

function MethodPill({ method }: { method: string }) {
  const tone: Record<string, string> = {
    GET: 'border-sage/30 bg-sage/10 text-[#5F6B54]',
    POST: 'border-taupe/40 bg-taupe/15 text-[#7E6049]',
    DELETE: 'border-clay/30 bg-clay/10 text-clay',
  }
  return (
    <span
      className={`inline-flex w-14 justify-center rounded-md border px-1.5 py-0.5 font-mono text-[9px] font-semibold tracking-wider ${tone[method] ?? 'border-espresso/10 bg-beige/30 text-muted'}`}
    >
      {method}
    </span>
  )
}

function PreferenceToggle({
  label,
  description,
  enabled,
  onChange,
}: {
  label: string
  description: string
  enabled: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!enabled)}
      className="flex w-full items-start justify-between gap-4 rounded-2xl border border-espresso/[0.08] bg-ivory/60 px-4 py-3.5 text-left transition-colors hover:border-mocha/30"
      aria-pressed={enabled}
    >
      <span>
        <span className="block text-[13px] font-semibold text-espresso">{label}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-muted">{description}</span>
      </span>
      {enabled ? (
        <ToggleRight className="mt-0.5 h-6 w-6 shrink-0 text-mocha" />
      ) : (
        <ToggleLeft className="mt-0.5 h-6 w-6 shrink-0 text-muted/60" />
      )}
    </button>
  )
}

export function Settings() {
  const project = useApi(api.getProject, [])
  const model = useApi(api.getModelInfo, [])
  const endpoints = useApi(api.getEndpoints, [])
  const { preferences, setPreference, reset } = usePreferences()

  if (project.loading && !project.data) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-24 w-full" />
        <div className="grid gap-5 lg:grid-cols-3">
          <Skeleton className="h-64 lg:col-span-2" />
          <Skeleton className="h-64" />
        </div>
      </div>
    )
  }

  if (project.error || !project.data) {
    return <ErrorPanel message={project.error ?? 'Project metadata is unavailable.'} onRetry={project.refetch} />
  }

  const data = project.data
  const info = model.data

  return (
    <PageTransition>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Project"
          title="Settings & about"
          description="How this workspace is built, what the model uses, and where the evidence lives. Everything shown in the app is computed from the saved pipeline and the IBM Telco dataset."
          actions={
            <a href={data.docs_url} target="_blank" rel="noreferrer" className="btn-secondary">
              <BookOpen className="h-4 w-4" />
              API docs
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          }
        />

        <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <SectionCard
            title="The project"
            subtitle="A portfolio-grade retention workspace built around a real, reproducible machine-learning pipeline."
          >
            <div className="flex flex-wrap items-start gap-5">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-espresso/10 bg-beige/30">
                <Sparkles className="h-6 w-6 text-mocha" />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="font-serif text-2xl text-espresso">CHURNÉ</h3>
                <p className="mt-1 text-xs font-medium uppercase tracking-[0.18em] text-mocha">
                  Customer intelligence & retention
                </p>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">
                  CHURNÉ turns a churn model into a working decision surface: calibration, segment
                  context, SHAP explanations, what-if simulation, rule-based retention actions and a
                  transparent ROI calculator. There are no mock predictions and no fabricated
                  customer testimonials — every number is derived from the dataset and the artifacts
                  produced by <code className="rounded bg-beige/50 px-1 py-0.5 font-mono text-[11px]">python -m ml.train</code>.
                </p>
              </div>
            </div>

            <Divider />

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">Model version</p>
                <p className="mt-1 break-all font-mono text-xs text-espresso">{data.project.model_version}</p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">Trained</p>
                <p className="mt-1 text-xs text-espresso">{formatDate(data.project.trained_at)}</p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">Algorithm</p>
                <p className="mt-1 text-xs text-espresso">
                  {data.model.name} · {data.model.algorithm}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">Decision threshold</p>
                <p className="mt-1 text-xs text-espresso">{percent(data.model.threshold, 0)}</p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">Customer rows</p>
                <p className="mt-1 text-xs text-espresso">{number(data.dataset.rows_after_cleaning)}</p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">Feedback records</p>
                <p className="mt-1 text-xs text-espresso">{number(data.feedback_records)}</p>
              </div>
            </div>

            <Divider />

            <div className="grid gap-3 sm:grid-cols-3">
              <a
                href={data.docs_url}
                target="_blank"
                rel="noreferrer"
                className="group rounded-2xl border border-espresso/[0.08] bg-ivory/60 px-4 py-3 transition-colors hover:border-mocha/30"
              >
                <Braces className="h-4 w-4 text-mocha" />
                <p className="mt-2 text-[13px] font-semibold text-espresso">Swagger UI</p>
                <p className="mt-0.5 text-[11px] text-muted">Try every endpoint</p>
              </a>
              <a
                href="/redoc"
                target="_blank"
                rel="noreferrer"
                className="group rounded-2xl border border-espresso/[0.08] bg-ivory/60 px-4 py-3 transition-colors hover:border-mocha/30"
              >
                <BookOpen className="h-4 w-4 text-mocha" />
                <p className="mt-2 text-[13px] font-semibold text-espresso">ReDoc</p>
                <p className="mt-0.5 text-[11px] text-muted">Readable reference</p>
              </a>
              <a
                href="/openapi.json"
                target="_blank"
                rel="noreferrer"
                className="group rounded-2xl border border-espresso/[0.08] bg-ivory/60 px-4 py-3 transition-colors hover:border-mocha/30"
              >
                <Code2 className="h-4 w-4 text-mocha" />
                <p className="mt-2 text-[13px] font-semibold text-espresso">OpenAPI</p>
                <p className="mt-0.5 text-[11px] text-muted">Machine-readable schema</p>
              </a>
            </div>
          </SectionCard>

          <div className="space-y-5">
            <SectionCard title="Display preferences" subtitle="Saved locally in this browser.">
              <div className="space-y-3">
                <PreferenceToggle
                  label="Disable 3D scenes"
                  description="Use the lightweight SVG and CSS fallbacks everywhere."
                  enabled={preferences.disable3D}
                  onChange={(value) => setPreference('disable3D', value)}
                />
                <PreferenceToggle
                  label="Reduce motion"
                  description="Minimise transitions and disable animated 3D canvases."
                  enabled={preferences.reduceMotion}
                  onChange={(value) => setPreference('reduceMotion', value)}
                />
                <button type="button" onClick={reset} className="btn-ghost w-full text-xs">
                  Reset to defaults
                </button>
              </div>
            </SectionCard>

            <SectionCard title="Governance" subtitle="Commitments enforced by the pipeline.">
              <ul className="space-y-3 text-xs leading-relaxed text-muted">
                <li className="flex gap-2.5">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sage" />
                  <span>
                    Sensitive fields excluded from model inputs:{' '}
                    <strong className="font-semibold text-espresso">
                      {data.governance.excluded_sensitive_features.join(', ')}
                    </strong>
                    .
                  </span>
                </li>
                <li className="flex gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-sage" />
                  <span>
                    Human review required:{' '}
                    <strong className="font-semibold text-espresso">
                      {data.governance.human_review_required ? 'yes' : 'no'}
                    </strong>
                    . Automatic retraining:{' '}
                    <strong className="font-semibold text-espresso">
                      {data.governance.automatic_retraining ? 'enabled' : 'disabled'}
                    </strong>
                    .
                  </span>
                </li>
                <li className="flex gap-2.5">
                  <GitBranch className="mt-0.5 h-4 w-4 shrink-0 text-mocha" />
                  <span>{data.governance.explanation_caveat}</span>
                </li>
              </ul>
            </SectionCard>
          </div>
        </div>

        {info && (
          <div className="grid gap-5 lg:grid-cols-2">
            <SectionCard
              title="Model inputs"
              subtitle={`${info.model.n_input_features} raw features expand to ${info.model.n_transformed_features} transformed features inside the pipeline.`}
            >
              <div className="flex flex-wrap gap-1.5">
                {info.model.input_features.map((feature) => (
                  <span
                    key={feature}
                    className="rounded-lg border border-espresso/10 bg-ivory/70 px-2 py-1 font-mono text-[10px] text-espresso/80"
                  >
                    {feature}
                  </span>
                ))}
              </div>
              <Divider />
              <div className="space-y-2 text-xs leading-relaxed text-muted">
                <p>
                  <span className="font-semibold text-espresso">Threshold method.</span>{' '}
                  {info.model.threshold_method}
                </p>
                <p>
                  <span className="font-semibold text-espresso">Selection.</span>{' '}
                  {info.model.selection_method}
                </p>
              </div>
            </SectionCard>

            <SectionCard title="Known limitations" subtitle="Read these before acting on any score.">
              <ol className="space-y-3">
                {info.model.limitations.map((limitation, index) => (
                  <li key={limitation} className="flex gap-3 text-xs leading-relaxed text-muted">
                    <span className="mt-0.5 font-mono text-[10px] text-taupe">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span>{limitation}</span>
                  </li>
                ))}
              </ol>
            </SectionCard>
          </div>
        )}

        <SectionCard
          title="Dataset & attribution"
          subtitle="The public IBM sample used to train, evaluate and demonstrate the workspace."
          action={
            <a
              href={data.attribution.source}
              target="_blank"
              rel="noreferrer"
              className="btn-ghost text-xs"
            >
              Source
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          }
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-espresso/[0.08] bg-ivory/60 p-4">
              <Database className="h-4 w-4 text-mocha" />
              <p className="mt-2 text-lg font-semibold text-espresso">{number(data.dataset.raw_rows)}</p>
              <p className="text-[11px] text-muted">Raw customer rows</p>
            </div>
            <div className="rounded-2xl border border-espresso/[0.08] bg-ivory/60 p-4">
              <p className="font-serif text-lg text-espresso">{percent(data.dataset.churn_rate)}</p>
              <p className="text-[11px] text-muted">Observed churn rate</p>
            </div>
            <div className="rounded-2xl border border-espresso/[0.08] bg-ivory/60 p-4">
              <p className="font-serif text-lg text-espresso">{number(data.dataset.train_rows)}</p>
              <p className="text-[11px] text-muted">Training rows</p>
            </div>
            <div className="rounded-2xl border border-espresso/[0.08] bg-ivory/60 p-4">
              <p className="font-serif text-lg text-espresso">{number(data.dataset.test_rows)}</p>
              <p className="text-[11px] text-muted">Held-out test rows</p>
            </div>
          </div>
          <p className="mt-4 text-xs leading-relaxed text-muted">{data.attribution.note}</p>
          <p className="mt-2 break-all font-mono text-[10px] text-muted/80">
            SHA-256 {data.dataset.sha256}
          </p>
        </SectionCard>

        <SectionCard
          title="API surface"
          subtitle={`Every view in this app calls the FastAPI backend under ${data.api_prefix}.`}
        >
          {endpoints.loading && !endpoints.data ? (
            <Skeleton className="h-52 w-full" />
          ) : endpoints.error ? (
            <Callout tone="warning">{endpoints.error}</Callout>
          ) : (
            <div className="grid gap-6 md:grid-cols-2">
              {endpoints.data?.groups.map((group) => (
                <div key={group.name}>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-mocha">
                    {group.name}
                  </p>
                  <ul className="space-y-1.5">
                    {group.endpoints.map((endpoint) => (
                      <li
                        key={`${endpoint.method}-${endpoint.path}`}
                        className="flex items-start gap-2.5 rounded-lg px-1.5 py-1 hover:bg-beige/20"
                      >
                        <MethodPill method={endpoint.method} />
                        <span className="min-w-0">
                          <span className="block break-all font-mono text-[11px] text-espresso">
                            {endpoint.path}
                          </span>
                          <span className="block text-[11px] leading-snug text-muted">
                            {endpoint.purpose}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-espresso/[0.08] bg-beige/20 px-5 py-4 text-xs text-muted">
          <p>
            Want the model evidence?{' '}
            <Link to="/app/model-health" className="font-semibold text-mocha hover:text-espresso">
              Open health & fairness
            </Link>{' '}
            or{' '}
            <Link to="/app/explainability" className="font-semibold text-mocha hover:text-espresso">
              read the explainability notes
            </Link>
            .
          </p>
          <p className="font-mono text-[10px]">API prefix {data.api_prefix} · {titleCase('portfolio build')}</p>
        </div>
      </div>
    </PageTransition>
  )
}
