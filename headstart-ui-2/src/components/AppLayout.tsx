import { useState, type ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { useAuth } from '../state/AuthContext'
import {
  ArtefactsIcon,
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

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="flex flex-col gap-1">
      {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          onClick={onNavigate}
          className={({ isActive }) =>
            `flex min-h-[44px] items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${
              isActive ? 'bg-brand-50 text-brand-700' : 'text-gray-600 hover:bg-gray-100'
            }`
          }
        >
          <Icon width={18} height={18} />
          {label}
        </NavLink>
      ))}
    </nav>
  )
}

function Brand() {
  return (
    <div className="flex items-center gap-2 px-1">
      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-sm font-bold text-white">
        H
      </div>
      <div>
        <p className="text-sm font-semibold text-gray-900">Headstart</p>
        <p className="text-xs text-gray-400">Pitch Starter Pack</p>
      </div>
    </div>
  )
}

function SidebarFooter() {
  const { session, signOut } = useAuth()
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

export function AppLayout({ children }: { children: ReactNode }) {
  const [drawerOpen, setDrawerOpen] = useState(false)

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-gray-200 bg-white px-4 py-3 md:hidden">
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

      <div className="mx-auto flex w-full max-w-[1400px] md:gap-6 md:px-6 md:py-6">
        {/* Desktop sidebar */}
        <aside className="hidden w-64 shrink-0 flex-col gap-6 md:flex">
          <Brand />
          <NavLinks />
          <SidebarFooter />
        </aside>

        <main className="min-w-0 flex-1 px-4 py-5 md:px-0 md:py-0">{children}</main>
      </div>
    </div>
  )
}
