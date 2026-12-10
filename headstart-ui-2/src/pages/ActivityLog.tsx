import { useEffect, useState } from 'react'
import { AppLayout } from '../components/AppLayout'
import { useAuth } from '../state/AuthContext'
import { resolveIdentity } from '../lib/awsCredentials'
import { listActivity } from '../lib/store'
import type { ActivityEntry } from '../types'

export default function ActivityLog() {
  const { session } = useAuth()
  const [entries, setEntries] = useState<ActivityEntry[] | null>(null)

  useEffect(() => {
    let active = true
    async function load() {
      if (!session) return
      const { ddb } = await resolveIdentity(session.idToken)
      const items = await listActivity(ddb, session.sub)
      if (active) setEntries(items)
    }
    void load()
    return () => {
      active = false
    }
  }, [session])

  return (
    <AppLayout>
      <p className="text-xs text-gray-400">Workspace</p>
      <h1 className="text-2xl font-semibold text-gray-900">Artefacts &amp; activity</h1>
      <p className="mt-1 text-sm text-gray-500">Decisions are logged — who approved what, and when.</p>

      <div className="mt-6 rounded-xl bg-white p-4 shadow-sm ring-1 ring-gray-100 sm:p-6">
        {entries === null ? (
          <p className="text-sm text-gray-400">Loading…</p>
        ) : entries.length === 0 ? (
          <p className="text-sm text-gray-400">No activity yet.</p>
        ) : (
          <ol className="space-y-4">
            {entries.map((entry) => (
              <li key={entry.sk} className="flex gap-3">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-500" />
                <div>
                  <p className="text-sm text-gray-900">{entry.detail}</p>
                  <p className="text-xs text-gray-400">{new Date(entry.at).toLocaleString()}</p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </AppLayout>
  )
}
