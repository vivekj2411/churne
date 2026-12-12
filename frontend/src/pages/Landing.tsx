import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  ArrowRight,
  ArrowUpRight,
  BrainCircuit,
  Calculator,
  Database,
  Orbit,
  ScanSearch,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Users,
} from 'lucide-react'
import { Brand } from '../components/Brand'
import { HeroCanvas } from '../components/three/HeroCanvas'
import { useApi } from '../hooks/useApi'
import { api } from '../lib/api'
import { number, percent } from '../lib/format'

const reveal = {
  initial: { opacity: 0, y: 18 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-70px' },
  transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] as const },
}

const features = [
  {
    icon: BrainCircuit,
    title: 'Prediction with a reason',
    body: 'A tuned scikit-learn pipeline scores every customer, with calibrated probabilities and a holdout evaluation — not a hardcoded demo table.',
    foot: 'Live model · no mock predictions',
  },
  {
    icon: ScanSearch,
    title: 'Explanations in plain language',
    body: 'SHAP values are grouped back into business features, so contract type or support coverage can be understood without reading one-hot columns.',
    foot: 'TreeSHAP · association, not causation',
  },
  {
    icon: SlidersHorizontal,
    title: 'What-if before you act',
    body: 'Change contract, charges or support services and watch the live model recalculate. Every scenario is clearly labelled as hypothetical.',
    foot: 'Instant re-scoring',
  },
  {
    icon: Calculator,
    title: 'Retention economics, exposed',
    body: 'Revenue at risk, intervention cost, retained value and break-even assumptions are all editable and reconciled in the open.',
    foot: 'Assumptions always visible',
  },
]

const pages = [
  { to: '/app', label: 'Analytics overview', desc: 'Risk distribution, cohorts and revenue exposure.', icon: Users },
  { to: '/app/customers', label: 'Customer intelligence', desc: 'Search, filter and inspect 7,043 scored profiles.', icon: ScanSearch },
  { to: '/app/universe', label: 'Customer universe', desc: 'An interactive 3D segmentation built from real scores.', icon: Orbit },
  { to: '/app/simulator', label: 'What-if simulator', desc: 'Test retention levers against the live model.', icon: SlidersHorizontal },
  { to: '/app/explainability', label: 'Explainability', desc: 'Global SHAP importance and a custom beeswarm.', icon: Sparkles },
  { to: '/app/model-health', label: 'Model health', desc: 'Calibration, fairness, drift and limitations.', icon: ShieldCheck },
]

