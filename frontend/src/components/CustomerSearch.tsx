import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowUpRight, Search, X } from 'lucide-react'
import { api } from '../lib/api'
import type { Customer } from '../lib/api'
import { useDebounce } from '../hooks/useApi'
import { number, percent } from '../lib/format'
import { RiskBadge } from './ui/Badges'

export function CustomerSearch({
  onSelect,
  placeholder = 'Search by customer ID or segment…',
  autoFocus = false,
  navigateOnSelect = false,
  compact = false,
}: {
  onSelect?: (customer: Customer) => void
  placeholder?: string
  autoFocus?: boolean
  navigateOnSelect?: boolean
  compact?: boolean
}) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Customer[]>([])
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const debounced = useDebounce(query, 300)
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus()
  }, [autoFocus])

  useEffect(() => {
    const handler = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  useEffect(() => {
    let activeRequest = true
    setLoading(true)
    setError(null)
    api
      .getCustomers({
        search: debounced || undefined,
        page_size: 6,
        sort: debounced ? 'id_asc' : 'risk_desc',
      })
      .then((data) => {
        if (!activeRequest) return
        setResults(data.items)
        setActive(0)
        if (debounced) setOpen(true)
      })
      .catch((err: unknown) => {
        if (!activeRequest) return
        setError(err instanceof Error ? err.message : 'Search failed')
      })
      .finally(() => {
        if (activeRequest) setLoading(false)
      })
    return () => {
      activeRequest = false
    }
  }, [debounced])

  const choose = (customer: Customer) => {
    if (onSelect) onSelect(customer)
    if (navigateOnSelect) navigate(`/app/customers/${customer.customerID}`)
    setOpen(false)
    setQuery('')
    inputRef.current?.blur()
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      setOpen(false)
      return
    }
    if (!open) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((current) => Math.min(current + 1, results.length - 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((current) => Math.max(current - 1, 0))
    } else if (event.key === 'Enter' && results[active]) {
      event.preventDefault()
      choose(results[active])
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted/70" />
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          className={`input pl-10 pr-9 ${compact ? 'py-2 text-xs' : ''}`}
          aria-label="Search customers"
          autoComplete="off"
        />
        {query && (
          <button
            onClick={() => {
              setQuery('')
              inputRef.current?.focus()
            }}
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-muted hover:text-espresso"
            aria-label="Clear search"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.16 }}
            className="absolute left-0 right-0 top-[calc(100%+8px)] z-40 max-h-[340px] overflow-y-auto rounded-2xl border border-espresso/10 bg-cream p-1.5 shadow-lift"
          >
            <div className="flex items-center justify-between px-2.5 py-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
                {debounced ? 'Search results' : 'Highest estimated risk'}
              </span>
              {loading && <span className="text-[10px] text-muted">Searching…</span>}
            </div>
            {error && <p className="px-3 py-4 text-xs text-clay">{error}</p>}
            {!error && results.length === 0 && !loading && (
              <p className="px-3 py-4 text-xs text-muted">No customers matched that search.</p>
            )}
            {results.map((customer, index) => (
              <button
                key={customer.customerID}
                onMouseEnter={() => setActive(index)}
                onClick={() => choose(customer)}
                className={`flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left transition ${
                  index === active ? 'bg-beige/45' : 'hover:bg-beige/25'
                }`}
              >
                <div className="min-w-0">
                  <p className="truncate font-mono text-[11px] font-semibold text-espresso">{customer.customerID}</p>
                  <p className="truncate text-[10px] text-muted">
                    {customer.segment_name} · {customer.tenure} mo · {number(customer.MonthlyCharges)} USD/mo
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-[11px] font-semibold tabular-nums text-espresso">
                    {percent(customer.predicted_probability)}
                  </span>
                  <RiskBadge band={customer.risk_band} label={customer.risk_label} dot={false} />
                  <ArrowUpRight className="h-3 w-3 text-muted" />
                </div>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
