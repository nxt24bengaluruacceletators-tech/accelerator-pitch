import { useEffect, useState } from 'react'
import { AppLayout } from '../components/AppLayout'
import { useAuth } from '../state/AuthContext'
import { listActivity } from '../lib/dynamo'
import { ClockIcon } from '../components/Icons'
import type { ActivityEntry } from '../types'

export function ActivityLog() {
  const { ddb, identityId } = useAuth()
  const [entries, setEntries] = useState<ActivityEntry[] | null>(null)

  useEffect(() => {
    if (!ddb || !identityId) return
    listActivity(ddb, identityId, 100).then(setEntries)
  }, [ddb, identityId])

  return (
    <AppLayout>
      <div className="mb-1 text-small text-text-tertiary">Workspace</div>
      <h1 className="text-h1 mb-1">Activity log</h1>
      <p className="mb-6 text-body text-text-secondary">Every action taken across your pitch packs, in order.</p>

      <div className="rounded-card border border-border bg-bg-surface p-5">
        {entries === null && <p className="text-small text-text-tertiary">Loading…</p>}
        {entries?.length === 0 && <p className="text-small text-text-tertiary">No activity yet.</p>}
        {entries?.map((entry) => (
          <div key={entry.sk} className="mb-4 flex gap-3 border-b border-border pb-4 last:mb-0 last:border-0">
            <ClockIcon className="mt-0.5 flex-none text-text-tertiary" />
            <div>
              <div className="text-body">{entry.detail}</div>
              <div className="text-caption text-text-tertiary">{new Date(entry.at).toLocaleString()}</div>
            </div>
          </div>
        ))}
      </div>
    </AppLayout>
  )
}
