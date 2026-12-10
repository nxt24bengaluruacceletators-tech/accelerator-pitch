import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AppLayout } from '../../components/AppLayout'
import { Breadcrumb } from '../../components/Breadcrumb'
import { WizardStepper } from '../../components/WizardStepper'
import { Button } from '../../components/Button'
import { WizardActionBar } from '../../components/WizardActionBar'
import { Sheet } from '../../components/Sheet'
import { SourceBadge, StatusPill } from '../../components/Badges'
import { usePackWizard } from '../../state/PackWizardContext'
import { WizardSkeleton } from '../../components/Skeleton'
import { approveLibraryItem } from '../../lib/store'
import { useAuth } from '../../state/AuthContext'
import type { OutlineStatement } from '../../types'

export default function Review() {
  const { packId = '' } = useParams()
  const navigate = useNavigate()
  const { ddb, identityId } = useAuth()
  const { pack, setReviewDecision, log, persist, loading } = usePackWizard()
  const [activeKey, setActiveKey] = useState<string | null>(null)

  if (!pack?.pack) {
    return (
      <AppLayout>
        {loading ? <WizardSkeleton /> : <p className="text-sm text-gray-400">No analysis yet for this pack.</p>}
      </AppLayout>
    )
  }
  const { story_outline } = pack.pack

  const rows: { key: string; section: string; stmt: OutlineStatement }[] = []
  story_outline.forEach((section, sIdx) => {
    section.statements.forEach((stmt, stIdx) => {
      rows.push({ key: `${sIdx}-${stIdx}`, section: section.title, stmt })
    })
  })
  const approvedCount = rows.filter((r) => pack.reviewDecisions[r.key] === 'approved').length
  const active = rows.find((r) => r.key === activeKey) ?? null

  async function approve(row: (typeof rows)[number]) {
    setReviewDecision(row.key, 'approved')
    for (const src of row.stmt.sources) {
      try {
        if (!ddb || !identityId) continue
        await approveLibraryItem(ddb, identityId, src, packId)
      } catch {
        // best-effort
      }
    }
    await log('item_approved', `Approved: ${row.stmt.text || row.section}`)
  }

  async function keepAsGap(row: (typeof rows)[number]) {
    setReviewDecision(row.key, 'gap')
  }

  async function continueToExport() {
    await persist({ status: 'ready_to_export' })
    navigate(`/packs/${packId}/export`)
  }

  return (
    <AppLayout hideFooter>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <Breadcrumb items={[{ label: 'Dashboard', to: '/packs' }, { label: pack.title }]} />
          <h1 className="text-2xl font-semibold text-gray-900">Review and approve</h1>
          <p className="mt-1 text-sm text-gray-500">Check each statement against its source. Approved statements go into the export.</p>
        </div>
        <span className="rounded-full bg-emerald-50 px-3 py-1 text-sm font-medium text-emerald-700">
          Approved {approvedCount} of {rows.length}
        </span>
      </div>

      <div className="mt-6">
        <WizardStepper packId={packId} current="review" />
      </div>

      <div className="rounded-xl bg-white shadow-sm ring-1 ring-gray-100">
        <ul className="divide-y divide-gray-50">
          {rows.map((row) => {
            const decision = pack.reviewDecisions[row.key] ?? 'pending'
            const isGapStatement = row.stmt.status === 'gap'
            return (
              <li
                key={row.key}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6"
              >
                <button className="min-w-0 flex-1 text-left" onClick={() => setActiveKey(row.key)}>
                  <p className="text-xs text-gray-400">{row.section}</p>
                  <p className={`text-sm ${isGapStatement ? 'italic text-orange-700' : 'text-gray-900'}`}>
                    {row.stmt.text || 'No approved evidence for this claim.'}
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <StatusPill status={row.stmt.status} />
                    {row.stmt.sources.map((s) => (
                      <SourceBadge key={s} id={s} />
                    ))}
                  </div>
                </button>
                <div className="flex shrink-0 gap-2">
                  {decision === 'approved' ? (
                    <span className="flex min-h-[44px] items-center rounded-lg bg-emerald-50 px-3 text-sm font-medium text-emerald-700">
                      Approved
                    </span>
                  ) : decision === 'gap' ? (
                    <span className="flex min-h-[44px] items-center rounded-lg bg-gray-100 px-3 text-sm font-medium text-gray-500">
                      Keeping as gap
                    </span>
                  ) : (
                    <>
                      {isGapStatement ? (
                        <Button onClick={() => void keepAsGap(row)}>Keep as gap</Button>
                      ) : (
                        <Button variant="primary" onClick={() => void approve(row)}>
                          Approve
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      </div>

      <p className="mt-3 text-xs text-gray-400">Statements that are not approved stay out of the export.</p>

      <WizardActionBar>
        <Button onClick={() => navigate(`/packs/${packId}/outline`)}>Back</Button>
        <Button variant="primary" onClick={() => void continueToExport()}>
          Continue to export
        </Button>
      </WizardActionBar>

      <Sheet open={!!active} onClose={() => setActiveKey(null)} eyebrow="Retrieval evidence" title="Statement detail">
        {active && (
          <div className="space-y-4 text-sm">
            <p className="text-gray-900">{active.stmt.text || 'No approved evidence for this claim.'}</p>
            <div className="flex flex-wrap gap-2">
              {active.stmt.sources.length ? (
                active.stmt.sources.map((s) => <SourceBadge key={s} id={s} />)
              ) : (
                <span className="text-gray-400">No source — this is a stated gap, not an invented claim.</span>
              )}
            </div>
            <div className="rounded-lg bg-gray-50 p-3 text-xs text-gray-500">
              Decisions are logged to the activity log for this pack.
            </div>
          </div>
        )}
      </Sheet>
    </AppLayout>
  )
}
