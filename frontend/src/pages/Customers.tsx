import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Filter,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Upload,
  Users,
} from 'lucide-react'
import { api } from '../lib/api'
import type { RiskBand } from '../lib/api'
import { useApi, useDebounce } from '../hooks/useApi'
import { PageHeader, PageTransition, Callout } from '../components/ui/Section'
import { RiskBadge } from '../components/ui/Badges'
import { ProbabilityBar } from '../components/ui/Gauge'
import { EmptyPanel, ErrorPanel, Skeleton } from '../components/ui/States'
import { BulkUploadModal } from '../components/BulkUploadModal'
import { currencyPrecise, number } from '../lib/format'

const RISK_OPTIONS: Array<{ value: RiskBand | 'all'; label: string }> = [
  { value: 'all', label: 'All risk' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
]

const SORTS = [
  { value: 'risk_desc', label: 'Risk: high to low' },
  { value: 'risk_asc', label: 'Risk: low to high' },
  { value: 'tenure_desc', label: 'Tenure: longest' },
  { value: 'tenure_asc', label: 'Tenure: shortest' },
  { value: 'charges_desc', label: 'Charges: highest' },
  { value: 'charges_asc', label: 'Charges: lowest' },
  { value: 'id_asc', label: 'Customer ID' },
]

export function Customers() {
  const [searchParams, setSearchParams] = useSearchParams()
  const initialRisk = (searchParams.get('risk') as RiskBand | null) ?? 'all'
  const [search, setSearch] = useState(searchParams.get('search') ?? '')
  const [risk, setRisk] = useState<RiskBand | 'all'>(initialRisk)
  const [contract, setContract] = useState(searchParams.get('contract') ?? '')
  const [internet, setInternet] = useState(searchParams.get('internet') ?? '')
  const [segment, setSegment] = useState(searchParams.get('segment') ?? '')
  const [sort, setSort] = useState(searchParams.get('sort') ?? 'risk_desc')
  const [page, setPage] = useState(1)
  const [bulkOpen, setBulkOpen] = useState(false)
  const debouncedSearch = useDebounce(search, 350)

  const segments = useApi(api.getSegments, [])
  const { data, loading, error, refetch } = useApi(
    () =>
      api.getCustomers({
        search: debouncedSearch || undefined,
        risk: risk === 'all' ? undefined : risk,
        contract: contract || undefined,
        internet: internet || undefined,
        segment_id: segment || undefined,
        sort,
        page,
        page_size: 20,
      }),
    [debouncedSearch, risk, contract, internet, segment, sort, page],
  )

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch, risk, contract, internet, segment, sort])

  useEffect(() => {
    const next = new URLSearchParams()
    if (risk !== 'all') next.set('risk', risk)
    if (contract) next.set('contract', contract)
    if (internet) next.set('internet', internet)
    if (segment) next.set('segment', segment)
    if (sort !== 'risk_desc') next.set('sort', sort)
    if (search) next.set('search', search)
    setSearchParams(next, { replace: true })
    // Intentionally sync only stable filter values.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [risk, contract, internet, segment, sort, search])

  const pageNumbers = useMemo(() => {
    if (!data) return []
    const total = data.pages
    const start = Math.max(1, Math.min(page - 2, total - 4))
    const end = Math.min(total, start + 4)
    return Array.from({ length: Math.max(0, end - start + 1) }, (_, index) => start + index)
  }, [data, page])

  const activeFilters = [
    risk !== 'all' ? `risk: ${risk}` : null,
    contract ? `contract: ${contract}` : null,
    internet ? `internet: ${internet}` : null,
    segment ? `segment: ${segments.data?.segments.find((item) => String(item.segment_id) === segment)?.name ?? segment}` : null,
    debouncedSearch ? `search: “${debouncedSearch}”` : null,
  ].filter(Boolean)

  const resetFilters = () => {
    setSearch('')
    setRisk('all')
    setContract('')
    setInternet('')
    setSegment('')
    setSort('risk_desc')
    setPage(1)
  }

  return (
    <PageTransition>
      <PageHeader
        eyebrow="Customer intelligence"
        title="Every customer, with context."
        description="Search and filter the scored customer book. Predictions are computed by the saved model; observed labels come from the public dataset and are shown for retrospective context."
        actions={
          <>
            <button onClick={() => setBulkOpen(true)} className="btn-secondary">
              <Upload className="h-4 w-4" /> Bulk CSV
            </button>
            <Link to="/app/universe" className="btn-primary">
              <Users className="h-4 w-4" /> Visual universe
            </Link>
          </>
        }
      />

      <div className="mt-6 card p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted/70" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by customer ID or segment…"
              className="input pl-10"
              aria-label="Search customers"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-full border border-espresso/10 bg-ivory/70 p-1">
              {RISK_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  onClick={() => setRisk(option.value)}
                  className={`rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${
                    risk === option.value
                      ? 'bg-espresso text-cream shadow-sm'
                      : 'text-muted hover:bg-beige/40 hover:text-espresso'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <button
              onClick={resetFilters}
              className="btn-ghost text-[11px]"
              title="Reset filters"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
            <Filter className="h-3 w-3" /> Filters
          </span>
          <select value={contract} onChange={(event) => setContract(event.target.value)} className="input w-auto py-1.5 text-[11px]">
            <option value="">All contracts</option>
            <option value="Month-to-month">Month-to-month</option>
            <option value="One year">One year</option>
            <option value="Two year">Two year</option>
          </select>
          <select value={internet} onChange={(event) => setInternet(event.target.value)} className="input w-auto py-1.5 text-[11px]">
            <option value="">All internet</option>
            <option value="DSL">DSL</option>
            <option value="Fiber optic">Fiber optic</option>
            <option value="No">No internet</option>
          </select>
          <select value={segment} onChange={(event) => setSegment(event.target.value)} className="input w-auto py-1.5 text-[11px]">
            <option value="">All segments</option>
            {(segments.data?.segments ?? []).map((item) => (
              <option key={item.segment_id} value={item.segment_id}>
                {item.name}
              </option>
            ))}
          </select>
          <select value={sort} onChange={(event) => setSort(event.target.value)} className="input ml-auto w-auto py-1.5 text-[11px]">
            {SORTS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </div>

        {activeFilters.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-espresso/[0.06] pt-3">
            <SlidersHorizontal className="h-3 w-3 text-mocha" />
            {activeFilters.map((filter) => (
              <span key={filter} className="chip py-0.5 text-[9px]">{filter}</span>
            ))}
            <span className="text-[9px] text-muted">
              {data ? `${number(data.total)} matching customers` : 'Applying filters…'}
            </span>
          </div>
        )}
      </div>

      {error && <ErrorPanel message={error} onRetry={refetch} className="mt-4" />}

      {!error && (
        <div className="mt-4 card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-espresso/[0.06] px-5 py-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">Customer book</p>
              <p className="mt-0.5 text-[11px] text-muted">
                {data
                  ? `Showing ${number((data.page - 1) * data.page_size + 1)}–${number(
                      Math.min(data.page * data.page_size, data.total),
                    )} of ${number(data.total)}`
                  : 'Loading scored records…'}
              </p>
            </div>
            <span className="chip">
              <span className="h-1.5 w-1.5 rounded-full bg-sage" />
              Live model scores
            </span>
          </div>

          {loading && !data ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 8 }).map((_, index) => (
                <Skeleton key={index} className="h-11 w-full" />
              ))}
            </div>
          ) : data && data.items.length === 0 ? (
            <EmptyPanel
              title="No customers matched"
              description="Try a broader search or reset the filters. The full book contains 7,043 records."
              action={
                <button onClick={resetFilters} className="btn-secondary">
                  <RotateCcw className="h-3.5 w-3.5" /> Reset filters
                </button>
              }
              className="border-0 shadow-none"
            />
          ) : data ? (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[940px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-espresso/[0.06] bg-ivory/60">
                      <th className="table-header px-5 py-3">Customer</th>
                      <th className="table-header px-4 py-3">Segment</th>
                      <th className="table-header px-4 py-3">Tenure</th>
                      <th className="table-header px-4 py-3">Monthly</th>
                      <th className="table-header px-4 py-3">Contract</th>
                      <th className="table-header px-4 py-3">Observed</th>
                      <th className="table-header w-[200px] px-4 py-3">Estimated risk</th>
                      <th className="table-header px-5 py-3 text-right">Profile</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((customer) => (
                      <tr
                        key={customer.customerID}
                        className="group border-b border-espresso/[0.04] transition hover:bg-beige/15"
                      >
                        <td className="px-5 py-3">
                          <Link
                            to={`/app/customers/${customer.customerID}`}
                            className="font-mono text-[11px] font-semibold text-espresso transition hover:text-mocha"
                          >
                            {customer.customerID}
                          </Link>
                          <div className="mt-1">
                            <RiskBadge band={customer.risk_band} label={customer.risk_label} dot={false} />
                          </div>
                        </td>
                        <td className="px-4 py-3 text-muted">{customer.segment_name}</td>
                        <td className="px-4 py-3 text-muted">{customer.tenure} mo</td>
                        <td className="px-4 py-3 text-muted">{currencyPrecise(customer.MonthlyCharges)}</td>
                        <td className="px-4 py-3 text-muted">{customer.Contract}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                              customer.actual_churn
                                ? 'border-clay/25 bg-clay/[0.06] text-clay'
                                : 'border-sage/25 bg-sage/[0.06] text-[#5F6B54]'
                            }`}
                          >
                            <span className={`h-1 w-1 rounded-full ${customer.actual_churn ? 'bg-clay' : 'bg-sage'}`} />
                            {customer.actual_churn ? 'Churned' : 'Stayed'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <ProbabilityBar value={customer.predicted_probability} />
                        </td>
                        <td className="px-5 py-3 text-right">
                          <Link
                            to={`/app/customers/${customer.customerID}`}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-mocha transition group-hover:text-espresso"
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
                {data.items.map((customer) => (
                  <Link
                    key={customer.customerID}
                    to={`/app/customers/${customer.customerID}`}
                    className="block px-4 py-3.5 transition hover:bg-beige/15"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-mono text-[11px] font-semibold text-espresso">{customer.customerID}</p>
                        <p className="mt-0.5 text-[10px] text-muted">
                          {customer.segment_name} · {customer.tenure} mo · {currencyPrecise(customer.MonthlyCharges)}/mo
                        </p>
                      </div>
                      <RiskBadge band={customer.risk_band} label={customer.risk_label} dot={false} />
                    </div>
                    <div className="mt-2.5 flex items-center gap-3">
                      <ProbabilityBar value={customer.predicted_probability} className="flex-1" />
                      <span className="text-[10px] text-muted">{customer.Contract}</span>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[10px]">
                      <span className={customer.actual_churn ? 'text-clay' : 'text-[#5F6B54]'}>
                        Observed: {customer.actual_churn ? 'churned' : 'stayed'}
                      </span>
                      <span className="flex items-center gap-1 font-semibold text-mocha">
                        Inspect <ArrowUpRight className="h-3 w-3" />
                      </span>
                    </div>
                  </Link>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-espresso/[0.06] px-4 py-3">
                <p className="text-[10px] text-muted">
                  Page {data.page} of {data.pages} · {number(data.total)} records
                </p>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setPage((current) => Math.max(1, current - 1))}
                    disabled={page <= 1}
                    className="btn-ghost px-2 py-1.5 text-[11px]"
                    aria-label="Previous page"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </button>
                  {pageNumbers.map((pageNumber) => (
                    <button
                      key={pageNumber}
                      onClick={() => setPage(pageNumber)}
                      className={`min-w-[28px] rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                        pageNumber === page
                          ? 'bg-espresso text-cream'
                          : 'text-muted hover:bg-beige/40 hover:text-espresso'
                      }`}
                    >
                      {pageNumber}
                    </button>
                  ))}
                  <button
                    onClick={() => setPage((current) => Math.min(data.pages, current + 1))}
                    disabled={page >= data.pages}
                    className="btn-ghost px-2 py-1.5 text-[11px]"
                    aria-label="Next page"
                  >
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </>
          ) : null}
        </div>
      )}

      <Callout className="mt-4">
        <strong>Reading the table.</strong> “Observed” is the historical dataset label and is never used as a model
        input. “Estimated risk” is the saved pipeline's probability for that customer profile. A high score is a
        prioritisation signal, not a verdict.
      </Callout>

      <BulkUploadModal open={bulkOpen} onClose={() => setBulkOpen(false)} />
    </PageTransition>
  )
}
