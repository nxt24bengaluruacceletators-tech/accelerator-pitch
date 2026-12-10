import { useEffect, useState, type ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { useAuth } from '../state/AuthContext'
import { LogoMark } from './LogoMark'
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

function Brand({ collapsed }: { collapsed?: boolean }) {
  return (
    <div className={`flex items-center gap-2 px-1 ${collapsed ? 'justify-center' : ''}`}>
      <LogoMark size={32} className="shrink-0 rounded-lg" />
      {!collapsed && (
        <div>
          <p className="text-sm font-semibold text-gray-900">Headstart</p>
          <p className="text-xs text-gray-400">Pitch Starter Pack</p>
        </div>
      )}
    </div>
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
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-gray-900">{session?.email ?? 'Signed out'}</p>
          <p className="text-xs text-gray-400">Bid manager</p>
        </div>
        <button
          onClick={signOut}
          className="min-h-[44px] rounded-lg px-2 text-xs font-medium text-gray-500 hover:bg-gray-100"
        >
          Sign out
        </button>
      </div>
    </div>
  )
}

function Footer() {
  return (
    <footer className="mt-10 border-t border-gray-100 py-5 text-center text-xs text-gray-400">
      Headstart · Prototype · NXT24 BLR Accelerators · CH011 · Sample data only
    </footer>
  )
}

export function AppLayout({ children, header }: { children: ReactNode; header?: ReactNode }) {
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
              <Brand />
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

      <div className="mx-auto flex w-full max-w-[1500px] flex-1 overflow-hidden md:gap-6 md:px-6 md:py-6">
        {/* Desktop sidebar — sticky for the full viewport height so it
            never scrolls away, with a collapse toggle for icon-only mode. */}
        <aside
          className={`hidden shrink-0 flex-col gap-6 overflow-y-auto md:flex md:h-full ${
            collapsed ? 'w-16' : 'w-64'
          } transition-[width] duration-150`}
        >
          <div className="flex items-center justify-between">
            <Brand collapsed={collapsed} />
          </div>
          <NavLinks collapsed={collapsed} />
          <SidebarFooter collapsed={collapsed} />
          <button
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="mt-2 flex h-9 w-9 items-center justify-center self-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          >
            <ChevronRight
              width={16}
              height={16}
              className={`transition-transform ${collapsed ? '' : 'rotate-180'}`}
            />
          </button>
        </aside>

        {/* Content column scrolls independently of the sidebar. The
            optional `header` slot (page title + summary cards, e.g. on the
            Dashboard) stays pinned to the top of this scroll area while
            the rest of `children` scrolls underneath it. */}
        <main className="flex min-w-0 flex-1 flex-col overflow-y-auto px-4 py-5 md:px-0 md:py-0">
          {header && (
            <div className="sticky top-0 z-10 -mx-4 bg-gray-50 px-4 pb-4 md:mx-0 md:px-0">{header}</div>
          )}
          <div className="flex-1">{children}</div>
          <Footer />
        </main>
      </div>
    </div>
  )
}
