import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { login } from '../lib/cognito'
import { useAuth } from '../state/AuthContext'
import { Button } from '../components/Button'
import { SparkleIcon, LockIcon, CheckIcon, WarnIcon } from '../components/Icons'
import { SourceChip } from '../components/Badges'

export function SignIn() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const { setSession } = useAuth()
  const navigate = useNavigate()

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      const session = await login(email, password)
      setSession(session)
      navigate('/packs')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen">
      <div className="flex w-full max-w-md flex-none flex-col justify-center px-16 py-10">
        <div className="mb-10 flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-brand-ink text-text-inverse">
            <SparkleIcon />
          </div>
          <span className="text-h3 font-semibold">Headstart</span>
        </div>

        <h1 className="text-h1 mb-2">Sign in to Headstart</h1>
        <p className="text-body text-text-secondary mb-8">
          Build a sourced pitch starter pack from any RFP, using only your approved library.
        </p>

        <Button variant="dark" type="button" disabled className="mb-4 w-full justify-between" title="Not configured in this demo">
          Continue with company SSO
          <span>→</span>
        </Button>

        <div className="mb-4 flex items-center gap-3 text-small text-text-tertiary">
          <div className="h-px flex-1 bg-border" /> or use email <div className="h-px flex-1 bg-border" />
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <label className="text-small-medium">
            Work email
            <input
              className="mt-1 w-full rounded-chip border border-border px-3 py-2 text-body focus:border-brand-accent focus:outline-none"
              type="email"
              required
              placeholder="name@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label className="text-small-medium">
            Password
            <input
              className="mt-1 w-full rounded-chip border border-border px-3 py-2 text-body focus:border-brand-accent focus:outline-none"
              type="password"
              required
              placeholder="Demo password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {error && (
            <div className="flex items-start gap-2 rounded-chip bg-status-risk-bg px-3 py-2 text-small text-status-risk-fg">
              <WarnIcon /> {error}
            </div>
          )}
          <Button variant="primary" type="submit" disabled={busy} className="w-full">
            {busy ? 'Signing in…' : 'Continue with email'}
          </Button>
        </form>

        <div className="mt-4 flex items-start gap-2 rounded-card border border-border bg-bg-subtle px-3 py-3 text-small text-text-secondary">
          <LockIcon className="mt-0.5 flex-none" />
          Access follows your document permissions. Restricted material is never retrieved or hinted at.
        </div>

        <p className="mt-8 text-caption text-text-tertiary">
          Prototype · NXT24 BLR Accelerators · CH011 · Sample data only
        </p>
      </div>

      <div className="flex-1 bg-brand-ink px-16 py-16 text-text-inverse">
        <div className="text-overline text-text-tertiary">Proposal Headstart</div>
        <h2 className="mt-3 text-display">
          Every claim sourced.
          <br />
          Every gap stated.
        </h2>
        <p className="mt-4 max-w-md text-body text-white/70">
          Upload an RFP and get a sourced first draft: the client's ask, past work, credentials, experts and a story
          outline.
        </p>

        <div className="mt-10 max-w-md rounded-card bg-white p-5 text-text-primary">
          <div className="text-overline text-text-tertiary">Story outline · Our approach</div>
          <p className="mt-2 text-body">
            We have consolidated media planning across multiple markets for a global consumer goods client.
          </p>
          <div className="mt-2 flex items-center gap-2">
            <SourceChip id="LIB-0142" />
            <span className="inline-flex items-center gap-1 rounded-chip bg-status-verified-bg px-2 py-0.5 text-small-medium text-status-verified-fg">
              <CheckIcon /> Verified
            </span>
          </div>
          <div className="my-3 h-px bg-border" />
          <p className="text-body">Retail media capability in APAC</p>
          <div className="mt-2">
            <span className="inline-flex items-center gap-1 rounded-chip bg-status-gap-bg px-2 py-0.5 text-small-medium text-status-gap-fg">
              <WarnIcon /> Gap · no evidence in library
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