export function Landing() {
  const modelInfo = useApi(api.getModelInfo, [])
  const metrics = useApi(api.getModelMetrics, [])
  const dash = useApi(api.getDashboard, [])
  const test = metrics.data?.final_test
  const dataset = modelInfo.data?.dataset
  const comparisonCount = metrics.data?.comparison.length ?? 0

  return (
    <div className="grain min-h-screen overflow-hidden bg-ivory">
      <header className="relative z-30">
        <div className="mx-auto flex h-[76px] max-w-[1400px] items-center justify-between px-5 sm:px-8">
          <Brand />
          <nav className="hidden items-center gap-7 text-xs font-medium text-muted md:flex">
            <a href="#platform" className="transition hover:text-espresso">Platform</a>
            <a href="#model" className="transition hover:text-espresso">Model</a>
            <a href="#responsible" className="transition hover:text-espresso">Responsible AI</a>
            <Link to="/app/settings" className="transition hover:text-espresso">About</Link>
          </nav>
          <Link to="/app" className="btn-primary">
            Open the demo
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </header>

      <section className="page-gradient relative">
        <div className="mx-auto grid max-w-[1400px] grid-cols-1 items-center gap-6 px-5 pb-10 pt-6 sm:px-8 lg:min-h-[660px] lg:grid-cols-[1.02fr_1fr] lg:gap-2 lg:pb-8 lg:pt-2">
          <div className="relative z-10 max-w-[620px]">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="inline-flex items-center gap-2 rounded-full border border-espresso/10 bg-cream/70 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-mocha backdrop-blur"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-sage" />
              AI customer intelligence · live model
            </motion.div>
            <motion.h1
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.08 }}
              className="mt-6 text-[42px] leading-[1.02] text-espresso sm:text-[58px] lg:text-[66px]"
            >
              Know who is drifting
              <br />
              <span className="italic text-mocha">before</span> they leave.
            </motion.h1>
            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.16 }}
              className="mt-6 max-w-[510px] text-[15px] leading-[1.8] text-muted"
            >
              CHURNÉ turns a real churn model into a working retention workspace:
              calibrated risk, SHAP explanations, what-if planning and auditable
              business rules — all in one warm, considered interface.
            </motion.p>
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.24 }}
              className="mt-8 flex flex-wrap items-center gap-3"
            >
              <Link to="/app" className="btn-primary px-6 py-3">
                Open intelligence workspace
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/app/universe" className="btn-secondary px-6 py-3">
                <Orbit className="h-4 w-4" />
                Explore the 3D universe
              </Link>
            </motion.div>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.7, delay: 0.35 }}
              className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-[10px] text-muted/85"
            >
              <span className="flex items-center gap-1.5">
                <Database className="h-3 w-3" /> IBM Telco dataset
              </span>
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="h-3 w-3" /> Protected attributes excluded
              </span>
              <span className="flex items-center gap-1.5">
                <Sparkles className="h-3 w-3" /> SHAP explainability
              </span>
            </motion.div>
          </div>

          <div className="relative h-[420px] sm:h-[500px] lg:h-[600px]">
            <HeroCanvas />
            <div className="absolute right-3 top-4 hidden rounded-2xl border border-espresso/10 bg-cream/80 px-3.5 py-2.5 shadow-card backdrop-blur-md sm:block">
              <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-muted">Model status</p>
              <p className="mt-1 flex items-center gap-1.5 text-[11px] font-semibold text-espresso">
                <span className="h-1.5 w-1.5 rounded-full bg-sage" />
                {modelInfo.data ? 'Live · calibrated' : 'Connecting…'}
              </p>
              <p className="mt-1 font-mono text-[8px] text-muted">
                {modelInfo.data?.project.model_version ?? 'artifacts loading'}
              </p>
            </div>
            <div className="absolute bottom-5 left-2 rounded-2xl border border-espresso/10 bg-cream/80 px-3.5 py-2.5 shadow-card backdrop-blur-md">
              <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-muted">Estimated churn</p>
              <p className="mt-0.5 font-serif text-xl text-espresso">
                {dash.data ? percent(dash.data.totals.observed_churn_rate) : '—'}
              </p>
              <p className="text-[9px] text-muted">observed in the training data</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 mx-auto max-w-[1400px] px-5 pb-10 sm:px-8">
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-espresso/10 bg-espresso/10 lg:grid-cols-4">
            {[
              {
                label: 'Customers scored',
                value: dataset ? number(dataset.rows_after_cleaning) : '—',
                hint: 'public IBM Telco records',
              },
              {
                label: 'Observed churn',
                value: dataset ? percent(dataset.churn_rate) : '—',
                hint: dataset ? `${number(dataset.churn_count)} churned customers` : 'real dataset',
              },
              {
                label: 'Holdout ROC-AUC',
                value: test?.roc_auc ? test.roc_auc.toFixed(3) : '—',
                hint: 'separate 20% test split',
              },
              {
                label: 'Models compared',
                value: comparisonCount ? `${comparisonCount}` : '—',
                hint: 'selected on validation',
              },
            ].map((stat) => (
              <div key={stat.label} className="bg-cream/85 px-5 py-4 backdrop-blur">
                <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-muted">{stat.label}</p>
                <p className="mt-1 font-serif text-[26px] leading-none text-espresso">{stat.value}</p>
                <p className="mt-1.5 text-[10px] text-muted/80">{stat.hint}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="platform" className="mx-auto max-w-[1400px] px-5 py-16 sm:px-8 lg:py-24">
        <motion.div {...reveal} className="max-w-2xl">
          <p className="eyebrow">The platform</p>
          <h2 className="mt-3 text-[34px] leading-[1.12] text-espresso sm:text-[44px]">
            A retention system,
            <br />
            not another dashboard.
          </h2>
          <p className="mt-4 text-sm leading-[1.85] text-muted">
            Four connected capabilities turn a probability into a decision: understand the risk,
            explain the score, test a lever, and cost the action. Every number comes from the
            trained pipeline or from assumptions you can see.
          </p>
        </motion.div>

        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((feature, index) => {
            const Icon = feature.icon
            return (
              <motion.article
                key={feature.title}
                {...reveal}
                transition={{ ...reveal.transition, delay: index * 0.06 }}
                className="card card-hover group flex flex-col p-5"
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-2xl border border-espresso/10 bg-ivory p-2.5 text-mocha">
                    <Icon className="h-[18px] w-[18px]" strokeWidth={1.6} />
                  </span>
                  <span className="font-mono text-[10px] text-muted/60">0{index + 1}</span>
                </div>
                <h3 className="mt-5 font-serif text-lg text-espresso">{feature.title}</h3>
                <p className="mt-2 flex-1 text-xs leading-[1.8] text-muted">{feature.body}</p>
                <p className="mt-4 border-t border-espresso/[0.06] pt-3 text-[9px] font-semibold uppercase tracking-[0.12em] text-mocha/80">
                  {feature.foot}
                </p>
              </motion.article>
            )
          })}
        </div>
      </section>

      <section id="model" className="border-y border-espresso/[0.07] bg-beige/20">
        <div className="mx-auto grid max-w-[1400px] grid-cols-1 gap-10 px-5 py-16 sm:px-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:py-24">
          <motion.div {...reveal}>
            <p className="eyebrow">The model lab</p>
            <h2 className="mt-3 text-[34px] leading-[1.12] text-espresso sm:text-[44px]">
              Reproducible under
              <br />
              the surface.
            </h2>
            <p className="mt-4 text-sm leading-[1.85] text-muted">
              Cleaning and EDA happen first. All preprocessing lives inside the saved
              scikit-learn pipeline, and a stratified 80/20 split keeps the holdout
              untouched through five-fold cross-validation and hyperparameter search.
              The final model is chosen on out-of-fold predictions — the holdout is read once.
            </p>
            <ul className="mt-6 space-y-3">
              {[
                'Preprocessing inside the pipeline to prevent leakage',
                'Four algorithms compared with ROC-AUC, PR-AUC, F1 and calibration',
                'Threshold tuned on out-of-fold predictions, not the test set',
                'Gender and senior-citizen status excluded from model inputs',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-xs leading-relaxed text-muted">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-mocha" />
                  {item}
                </li>
              ))}
            </ul>
            <Link to="/app/model-health" className="btn-secondary mt-7">
              Inspect model health
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </motion.div>

          <motion.div {...reveal} transition={{ ...reveal.transition, delay: 0.12 }} className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-espresso/[0.07] px-5 py-4">
              <div>
                <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-muted">Model card</p>
                <h3 className="mt-1 font-serif text-lg text-espresso">
                  {modelInfo.data?.model.algorithm ?? 'Loading model…'}
                </h3>
              </div>
              <span className="chip border-sage/30 bg-sage/10 text-[#5F6B54]">
                <span className="h-1.5 w-1.5 rounded-full bg-sage" /> Evaluated
              </span>
            </div>
            <div className="grid grid-cols-2 gap-px bg-espresso/[0.06] sm:grid-cols-3">
              {[
                { label: 'ROC-AUC', value: test?.roc_auc?.toFixed(3) ?? '—' },
                { label: 'PR-AUC', value: test?.pr_auc?.toFixed(3) ?? '—' },
                { label: 'Precision', value: test ? percent(test.precision) : '—' },
                { label: 'Recall', value: test ? percent(test.recall) : '—' },
                { label: 'F1', value: test?.f1?.toFixed(3) ?? '—' },
                { label: 'Brier', value: test?.brier?.toFixed(3) ?? '—' },
              ].map((metric) => (
                <div key={metric.label} className="bg-cream px-4 py-4">
                  <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-muted">{metric.label}</p>
                  <p className="mt-1 font-serif text-xl text-espresso">{metric.value}</p>
                </div>
              ))}
            </div>
            <div className="border-t border-espresso/[0.06] px-5 py-4">
              <div className="flex items-center justify-between text-[10px] text-muted">
                <span>Decision threshold</span>
                <span className="font-semibold text-espresso">
                  {modelInfo.data ? modelInfo.data.model.threshold.toFixed(2) : '—'}
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-beige">
                <div
                  className="h-full rounded-full bg-mocha"
                  style={{ width: `${(modelInfo.data?.model.threshold ?? 0) * 100}%` }}
                />
              </div>
              <p className="mt-3 text-[10px] leading-relaxed text-muted">
                {test
                  ? `At this threshold, precision is ${percent(test.precision)} and recall is ${percent(test.recall)}. The threshold is a policy choice, not a universal optimum.`
                  : 'Threshold and model choice are documented in the model card.'}
              </p>
              <p className="mt-2 text-[10px] leading-relaxed text-muted">
                {modelInfo.data?.model.selection_note ??
                  'The holdout is read once after model and threshold selection.'}
              </p>
            </div>
            <div className="flex items-center justify-between border-t border-espresso/[0.06] bg-ivory/60 px-5 py-3 text-[9px] text-muted">
              <span className="flex items-center gap-1.5">
                <Database className="h-3 w-3" />
                {dataset ? `${number(dataset.rows_after_cleaning)} rows · ${number(dataset.train_rows)} train / ${number(dataset.test_rows)} test` : 'Dataset metadata'}
              </span>
              <span>{modelInfo.data?.project.training_date_display ?? ''}</span>
            </div>
          </motion.div>
        </div>
      </section>

      <section id="responsible" className="mx-auto max-w-[1400px] px-5 py-16 sm:px-8 lg:py-24">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[0.82fr_1.18fr]">
          <motion.div {...reveal}>
            <p className="eyebrow">Responsible by design</p>
            <h2 className="mt-3 text-[34px] leading-[1.12] text-espresso sm:text-[44px]">
              A model should
              <br />
              show its work.
            </h2>
            <p className="mt-4 text-sm leading-[1.85] text-muted">
              Explainability, fairness auditing and human review are part of the product,
              not an afterthought. The interface consistently separates what the model
              estimates from what a business chooses to do.
            </p>
            <Link to="/app/model-health" className="btn-secondary mt-7">
              Review governance
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </motion.div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[
              {
                title: 'Protected attributes excluded',
                body: 'Gender and senior-citizen status are never model inputs. They are used only to audit outcomes after prediction.',
                icon: ShieldCheck,
              },
              {
                title: 'Associations, not causes',
                body: 'SHAP values explain model behaviour. The UI never claims that changing a feature will cause a customer to stay.',
                icon: ScanSearch,
              },
              {
                title: 'Feedback is quarantined',
                body: 'Observed outcomes live in a separate ledger. The production model never retrains itself on unverified feedback.',
                icon: Database,
              },
              {
                title: 'Human decision required',
                body: 'Recommendations are deterministic, reviewable business rules — not automated actions or guarantees.',
                icon: Users,
              },
            ].map((item, index) => {
              const Icon = item.icon
              return (
                <motion.div
                  key={item.title}
                  {...reveal}
                  transition={{ ...reveal.transition, delay: index * 0.06 }}
                  className="rounded-2xl border border-espresso/10 bg-cream/70 p-5"
                >
                  <Icon className="h-4 w-4 text-mocha" strokeWidth={1.7} />
                  <h3 className="mt-3 font-serif text-base text-espresso">{item.title}</h3>
                  <p className="mt-1.5 text-[11px] leading-[1.75] text-muted">{item.body}</p>
                </motion.div>
              )
            })}
          </div>
        </div>
      </section>

      <section className="border-t border-espresso/[0.07] bg-cream/60">
        <div className="mx-auto max-w-[1400px] px-5 py-16 sm:px-8 lg:py-20">
          <motion.div {...reveal} className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="eyebrow">Explore</p>
              <h2 className="mt-3 text-[32px] leading-tight text-espresso sm:text-[40px]">Walk through the workspace.</h2>
            </div>
            <Link to="/app" className="btn-primary">
              Enter the demo
              <ArrowRight className="h-4 w-4" />
            </Link>
          </motion.div>
          <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {pages.map((page, index) => {
              const Icon = page.icon
              return (
                <motion.div key={page.to} {...reveal} transition={{ ...reveal.transition, delay: index * 0.04 }}>
                  <Link
                    to={page.to}
                    className="group flex h-full items-start gap-3 rounded-2xl border border-espresso/10 bg-ivory/80 p-4 transition-all duration-300 hover:-translate-y-0.5 hover:bg-cream hover:shadow-card"
                  >
                    <span className="rounded-xl border border-espresso/10 bg-cream p-2 text-mocha">
                      <Icon className="h-4 w-4" strokeWidth={1.7} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-espresso">{page.label}</span>
                        <ArrowUpRight className="h-3.5 w-3.5 text-muted transition group-hover:text-mocha" />
                      </span>
                      <span className="mt-1 block text-[11px] leading-relaxed text-muted">{page.desc}</span>
                    </span>
                  </Link>
                </motion.div>
              )
            })}
          </div>
        </div>
      </section>

      <section className="relative overflow-hidden border-t border-espresso/[0.07]">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_120%,rgba(150,116,90,0.24),transparent_55%)]" />
        <div className="relative mx-auto flex max-w-[1400px] flex-col items-center px-5 py-20 text-center sm:px-8">
          <p className="eyebrow">Decision support, with receipts</p>
          <h2 className="mt-4 max-w-2xl text-[36px] leading-[1.1] text-espresso sm:text-[48px]">
            Retention is a decision.
            <br />
            <span className="italic text-mocha">Make it legible.</span>
          </h2>
          <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted">
            A complete portfolio build: real ML pipeline, FastAPI service, explainable
            predictions, interactive 3D and a business-facing workspace.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link to="/app" className="btn-primary px-6 py-3">
              Open the workspace
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link to="/app/settings" className="btn-secondary px-6 py-3">
              Project information
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-espresso/[0.07] bg-cream/70">
        <div className="mx-auto flex max-w-[1400px] flex-col gap-4 px-5 py-8 text-[10px] text-muted sm:px-8 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <Brand />
            <span className="hidden sm:block">· Customer intelligence & retention</span>
          </div>
          <p className="max-w-xl leading-relaxed">
            Dataset: IBM Telco Customer Churn (public sample). Predictions are model estimates,
            not guarantees; ROI figures are hypothetical. Built as an AI/ML portfolio project.
          </p>
          <div className="flex items-center gap-4">
            <Link to="/app/model-health" className="transition hover:text-espresso">Model card</Link>
            <a href="/docs" className="transition hover:text-espresso">API docs</a>
          </div>
        </div>
      </footer>
    </div>
  )
}
