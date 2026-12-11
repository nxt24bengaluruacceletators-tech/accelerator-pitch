import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { useAuth } from '../state/AuthContext'
import { LogoMark } from './LogoMark'
import { Avatar } from './Avatar'
import {
  ArtefactsIcon,
  ChevronRight,
  CloseIcon,
  DashboardIcon,
  ExploreIcon,
  HelpIcon,
  LibraryIcon,
  MenuIcon,
} from './Icons'

const NAV_ITEMS = [
  { to: '/packs', label: 'Dashboard', icon: DashboardIcon },
  { to: '/library', label: 'Library', icon: LibraryIcon },
  { to: '/activity', label: 'Artefacts', icon: ArtefactsIcon },
  { to: '/help', label: 'Help and instructions', icon: HelpIcon },
  { to: '/explore', label: 'Explore', icon: ExploreIcon },
]

const COLLAPSE_KEY = 'headstart2.sidebarCollapsed'

function NavLinks({ onNavigate, collapsed }: { onNavigate?: () => void; collapsed?: boolean }) {
  return (
    <nav className="flex flex-col gap-1">
      {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          onClick={onNavigate}
          title={collapsed ? label : undefined}
          className={({ isActive }) =>
            `flex min-h-[44px] items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${
              collapsed ? 'justify-center' : ''
            } ${isActive ? 'bg-gray-100 text-gray-900' : 'text-gray-600 hover:bg-gray-100'}`
          }
        >
          <Icon width={18} height={18} />
          {!collapsed && label}
        </NavLink>
      ))}
    </nav>
  )
}

