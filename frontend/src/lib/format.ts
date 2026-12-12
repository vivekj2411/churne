import clsx from 'clsx'
import type { RiskBand } from './api'

export { clsx as cx }

const currencyFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
})

const currencyPreciseFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const numberFormatter = new Intl.NumberFormat('en-US')

export function currency(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  return currencyFormatter.format(value)
}

export function currencyPrecise(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  return currencyPreciseFormatter.format(value)
}

export function compactCurrency(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  if (Math.abs(value) >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`
  if (Math.abs(value) >= 10_000) return `$${(value / 1_000).toFixed(1)}k`
  return currencyFormatter.format(value)
}

export function number(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  return numberFormatter.format(value)
}

export function percent(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  return `${(value * 100).toFixed(digits)}%`
}

export function signedPercent(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  const sign = value > 0 ? '+' : ''
  return `${sign}${(value * 100).toFixed(digits)}pp`
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function titleCase(value: string): string {
  return value
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase())
}

export function riskColor(band: RiskBand): string {
  return { low: '#7F8C72', medium: '#C7AA8B', high: '#B46A4F' }[band]
}

export function riskSoftColor(band: RiskBand): string {
  return { low: '#E4E8DE', medium: '#F1E7DA', high: '#F0DDD5' }[band]
}

export function riskBadgeClass(band: RiskBand): string {
  return {
    low: 'border-sage/30 bg-sage/10 text-[#5F6B54]',
    medium: 'border-taupe/40 bg-taupe/15 text-[#7E6049]',
    high: 'border-clay/30 bg-clay/10 text-clay',
  }[band]
}

export function priorityClass(priority: string): string {
  return {
    High: 'border-clay/30 bg-clay/10 text-clay',
    Medium: 'border-taupe/40 bg-taupe/15 text-[#7E6049]',
    Low: 'border-sage/30 bg-sage/10 text-[#5F6B54]',
  }[priority] ?? 'border-espresso/10 bg-beige/30 text-muted'
}

export function probabilityColor(probability: number): string {
  if (probability >= 0.6) return '#B46A4F'
  if (probability >= 0.3) return '#C7AA8B'
  return '#7F8C72'
}

export function initials(value: string): string {
  return value.slice(0, 2).toUpperCase()
}
