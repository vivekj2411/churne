import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Calculator,
  ChevronRight,
  CircleDot,
  History,
  LayoutDashboard,
  Lightbulb,
  Menu,
  Orbit,
  ScanSearch,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Users,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { api } from '../../lib/api'
import { useApi } from '../../hooks/useApi'
import { Brand } from '../Brand'
import { CustomerSearch } from '../CustomerSearch'
import { Modal } from '../ui/Modal'
import { cx } from '../../lib/format'

interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
}

const groups: Array<{ label: string; items: NavItem[] }> = [
  {
    label: 'Workspace',
    items: [
      { to: '/app', label: 'Overview', icon: LayoutDashboard, end: true },
      { to: '/app/customers', label: 'Customer intelligence', icon: Users },
      { to: '/app/universe', label: 'Customer universe', icon: Orbit },
    ],
  },
  {
    label: 'Decision support',
    items: [
      { to: '/app/simulator', label: 'What-if simulator', icon: SlidersHorizontal },
      { to: '/app/recommendations', label: 'Recommendations', icon: Lightbulb },
      { to: '/app/roi', label: 'Retention ROI', icon: Calculator },
    ],
  },
  {
    label: 'Model',
    items: [
      { to: '/app/explainability', label: 'Explainability', icon: ScanSearch },
      { to: '/app/model-health', label: 'Health & fairness', icon: ShieldCheck },
      { to: '/app/feedback', label: 'Learning loop', icon: History },
    ],
  },
  {
    label: 'Project',
    items: [{ to: '/app/settings', label: 'Settings & about', icon: Settings }],
  },
]

const routeTitles: Array<{ prefix: string; title: string }> = [
  { prefix: '/app/customers/', title: 'Customer profile' },
  { prefix: '/app/customers', title: 'Customer intelligence' },
  { prefix: '/app/universe', title: 'Customer universe' },
  { prefix: '/app/simulator', title: 'What-if simulator' },
  { prefix: '/app/recommendations', title: 'Retention recommendations' },
  { prefix: '/app/roi', title: 'Retention ROI' },
  { prefix: '/app/explainability', title: 'Explainability' },
  { prefix: '/app/model-health', title: 'Model health & fairness' },
  { prefix: '/app/feedback', title: 'Learning loop' },
  { prefix: '/app/settings', title: 'Settings & about' },
  { prefix: '/app', title: 'Overview' },
]

function currentTitle(pathname: string): string {
  return routeTitles.find((item) => pathname.startsWith(item.prefix))?.title ?? 'Workspace'
}

