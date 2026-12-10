import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../state/AuthContext'
import { Button } from '../components/Button'
import { ArrowRightIcon, LockIcon } from '../components/Icons'

export default function SignIn() {
  const { session, signIn } = useAuth()
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (session) return <Navigate to="/packs" replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await signIn(username, password)
      navigate('/packs', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-20">
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 text-sm font-bold text-white">
              H
            </div>
            <span className="text-lg font-semibold">Headstart</span>
          </div>
          <h1 className="text-2xl font-semibold text-gray-900 sm:text-3xl">Sign in to Headstart</h1>
          <p className="mt-2 text-sm text-gray-500">
            Build a sourced first draft from any RFP, using only your approved library.
          </p>

          <button
            type="button"
            disabled
            title="Not configured in this demo"
            className="mt-8 flex min-h-[44px] w-full items-center justify-between rounded-lg bg-brand-600 px-4 text-sm font-medium text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-90"
          >
            Continue with company SSO
            <ArrowRightIcon width={16} height={16} />
          </button>

          <div className="my-4 flex items-center gap-3 text-xs text-gray-400">
            <div className="h-px flex-1 bg-gray-200" /> or use email <div className="h-px flex-1 bg-gray-200" />
          </div>

          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <label htmlFor="email" className="text-sm font-medium text-gray-700">
                Work email
              </label>
              <input
                id="email"
                type="text"
                autoComplete="username"
                placeholder="name@company.com"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="mt-1 w-full min-h-[44px] rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
              />
            </div>
            <div>
              <label htmlFor="password" className="text-sm font-medium text-gray-700">
                Password
              </label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                placeholder="Enter password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full min-h-[44px] rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
              />
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <Button type="submit" variant="primary" disabled={busy} className="w-full">
              {busy ? 'Signing in…' : 'Sign in'}
            </Button>
            <div className="flex items-start gap-2 rounded-lg bg-gray-50 p-3 text-xs text-gray-500">
              <LockIcon width={16} height={16} className="mt-0.5 shrink-0" />
              Access follows your document permissions. Restricted material is never retrieved or shown.
            </div>
          </form>

          <p className="mt-10 text-center text-xs text-gray-400">
            Prototype · NXT24 BLR Accelerators · CH011 · Sample data only
          </p>
        </div>
      </div>

      <div className="hidden bg-gradient-to-br from-brand-900 via-brand-800 to-brand-600 p-12 text-white lg:flex lg:flex-col lg:justify-center">
        <p className="text-sm text-white/60">Proposal Headstart</p>
        <h2 className="mt-2 text-4xl font-semibold leading-tight">
          Every claim sourced.
          <br />
          Every gap stated.
        </h2>
        <p className="mt-4 max-w-md text-white/80">
          Upload an RFP and get a sourced first draft: the client's ask, past work, credentials, experts and a
          story outline.
        </p>
        <div className="mt-8 max-w-md rounded-xl bg-white p-5 text-gray-900 shadow-xl">
          <p className="text-xs text-gray-400">Story outline · Our approach</p>
          <p className="mt-2 text-sm">
            We have consolidated media planning across multiple markets for a global consumer goods client.
          </p>
          <div className="mt-2 flex gap-2">
            <span className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700">LIB-0142</span>
            <span className="rounded-full bg-status-verified-bg px-2.5 py-1 text-xs font-medium text-status-verified-fg">
              Verified
            </span>
          </div>
          <div className="mt-4 border-t border-gray-100 pt-3 text-sm text-gray-700">Retail media capability in APAC</div>
          <span className="mt-1 inline-block rounded-full bg-status-gap-bg px-2.5 py-1 text-xs font-medium text-status-gap-fg">
            Gap: no evidence in library
          </span>
        </div>
      </div>
    </div>
  )
}
