import { useRef, useState } from 'react'
import { AlertTriangle, Check, Download, FileSpreadsheet, Upload, X } from 'lucide-react'
import { api, REQUIRED_CSV_COLUMNS } from '../lib/api'
import type { BulkResponse } from '../lib/api'
import { useToast } from './ui/Toast'
import { Modal } from './ui/Modal'
import { RiskBadge } from './ui/Badges'
import { Callout } from './ui/Section'
import { compactCurrency, number, percent } from '../lib/format'

const SAMPLE_ROWS = [
  {
    customerID: '7590-VHVEG',
    Partner: 'No',
    Dependents: 'No',
    tenure: 1,
    PhoneService: 'Yes',
    MultipleLines: 'No',
    InternetService: 'DSL',
    OnlineSecurity: 'No',
    OnlineBackup: 'Yes',
    DeviceProtection: 'No',
    TechSupport: 'No',
    StreamingTV: 'No',
    StreamingMovies: 'No',
    Contract: 'Month-to-month',
    PaperlessBilling: 'Yes',
    PaymentMethod: 'Electronic check',
    MonthlyCharges: 29.85,
    TotalCharges: 29.85,
  },
  {
    customerID: '5575-GNVDE',
    Partner: 'No',
    Dependents: 'No',
    tenure: 34,
    PhoneService: 'Yes',
    MultipleLines: 'No',
    InternetService: 'DSL',
    OnlineSecurity: 'Yes',
    OnlineBackup: 'No',
    DeviceProtection: 'Yes',
    TechSupport: 'No',
    StreamingTV: 'No',
    StreamingMovies: 'No',
    Contract: 'One year',
    PaperlessBilling: 'No',
    PaymentMethod: 'Mailed check',
    MonthlyCharges: 56.95,
    TotalCharges: 1889.5,
  },
]