// The logo mark is a real router Link back to the Dashboard, not a
// decorative element — clicking it from anywhere in the app takes you home.
function Brand({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  return (
    <Link
      to="/packs"
      onClick={onNavigate}
      className={`flex items-center gap-2 rounded-lg px-1 py-0.5 hover:bg-gray-50 ${collapsed ? 'justify-center' : ''}`}
    >
      <LogoMark size={32} className="shrink-0 rounded-lg" />
      {!collapsed && (
        <div>
          <p className="text-sm font-semibold text-gray-900">Headstart</p>
          <p className="text-xs text-gray-400">Pitch Starter Pack</p>
        </div>
      )}
    </Link>
  )
}

function SidebarFooter({ collapsed }: { collapsed?: boolean }) {
  const { session, signOut } = useAuth()
  if (collapsed) {
    return (
      <div className="mt-auto flex flex-col items-center gap-3 border-t border-gray-100 pt-4">
        <span
          className="h-2 w-2 rounded-full bg-emerald-500"
          title="Approved library — Connected · sample data"
        />
        <Avatar seed={session?.email ?? 'signed-out'} size="sm" title={session?.email ?? 'Signed out'} />
        <button
          onClick={signOut}
          title="Sign out"
          aria-label="Sign out"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-xs font-medium text-gray-500 hover:bg-gray-100"
        >
          ⏻
        </button>
      </div>
    )
  }
  return (
    <div className="mt-auto space-y-3 border-t border-gray-100 pt-4">
      <div className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-500">
        <span className="mr-1 inline-block h-2 w-2 rounded-full bg-emerald-500" />
        Approved library — Connected · sample data
      </div>
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex min-w-0 items-center gap-2">
          <Avatar seed={session?.email ?? 'signed-out'} size="sm" />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-gray-900">{session?.email ?? 'Signed out'}</p>
            <p className="text-xs text-gray-400">Bid manager</p>
          </div>
        </div>
        <button
          onClick={signOut}
          className="min-h-[44px] shrink-0 rounded-lg px-2 text-xs font-medium text-gray-500 hover:bg-gray-100"
        >
          Sign out
        </button>
      </div>
    </div>
  )
}

// A visually distinct full-bleed band — a slightly darker shade than the
// page body plus a top border — so the footer reads as a clearly separate
// footer, not just trailing text floating at the same background as the
// content above it.
function Footer() {
  return (
    <footer className="mt-10 border-t border-gray-200 bg-gray-100/80">
      <div className="mx-auto max-w-[1200px] px-4 py-5 text-center text-xs text-gray-400 md:px-8">
        Headstart · Prototype · NXT24 BLR Accelerators · CH011 · Sample data only
      </div>
    </footer>
  )
}

export function AppLayout({
  children,
  header,
  hideFooter = false,
}: {
  children: ReactNode
  header?: ReactNode
  /** Wizard pages with a sticky bottom action bar don't also want the
   * plain prototype footer competing for that space — only one thing
   * should be pinned/trailing at the bottom of the scroll area. */
  hideFooter?: boolean
}) {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === '1'
    } catch {
      return false
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0')
    } catch {
      // ignore storage failures (private browsing, quota, etc.)
    }
  }, [collapsed])

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-gray-50 md:flex-row">
      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex shrink-0 items-center justify-between border-b border-gray-200 bg-white px-4 py-3 md:hidden">
        <Brand />
        <button
          onClick={() => setDrawerOpen(true)}
          aria-label="Open menu"
          className="flex h-11 w-11 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100"
        >
          <MenuIcon />
        </button>
      </header>

      {/* Mobile drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <button
            aria-label="Close menu"
            className="absolute inset-0 bg-black/30"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative flex h-full w-72 max-w-[85vw] flex-col gap-4 bg-white p-4 shadow-xl">
            <div className="flex items-center justify-between">
              <Brand onNavigate={() => setDrawerOpen(false)} />
              <button
                onClick={() => setDrawerOpen(false)}
                aria-label="Close"
                className="flex h-11 w-11 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100"
              >
                <CloseIcon width={18} height={18} />
              </button>
            </div>
            <NavLinks onNavigate={() => setDrawerOpen(false)} />
            <SidebarFooter />
          </div>
        </div>
      )}

      {/* Desktop sidebar — a distinct white panel (vs. the gray-50 content
          area) with a 1px right divider, sticky for the full viewport
          height. Structured in three fixed chrome bands — brand+toggle
          (top), nav (middle, the only part that scrolls if it ever
          overflows), and the profile block (bottom) — so the collapse
          toggle and the signed-in user are always visible and never shift
          with scroll position, regardless of nav length. */}
      <aside
        className={`hidden shrink-0 flex-col border-r border-gray-200 bg-white md:flex md:h-full ${
          collapsed ? 'w-16' : 'w-64'
        } transition-[width] duration-150`}
      >
        <div
          className={`flex shrink-0 items-center gap-2 border-b border-gray-100 px-3 py-4 ${
            collapsed ? 'flex-col' : 'justify-between'
          }`}
        >
          <Brand collapsed={collapsed} />
          <button
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          >
            <ChevronRight
              width={16}
              height={16}
              className={`transition-transform ${collapsed ? '' : 'rotate-180'}`}
            />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-4">
          <NavLinks collapsed={collapsed} />
        </div>

        <div className="shrink-0 px-3 pb-5">
          <SidebarFooter collapsed={collapsed} />
        </div>
      </aside>

      {/* Content column scrolls independently of the sidebar. It's a plain
          (non-flex) scroll container on purpose: a sticky `header` slot
          (page title + summary cards, e.g. on the Dashboard) and a sticky
          footer/action bar further down both rely on normal block-flow
          sticky behavior relative to this scrolling ancestor, which is
          simpler to reason about than nesting more flex-grow containers. */}
      <main className="min-w-0 flex-1 overflow-y-auto bg-gray-50">
        <div className="mx-auto w-full max-w-[1200px] px-4 py-5 md:px-8 md:py-6">
          {header && <div className="sticky top-0 z-10 -mx-4 bg-gray-50 px-4 pb-4 md:-mx-8 md:px-8">{header}</div>}
          {/* `children` (which may end in a `sticky bottom-0` WizardActionBar)
              is wrapped in its own block box so that sticky box is bounded by
              *this* wrapper's edges, not the whole scroll container — once
              the wrapper's own bottom scrolls past the viewport, the action
              bar naturally un-sticks instead of floating on top of whatever
              follows it. */}
          <div>{children}</div>
        </div>
        {/* Full-bleed, outside the centered max-width column, so its
            distinct background spans the whole content area. */}
        {!hideFooter && <Footer />}
      </main>
    </div>
  )
}