export function AppLayout() {
  const location = useLocation()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const modelInfo = useApi(api.getModelInfo, [])

  useEffect(() => {
    setDrawerOpen(false)
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
  }, [location.pathname])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen(true)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-5 pb-5 pt-6">
        <Brand to="/" />
        <button
          onClick={() => setDrawerOpen(false)}
          className="rounded-full p-1.5 text-muted hover:bg-beige/40 lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mx-4 mb-5 rounded-2xl border border-espresso/[0.07] bg-ivory/70 px-3 py-2.5">
        <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-muted">Workspace</p>
        <p className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-espresso">
          Retention intelligence
          <span className="h-1.5 w-1.5 rounded-full bg-sage" />
        </p>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="Main navigation">
        {groups.map((group) => (
          <div key={group.label} className="mb-5">
            <p className="mb-1.5 px-3 text-[9px] font-semibold uppercase tracking-[0.22em] text-muted/70">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      cx(
                        'group flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[12.5px] font-medium transition-all duration-200',
                        isActive
                          ? 'bg-beige/55 text-espresso shadow-[inset_0_0_0_1px_rgba(73,54,41,0.05)]'
                          : 'text-muted hover:bg-beige/25 hover:text-espresso',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon
                          className={cx(
                            'h-[17px] w-[17px] transition-colors',
                            isActive ? 'text-mocha' : 'text-muted/80 group-hover:text-mocha',
                          )}
                          strokeWidth={1.7}
                        />
                        <span className="flex-1">{item.label}</span>
                        {isActive && <span className="h-1.5 w-1.5 rounded-full bg-mocha" />}
                      </>
                    )}
                  </NavLink>
                )
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-espresso/[0.06] p-4">
        <div className="rounded-2xl border border-espresso/10 bg-cream/80 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
              <span
                className={cx(
                  'h-1.5 w-1.5 rounded-full',
                  modelInfo.error ? 'bg-clay' : modelInfo.data ? 'bg-sage' : 'bg-taupe',
                )}
              />
              {modelInfo.error ? 'API offline' : modelInfo.data ? 'Model live' : 'Connecting'}
            </span>
            <Link to="/app/model-health" className="text-muted transition hover:text-espresso">
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <p className="mt-1.5 truncate font-mono text-[9px] text-muted/90">
            {modelInfo.data?.project.model_version ?? 'Loading artifacts…'}
          </p>
          <p className="mt-1 text-[10px] text-muted">
            {modelInfo.data ? `${modelInfo.data.customer_count.toLocaleString()} customers scored` : ' '}
          </p>
        </div>
        <Link
          to="/"
          className="mt-3 flex items-center justify-between rounded-xl px-2 py-1.5 text-[11px] text-muted transition hover:text-espresso"
        >
          <span>Back to landing page</span>
          <ChevronRight className="h-3 w-3" />
        </Link>
      </div>
    </div>
  )

  return (
    <div className="grain min-h-screen bg-ivory">
      <div className="fixed inset-y-0 left-0 z-30 hidden w-[272px] border-r border-espresso/[0.06] bg-cream/92 lg:block">
        {sidebar}
      </div>

      <AnimatePresence>
        {drawerOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.button
              aria-label="Close menu"
              className="absolute inset-0 bg-espresso/30 backdrop-blur-[2px]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDrawerOpen(false)}
            />
            <motion.aside
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="relative h-full w-[286px] border-r border-espresso/10 bg-cream"
            >
              {sidebar}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <div className="relative z-10 lg:pl-[272px]">
        <header className="sticky top-0 z-20 border-b border-espresso/[0.06] bg-ivory/90 backdrop-blur-md">
          <div className="flex h-[68px] items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button
              onClick={() => setDrawerOpen(true)}
              className="rounded-xl border border-espresso/10 bg-cream p-2 text-espresso lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <p className="hidden text-[9px] font-semibold uppercase tracking-[0.2em] text-muted sm:block">
                CHURNÉ platform
              </p>
              <h2 className="truncate font-serif text-lg text-espresso">{currentTitle(location.pathname)}</h2>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <button
                onClick={() => setSearchOpen(true)}
                className="hidden items-center gap-2 rounded-full border border-espresso/10 bg-cream/80 px-3.5 py-2 text-xs text-muted transition hover:border-mocha/30 hover:text-espresso md:flex"
              >
                <Search className="h-3.5 w-3.5" />
                <span>Search customers…</span>
                <kbd className="ml-6 rounded border border-espresso/10 bg-ivory px-1.5 py-0.5 text-[9px] text-muted">
                  âŒ˜K
                </kbd>
              </button>
              <button
                onClick={() => setSearchOpen(true)}
                className="rounded-full border border-espresso/10 bg-cream p-2 text-muted md:hidden"
                aria-label="Search customers"
              >
                <Search className="h-4 w-4" />
              </button>
              <Link
                to="/app/settings"
                className="flex items-center gap-2 rounded-full border border-espresso/10 bg-cream p-1 pr-2 transition hover:border-mocha/30"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-espresso text-[10px] font-bold text-cream">
                  CH
                </span>
                <span className="hidden text-[11px] font-semibold text-espresso sm:block">Demo workspace</span>
              </Link>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1480px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
          <footer className="mt-12 flex flex-col gap-2 border-t border-espresso/[0.06] pb-4 pt-5 text-[10px] text-muted/80 sm:flex-row sm:items-center sm:justify-between">
            <span className="flex items-center gap-1.5">
              <Sparkles className="h-3 w-3" /> Decision support, not a guarantee. Model estimates are probabilistic.
            </span>
            <span className="flex items-center gap-1.5">
              <CircleDot className="h-3 w-3" /> IBM Telco Customer Churn · public dataset
            </span>
          </footer>
        </main>
      </div>

      <Modal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title="Find a customer"
        description="Search the scored customer book. Selecting a result opens the full profile."
        size="md"
      >
        <CustomerSearch onSelect={() => setSearchOpen(false)} navigateOnSelect autoFocus />
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Link
            to="/app/customers"
            onClick={() => setSearchOpen(false)}
            className="rounded-xl border border-espresso/10 bg-ivory/70 px-3 py-2.5 text-xs font-medium text-espresso transition hover:bg-beige/30"
          >
            Browse all customers
          </Link>
          <Link
            to="/app/universe"
            onClick={() => setSearchOpen(false)}
            className="rounded-xl border border-espresso/10 bg-ivory/70 px-3 py-2.5 text-xs font-medium text-espresso transition hover:bg-beige/30"
          >
            Open 3D universe
          </Link>
        </div>
      </Modal>
    </div>
  )
}