function downloadFile(content: string, filename: string, type = 'text/csv;charset=utf-8') {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

function templateCsv(): string {
  const header = REQUIRED_CSV_COLUMNS.join(',')
  const rows = SAMPLE_ROWS.map((row) =>
    REQUIRED_CSV_COLUMNS.map((column) => String(row[column as keyof typeof row] ?? '')).join(','),
  )
  return [header, ...rows].join('\n')
}

function resultsCsv(result: BulkResponse): string {
  const header = [
    'row',
    'customerID',
    'probability',
    'predicted_label',
    'risk_band',
    'segment_name',
    'tenure',
    'MonthlyCharges',
    'Contract',
  ].join(',')
  const rows = result.predictions.map((item) =>
    [
      item.row,
      item.customerID ?? '',
      item.probability,
      item.predicted_label,
      item.risk_band,
      item.segment_name ?? '',
      item.tenure ?? '',
      item.MonthlyCharges ?? '',
      item.Contract ?? '',
    ].join(','),
  )
  return [header, ...rows].join('\n')
}

export function BulkUploadModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { pushToast } = useToast()
  const inputRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [dragging, setDragging] = useState(false)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<BulkResponse | null>(null)
  const [error, setError] = useState<string | null>(null)

  const reset = () => {
    setFile(null)
    setResult(null)
    setError(null)
    setLoading(false)
    if (inputRef.current) inputRef.current.value = ''
  }

  const close = () => {
    onClose()
    window.setTimeout(reset, 250)
  }

  const pickFile = (selected: File | null) => {
    setError(null)
    setResult(null)
    if (!selected) return
    if (!selected.name.toLowerCase().endsWith('.csv')) {
      setError('Please choose a .csv file.')
      return
    }
    if (selected.size > 8 * 1024 * 1024) {
      setError('The CSV must be smaller than 8 MB.')
      return
    }
    setFile(selected)
  }

  const upload = async () => {
    if (!file) return
    setLoading(true)
    setError(null)
    try {
      const response = await api.bulkUpload(file)
      setResult(response)
      pushToast(
        `${response.valid_rows} of ${response.total_rows} rows scored with the live model.`,
        response.invalid_rows > 0 ? 'info' : 'success',
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk scoring failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={close}
      title="Bulk customer scoring"
      description="Upload a CSV and score up to 2,000 records with the saved ML pipeline. No predictions are simulated or hardcoded."
      size="xl"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-muted">
            Template columns: {REQUIRED_CSV_COLUMNS.length}. <span className="font-semibold text-espresso">customerID</span> and{' '}
            <span className="font-semibold text-espresso">TotalCharges</span> are optional; the remaining model fields are required.
          </p>
          <button
            onClick={() => downloadFile(templateCsv(), 'churne_bulk_template.csv')}
            className="btn-secondary px-3 py-1.5 text-[11px]"
          >
            <Download className="h-3.5 w-3.5" />
            Template
          </button>
        </div>

        <div
          onDragOver={(event) => {
            event.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault()
            setDragging(false)
            pickFile(event.dataTransfer.files[0] ?? null)
          }}
          className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-5 py-8 text-center transition ${
            dragging ? 'border-mocha bg-beige/35' : 'border-espresso/15 bg-ivory/60'
          }`}
        >
          <FileSpreadsheet className="h-7 w-7 text-mocha/80" strokeWidth={1.4} />
          <p className="mt-3 text-sm font-semibold text-espresso">
            {file ? file.name : 'Drop a customer CSV here'}
          </p>
          <p className="mt-1 text-[10px] text-muted">
            {file ? `${(file.size / 1024).toFixed(0)} KB selected` : 'CSV only · up to 8 MB · 2,000 rows'}
          </p>
          <div className="mt-3 flex items-center gap-2">
            <button onClick={() => inputRef.current?.click()} className="btn-secondary px-3.5 py-1.5 text-[11px]">
              <Upload className="h-3.5 w-3.5" />
              Choose file
            </button>
            {file && (
              <button onClick={reset} className="btn-ghost text-[11px]">
                <X className="h-3.5 w-3.5" /> Clear
              </button>
            )}
          </div>
          <input
            ref={inputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(event) => pickFile(event.target.files?.[0] ?? null)}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[10px] leading-relaxed text-muted">
            Categorical fields must use dataset values, e.g. <span className="font-mono">Month-to-month</span>,{' '}
            <span className="font-mono">Fiber optic</span>. Blank or omitted <span className="font-mono">TotalCharges</span> is imputed by the pipeline (0.0 for tenure 0).
          </p>
          <button onClick={upload} disabled={!file || loading} className="btn-primary">
            {loading ? 'Scoring…' : 'Score CSV'}
            {!loading && <Check className="h-3.5 w-3.5" />}
          </button>
        </div>

        {error && (
          <Callout tone="warning">
            <span className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {error}
            </span>
          </Callout>
        )}

        {result && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { label: 'Rows scored', value: number(result.valid_rows) },
                { label: 'Invalid rows', value: number(result.invalid_rows) },
                {
                  label: 'Avg risk',
                  value: result.summary ? percent(result.summary.average_probability) : '—',
                },
                {
                  label: 'Expected churners',
                  value: result.summary ? result.summary.expected_churners.toFixed(1) : '—',
                },
              ].map((item) => (
                <div key={item.label} className="rounded-xl border border-espresso/[0.07] bg-ivory/60 px-3 py-2.5">
                  <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-muted">{item.label}</p>
                  <p className="mt-1 font-serif text-lg text-espresso">{item.value}</p>
                </div>
              ))}
            </div>

            {result.summary && (
              <div className="flex flex-wrap items-center gap-2">
                <RiskBadge band="high" label={`High ${result.summary.risk_counts.high}`} />
                <RiskBadge band="medium" label={`Medium ${result.summary.risk_counts.medium}`} />
                <RiskBadge band="low" label={`Low ${result.summary.risk_counts.low}`} />
                <span className="text-[10px] text-muted">
                  Expected monthly exposure {compactCurrency(result.summary.expected_monthly_revenue_exposure)}
                </span>
              </div>
            )}

            {result.errors.length > 0 && (
              <div className="rounded-xl border border-clay/20 bg-clay/[0.04] p-3">
                <p className="text-xs font-semibold text-clay">Rows that could not be scored</p>
                <div className="mt-2 max-h-36 space-y-1.5 overflow-y-auto">
                  {result.errors.map((row) => (
                    <div key={row.row} className="text-[10px] text-[#7A4635]">
                      <span className="font-semibold">Row {row.row}</span>
                      {row.customerID ? ` · ${row.customerID}` : ''}:{' '}
                      {row.errors.map((item) => `${item.field} — ${item.message}`).join('; ')}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {result.predictions.length > 0 && (
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-[11px] font-semibold text-espresso">
                    Scored records <span className="font-normal text-muted">(sorted by risk)</span>
                  </p>
                  <button
                    onClick={() => downloadFile(resultsCsv(result), 'churne_bulk_predictions.csv')}
                    className="btn-ghost text-[11px]"
                  >
                    <Download className="h-3.5 w-3.5" /> Download results
                  </button>
                </div>
                <div className="max-h-[300px] overflow-auto rounded-xl border border-espresso/[0.07]">
                  <table className="w-full min-w-[600px] text-left text-[10px]">
                    <thead className="sticky top-0 bg-beige/30 text-muted">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Row</th>
                        <th className="px-3 py-2 font-semibold">Customer</th>
                        <th className="px-3 py-2 font-semibold">Segment</th>
                        <th className="px-3 py-2 font-semibold">Tenure</th>
                        <th className="px-3 py-2 font-semibold">Monthly</th>
                        <th className="px-3 py-2 font-semibold">Risk</th>
                        <th className="px-3 py-2 text-right font-semibold">Probability</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.predictions.map((item) => (
                        <tr key={`${item.row}-${item.customerID ?? ''}`} className="border-t border-espresso/[0.05]">
                          <td className="px-3 py-2 text-muted">{item.row}</td>
                          <td className="px-3 py-2 font-mono text-[9px] text-espresso">{item.customerID ?? '—'}</td>
                          <td className="px-3 py-2 text-muted">{item.segment_name}</td>
                          <td className="px-3 py-2 text-muted">{item.tenure} mo</td>
                          <td className="px-3 py-2 text-muted">{item.MonthlyCharges}</td>
                          <td className="px-3 py-2">
                            <RiskBadge band={item.risk_band} label={item.risk_label} dot={false} />
                          </td>
                          <td className="px-3 py-2 text-right font-semibold text-espresso">
                            {percent(item.probability)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <p className="text-[10px] leading-relaxed text-muted">{result.note}</p>
          </div>
        )}
      </div>
    </Modal>
  )
}
