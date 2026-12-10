import { NavLink, useNavigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useAuth } from '../state/AuthContext'
import { SparkleIcon, DocIcon, BookIcon, ClockIcon } from './Icons'

function initialsFrom(email: string): string {
  const name = email.split('@')[0]
  const parts = name.split(/[._-]/).filter(Boolean)
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase()
  return name.slice(0, 2).toUpperCase()
}

export function AppLayout({ children }: { children: ReactNode }) {
  const { session, logout } = useAuth()
  const navigate = useNavigate()

  const navItemClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2 rounded-chip px-3 py-2 text-body-medium ${
      isActive ? 'bg-bg-subtle text-text-primary' : 'text-text-secondary hover:bg-bg-subtle'
    }`

  return (
    <div className="flex min-h-screen bg-bg-app">
      <aside className="flex w-60 flex-none flex-col justify-between border-r border-border bg-bg-surface px-4 py-5">
        <div>
          <div className="mb-6 flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-brand-ink text-text-inverse">
              <SparkleIcon />
            </div>
            <div className="leading-tight">
              <div className="text-body-medium font-semibold">Headstart</div>
              <div className="text-caption text-text-tertiary">Pitch Starter Pack</div>
            </div>
          </div>
          <nav className="flex flex-col gap-1">
            <NavLink to="/packs" className={navItemClass}>
              <DocIcon /> Pitch packs
            </NavLink>
            <NavLink to="/library" className={navItemClass}>
              <BookIcon /> Approved library
            </NavLink>
            <NavLink to="/activity" className={navItemClass}>
              <ClockIcon /> Activity log
            </NavLink>
          </nav>
        </div>
        <div>
          <div className="mb-3 rounded-card border border-border bg-bg-subtle px-3 py-2">
            <div className="text-overline text-text-tertiary">Approved library</div>
            <div className="mt-1 flex items-center gap-1.5 text-small text-text-secondary">
              <span className="h-1.5 w-1.5 rounded-full bg-status-verified-fg" /> Connected · sample data
            </div>
          </div>
          <button
            onClick={() => {
              logout()
              navigate('/sign-in')
            }}
            className="flex w-full items-center gap-2 rounded-chip px-2 py-1.5 text-left hover:bg-bg-subtle"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-accent-subtle text-small-medium text-brand-accent-strong">
              {session ? initialsFrom(session.email) : '??'}
            </div>
            <div className="leading-tight">
              <div className="text-small-medium">{session?.email.split('@')[0] ?? 'Guest'}</div>
              <div className="text-caption text-text-tertiary">Bid manager · Sign out</div>
            </div>
          </button>
        </div>
      </aside>
      <main className="flex-1 overflow-y-auto px-10 py-8">{children}</main>
    </div>
  )
}
