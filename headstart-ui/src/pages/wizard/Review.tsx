import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AppLayout } from '../../components/AppLayout'
import { Button } from '../../components/Button'
import { WizardPageShell } from './WizardPageShell'
import { usePackWizard } from '../../state/PackWizardContext'
import { SourceChip, StatusBadge } from '../../components/Badges'
import { ClockIcon, WarnIcon } from '../../components/Icons'
import { useAuth } from '../../state/AuthContext'

interface Row {
  key: string
  sectionTitle: string
  text: string
  sources: string[]
  status: 'verified' | 'needs_review' | 'gap'
}

export function Review() {
  const { packId } = useParams<{ packId: string }>()
  const navigate = useNavigate()
  const { session } = useAuth()
  const { record, loading, setReviewDecision } = usePackWizard()
  const [selectedKey, setSelectedKey] = useState<string | null>(null)

  if (loading || !record) {
    return (
      <AppLayout>
        <p className="text-body text-text-secondary">Loading…</p>
      </AppLayout>
    )
  }

  const rows: Row[] = record.pack.story_outline.flatMap((section, sIdx) =>
    section.statements.map((stmt, stIdx) => ({
      key: `${sIdx}-${stIdx}`,
      sectionTitle: section.title,
      text: stmt.text,
      sources: stmt.sources,
      status: stmt.status,
    })),
  )

  const approvedCount = rows.filter((r) => record.reviewDecisions[r.key] === 'approved').length
  const selected = rows.find((r) => r.key === selectedKey) ?? null
  const evidenceDoc = selected
    ? record.pack.past_work.find((p) => selected.sources.includes(p.id)) ??
      record.pack.experts.find((e) => selected.sources.includes(e.id))
    : null

  function decisionLabel(row: Row): { label: string; disabled: boolean } {
    const decision = record!.reviewDecisions[row.key]
    if (decision === 'approved') return { label: 'Approved', disabled: true }
    if (decision === 'gap') return { label: 'Kept as gap', disabled: true }
    if (row.status === 'gap') return { label: 'Keep as gap', disabled: false }
    return { label: 'Approve', disabled: false }
  }

  async function handleDecide(row: Row) {
    await setReviewDecision(row.key, row.status === 'gap' ? 'gap' : 'approved')
  }

  return (
    <AppLayout>
      <WizardPageShell
        crumb={record.title}
        title="Review and approve"
        description="Check each statement against its source. Approved statements go into the export."
        step={6}
        actions={
          <span className="rounded-chip bg-status-verified-bg px-2 py-0.5 text-small-medium text-status-verified-fg">
            ✓ Approved {approvedCount} of {rows.length}
          </span>
        }
      >
        <div className="mb-4 flex items-start gap-2 rounded-card border border-border bg-status-gap-bg px-3 py-3 text-small text-status-gap-fg">
          <WarnIcon className="mt-0.5 flex-none" />
          AI-generated content — every statement here was produced by a model and may still be wrong.
          Review each one against its cited source before approving, and don't send this to a client unreviewed.
        </div>

        <div className="grid grid-cols-[1fr_340px] gap-5">
          <div className="overflow-hidden rounded-card border border-border bg-bg-surface">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-border text-overline text-text-tertiary">
                  <th className="px-4 py-3">Statement</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Decision</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const { label, disabled } = decisionLabel(row)
                  return (
                    <tr
                      key={row.key}
                      onClick={() => setSelectedKey(row.key)}
                      className={`cursor-pointer border-b border-border last:border-0 ${
                        selectedKey === row.key ? 'bg-brand-accent-subtle' : 'hover:bg-bg-subtle'
                      }`}
                    >
                      <td className="px-4 py-3">
                        <p className="text-body">{row.text}</p>
                        <p className="text-caption text-text-tertiary">{row.sectionTitle}</p>
                      </td>
                      <td className="px-4 py-3">
                        {row.sources[0] ? <SourceChip id={row.sources[0]} /> : <span className="text-text-tertiary">None</span>}
                        {row.sources.length > 1 && (
                          <span className="ml-1 text-small text-text-tertiary">+{row.sources.length - 1}</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={row.status} />
                      </td>
                      <td className="px-4 py-3">
                        <Button
                          variant={disabled ? 'secondary' : 'dark'}
                          disabled={disabled}
                          onClick={(e) => {
                            e.stopPropagation()
                            void handleDecide(row)
                          }}
                        >
                          {label}
                        </Button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div>
            {selected ? (
              <div className="rounded-card border border-border bg-bg-surface p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div className="text-body-medium">Retrieval evidence</div>
                  <button onClick={() => setSelectedKey(null)} className="text-text-tertiary">
                    ✕
                  </button>
                </div>
                <div className="text-overline mb-1 text-text-tertiary">Statement</div>
                <p className="mb-3 text-small">{selected.text}</p>

                {evidenceDoc ? (
                  <>
                    <div className="mb-3 flex gap-2">
                      <SourceChip id={evidenceDoc.id} />
                      <span className="rounded-chip bg-bg-subtle px-2 py-0.5 text-small text-text-secondary">
                        {'type' in evidenceDoc ? evidenceDoc.type : 'Expert'}
                      </span>
                    </div>
                    <h3 className="text-h3 mb-2">
                      {'title' in evidenceDoc ? evidenceDoc.title : evidenceDoc.role_title}
                    </h3>
                    <div className="mb-1 flex justify-between text-small">
                      <span className="text-text-tertiary">Permission</span>
                      <span className="rounded-chip bg-status-verified-bg px-2 py-0.5 text-small-medium text-status-verified-fg">
                        Client shareable
                      </span>
                    </div>
                    <div className="text-overline mt-3 mb-1 text-text-tertiary">Retrieved passage</div>
                    <blockquote className="rounded-chip border-l-2 border-brand-accent bg-bg-subtle p-3 text-small italic text-text-secondary">
                      "{'note' in evidenceDoc ? evidenceDoc.note : evidenceDoc.documented_skills.join(', ')}"
                    </blockquote>
                  </>
                ) : (
                  <p className="text-small text-text-tertiary">No source — this statement is a stated gap.</p>
                )}

                <Button variant="dark" className="mt-4 w-full" onClick={() => void handleDecide(selected)}>
                  {selected.status === 'gap' ? 'Keep as gap' : 'Approve statement'}
                </Button>
              </div>
            ) : (
              <div className="rounded-card border border-border bg-bg-subtle p-4 text-small text-text-secondary">
                Select a statement to see its retrieval evidence.
              </div>
            )}

            <div className="mt-3 flex items-start gap-2 rounded-card border border-border bg-bg-surface px-3 py-3 text-small text-text-secondary">
              <ClockIcon className="mt-0.5 flex-none" />
              Decisions are logged. {session ? `Signed in as ${session.email}.` : ''}
            </div>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between">
          <Button variant="secondary" onClick={() => navigate(`/packs/${packId}/insights`)}>
            View industry insights
          </Button>
          <div className="flex gap-3">
            <Button variant="secondary" onClick={() => navigate(`/packs/${packId}/outline`)}>
              Back
            </Button>
            <Button variant="primary" onClick={() => navigate(`/packs/${packId}/export`)}>
              Continue to export →
            </Button>
          </div>
        </div>
      </WizardPageShell>
    </AppLayout>
  )
}
