import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AppLayout } from '../components/AppLayout'
import { Button } from '../components/Button'
import { PackStatusBadge } from '../components/Badges'
import { useAuth } from '../state/AuthContext'
import { listPacks } from '../lib/dynamo'
import type { PackRecord } from '../types'

function stepForStatus(p: PackRecord): string {
  switch (p.status) {
    case 'exported':
      return 'done'
    case 'ready_to_export':
      return 'export'
    case 'needs_review':
      return 'review'
    default:
      // 'draft' with no generated outline yet is the only case that should
      // restart at upload — anything with a story outline already exists
      // and must resume where it was, not discard that work.
      return p.pack.story_outline.length > 0 ? 'review' : 'upload'
  }
}

function formatUpdated(iso: string): string {
  const d = new Date(iso)
  const now = new Date()
  const isToday = d.toDateString() === now.toDateString()
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  return isToday ? `Today, ${time}` : d.toLocaleDateString([], { day: 'numeric', month: 'short' })
}

export function PitchPacksDashboard() {
  const { ddb, identityId } = useAuth()
  const navigate = useNavigate()
  const [packs, setPacks] = useState<PackRecord[] | null>(null)

  useEffect(() => {
    if (!ddb || !identityId) return
    listPacks(ddb, identityId).then(setPacks)
  }, [ddb, identityId])

  const inProgress = packs?.filter((p) => p.status === 'draft' || p.status === 'needs_review').length ?? 0
  const readyToExport = packs?.filter((p) => p.status === 'ready_to_export').length ?? 0
  const openGaps = packs?.reduce((n, p) => n + p.pack.past_work_gaps.length + p.pack.expert_gaps.length, 0) ?? 0

  function startNewPack() {
    const packId = crypto.randomUUID()
    navigate(`/packs/${packId}/upload`)
  }

  return (
    <AppLayout>
      <div className="mb-6 flex items-start justify-between">
        <div>
          <div className="text-small text-text-tertiary">Workspace</div>
          <h1 className="text-h1">Pitch packs</h1>
          <p className="text-body text-text-secondary">Sourced first drafts for your RFP responses. Sample data.</p>
        </div>
        <Button variant="primary" onClick={startNewPack}>
          New pitch pack +
        </Button>
      </div>

      <div className="mb-6 grid grid-cols-3 gap-4">
        <StatCard label="IN PROGRESS" value={inProgress} caption="Packs being reviewed" />
        <StatCard label="READY TO EXPORT" value={readyToExport} caption="All sections approved" />
        <StatCard label="OPEN GAPS" value={openGaps} caption="Where the library has no evidence" />
      </div>

      <div className="overflow-hidden rounded-card border border-border bg-bg-surface">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-border text-overline text-text-tertiary">
              <th className="px-5 py-3">Pack</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3">Claims sourced</th>
              <th className="px-5 py-3">Gaps</th>
              <th className="px-5 py-3">Updated</th>
              <th className="px-5 py-3" />
            </tr>
          </thead>
          <tbody>
            {packs === null && (
              <tr>
                <td className="px-5 py-6 text-body text-text-secondary" colSpan={6}>
                  Loading…
                </td>
              </tr>
            )}
            {packs?.length === 0 && (
              <tr>
                <td className="px-5 py-6 text-body text-text-secondary" colSpan={6}>
                  No pitch packs yet. Create one from an RFP to get started.
                </td>
              </tr>
            )}
            {packs?.map((p) => {
              const total = p.pack.story_outline.reduce((n, s) => n + s.statements.length, 0)
              const sourced = p.pack.story_outline.reduce(
                (n, s) => n + s.statements.filter((st) => st.status !== 'gap').length,
                0,
              )
              const gaps = p.pack.past_work_gaps.length + p.pack.expert_gaps.length
              return (
                <tr
                  key={p.packId}
                  className="cursor-pointer border-b border-border last:border-0 hover:bg-bg-subtle"
                  onClick={() => navigate(`/packs/${p.packId}/${stepForStatus(p)}`)}
                >
                  <td className="px-5 py-4">
                    <div className="text-body-medium">{p.title}</div>
                    <div className="text-small text-text-tertiary">{p.subtitle || p.rfpFilename}</div>
                  </td>
                  <td className="px-5 py-4">
                    <PackStatusBadge status={p.status} />
                  </td>
                  <td className="px-5 py-4 text-body">
                    {sourced} of {total || '–'}
                  </td>
                  <td className="px-5 py-4 text-body" style={{ color: gaps > 0 ? '#B5530A' : undefined }}>
                    {gaps}
                  </td>
                  <td className="px-5 py-4 text-body text-text-secondary">{formatUpdated(p.updatedAt)}</td>
                  <td className="px-5 py-4 text-text-tertiary">→</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </AppLayout>
  )
}

function StatCard({ label, value, caption }: { label: string; value: number; caption: string }) {
  return (
    <div className="rounded-card border border-border bg-bg-surface p-5">
      <div className="text-overline text-text-tertiary">{label}</div>
      <div className="mt-1 text-display">{value}</div>
      <div className="mt-1 text-small text-text-secondary">{caption}</div>
    </div>
  )
}
