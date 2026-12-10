import { useNavigate, useParams } from 'react-router-dom'
import { AppLayout } from '../../components/AppLayout'
import { Button } from '../../components/Button'
import { WizardPageShell } from './WizardPageShell'
import { usePackWizard } from '../../state/PackWizardContext'
import { SourceChip, StatusBadge } from '../../components/Badges'
import { LockIcon, WarnIcon } from '../../components/Icons'

export function Outline() {
  const { packId } = useParams<{ packId: string }>()
  const navigate = useNavigate()
  const { record, loading } = usePackWizard()

  if (loading || !record) {
    return (
      <AppLayout>
        <p className="text-body text-text-secondary">Loading…</p>
      </AppLayout>
    )
  }

  const { story_outline } = record.pack
  const allStatements = story_outline.flatMap((s) => s.statements)
  const sourced = allStatements.filter((s) => s.status !== 'gap').length
  const gaps = allStatements.filter((s) => s.status === 'gap')
  const needsReview = allStatements.filter((s) => s.status === 'needs_review').length

  return (
    <AppLayout>
      <WizardPageShell
        crumb={record.title}
        title="Story outline"
        description="Built around the client's ask. Every statement links to a source or is marked as a gap."
        step={5}
      >
        <div className="grid grid-cols-[1fr_300px] gap-5">
          <div className="rounded-card border border-border bg-bg-surface">
            {story_outline.map((section, idx) => (
              <div key={idx} className="border-b border-border p-5 last:border-0">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-ink text-small-medium text-text-inverse">
                      {idx + 1}
                    </span>
                    <h3 className="text-h3">{section.title}</h3>
                  </div>
                  {section.criterion_label && (
                    <span className="rounded-chip bg-bg-subtle px-2 py-0.5 text-small-medium text-text-secondary">
                      {section.criterion_label}
                    </span>
                  )}
                </div>
                {section.statements.map((stmt, sIdx) => (
                  <div
                    key={sIdx}
                    className={`mb-2 flex items-start justify-between gap-3 py-1 ${
                      stmt.status === 'gap' ? 'text-status-gap-fg' : ''
                    }`}
                  >
                    <p className="text-body">{stmt.text}</p>
                    <div className="flex flex-none items-center gap-1.5">
                      {stmt.sources.map((s) => (
                        <SourceChip key={s} id={s} />
                      ))}
                      <StatusBadge status={stmt.status} />
                    </div>
                  </div>
                ))}
              </div>
            ))}
            {story_outline.length === 0 && (
              <p className="p-5 text-body text-text-secondary">No outline yet.</p>
            )}
          </div>

          <div>
            <div className="rounded-card border border-border bg-bg-surface p-4">
              <div className="text-body-medium mb-3">Pack check</div>
              <Row label="Statements with a source" value={`${sourced} of ${allStatements.length}`} />
              <Row label="Gaps stated" value={gaps.length} accent="gap" />
              <Row label="Needs review" value={needsReview} accent="review" />
            </div>

            {gaps.length > 0 && (
              <div className="mt-3 rounded-card border border-dashed border-status-gap-fg bg-status-gap-bg p-4">
                <div className="mb-2 flex items-center gap-2 text-small-medium text-status-gap-fg">
                  <WarnIcon /> {gaps.length} gap{gaps.length === 1 ? '' : 's'} to close
                </div>
                {gaps.map((g, i) => (
                  <div key={i} className="text-small text-status-gap-fg">
                    {g.text}
                  </div>
                ))}
                <p className="mt-2 text-small text-text-secondary">
                  Add approved evidence to the library, or leave these as stated gaps.
                </p>
              </div>
            )}

            <div className="mt-3 flex items-start gap-2 rounded-card border border-border bg-bg-subtle px-3 py-3 text-small text-text-secondary">
              <LockIcon className="mt-0.5 flex-none" />
              This is a draft until a reviewer approves each statement.
            </div>
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <Button variant="secondary" onClick={() => navigate(`/packs/${packId}/experts`)}>
            Back
          </Button>
          <Button variant="primary" onClick={() => navigate(`/packs/${packId}/review`)}>
            Review and approve →
          </Button>
        </div>
      </WizardPageShell>
    </AppLayout>
  )
}

function Row({ label, value, accent }: { label: string; value: string | number; accent?: 'gap' | 'review' }) {
  const color = accent === 'gap' ? 'text-status-gap-fg' : accent === 'review' ? 'text-brand-accent' : ''
  return (
    <div className="mb-2 flex items-center justify-between text-small">
      <span className="text-text-secondary">{label}</span>
      <span className={`text-body-medium ${color}`}>{value}</span>
    </div>
  )
}
