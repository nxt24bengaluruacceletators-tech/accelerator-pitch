import { useEffect, useState } from 'react'
import { AppLayout } from '../components/AppLayout'
import { SourceBadge } from '../components/Badges'
import { useAuth } from '../state/AuthContext'
import { resolveIdentity } from '../lib/awsCredentials'
import { listApprovals } from '../lib/store'
import type { ApprovalEntry } from '../types'

export default function Library() {
  const { session } = useAuth()
  const [approvals, setApprovals] = useState<ApprovalEntry[] | null>(null)

  useEffect(() => {
    let active = true
    async function load() {
      if (!session) return
      const { ddb } = await resolveIdentity(session.idToken)
      const items = await listApprovals(ddb, session.sub)
      if (active) setApprovals(items)
    }
    void load()
    return () => {
      active = false
    }
  }, [session])

  return (
    <AppLayout>
      <p className="text-xs text-gray-400">Workspace</p>
      <h1 className="text-2xl font-semibold text-gray-900">Approved library</h1>
      <p className="mt-1 text-sm text-gray-500">
        Items you've approved into the shared library, from the approved library dataset only.
      </p>

      <div className="mt-6 rounded-xl bg-white p-4 shadow-sm ring-1 ring-gray-100 sm:p-6">
        {approvals === null ? (
          <p className="text-sm text-gray-400">Loading…</p>
        ) : approvals.length === 0 ? (
          <p className="text-sm text-gray-400">
            No items approved yet. Approve a statement during review to add it here.
          </p>
        ) : (
          <ul className="divide-y divide-gray-50">
            {approvals.map((a) => (
              <li key={a.sk} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <SourceBadge id={a.itemId} />
                <span className="text-xs text-gray-400">
                  Approved {new Date(a.approvedAt).toLocaleString()}
                  {a.packId ? ` · pack ${a.packId.slice(0, 8)}` : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </AppLayout>
  )
}
