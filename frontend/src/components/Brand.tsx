import { Link } from 'react-router-dom'

export function BrandMark({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <circle cx="20" cy="20" r="17" fill="none" stroke="#96745A" strokeWidth="1.4" opacity="0.65" />
      <ellipse cx="20" cy="20" rx="9" ry="17" fill="none" stroke="#C7AA8B" strokeWidth="1" transform="rotate(38 20 20)" opacity="0.9" />
      <ellipse cx="20" cy="20" rx="17" ry="8" fill="none" stroke="#C7AA8B" strokeWidth="1" transform="rotate(-18 20 20)" opacity="0.8" />
      <circle cx="20" cy="20" r="5.5" fill="#493629" />
      <circle cx="32" cy="12" r="2.2" fill="#B46A4F" />
    </svg>
  )
}

export function Brand({ compact = false, to = '/' }: { compact?: boolean; to?: string }) {
  return (
    <Link to={to} className="group flex items-center gap-2.5" aria-label="CHURNÉ home">
      <BrandMark className="h-8 w-8 transition-transform duration-500 group-hover:rotate-12" />
      {!compact && (
        <span className="font-serif text-[22px] font-medium tracking-[0.14em] text-espresso">
          CHURNÉ
        </span>
      )}
    </Link>
  )
}
