import { useNavigate, useParams } from 'react-router-dom'
import { AppLayout } from '../../components/AppLayout'
import { Button } from '../../components/Button'
import { WizardPageShell } from './WizardPageShell'
import { usePackWizard } from '../../state/PackWizardContext'
import { CheckIcon } from '../../components/Icons'

export function Brief() {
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

  const { rfp_analysis } = record.pack

  return (
    <AppLayout>
      <WizardPageShell
        crumb={record.title}
        title="What the client is asking"
        description="Extracted from the RFP. Check each item against its page reference."
        step={2}
        actions={
          <Button variant="secondary" disabled>
            View RFP
          </Button>
        }
      >
        <div className="grid grid-cols-2 gap-5">
          <div className="rounded-card border border-border bg-bg-surface p-5">
            <h3 className="text-h3 mb-3">Client goals</h3>
            {rfp_analysis.client_goals.length === 0 && (
              <p className="text-small text-text-tertiary">No goals extracted.</p>
            )}
            {rfp_analysis.client_goals.map((goal, idx) => (
              <div key={idx} className="mb-3 flex items-start justify-between gap-3 border-b border-border pb-3 last:mb-0 last:border-0 last:pb-0">
                <div className="flex gap-3">
                  <span className="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-bg-muted text-small-medium">
                    {idx + 1}
                  </span>
                  <p className="text-body">{goal.text}</p>
                </div>
                {goal.page && (
                  <span className="flex-none rounded-chip bg-brand-accent-subtle px-2 py-0.5 text-small-medium text-brand-accent-strong">
                    RFP p.{goal.page}
                  </span>
                )}
              </div>
            ))}
          </div>

          <div className="rounded-card border border-border bg-bg-surface p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-h3">How bids will be judged</h3>
            </div>
            {rfp_analysis.evaluation_criteria.map((c, idx) => (
              <div key={idx} className="mb-3">
                <div className="mb-1 flex justify-between text-small-medium">
                  <span>{c.label}</span>
                  <span>{c.weight_percent != null ? `${c.weight_percent}%` : '—'}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-bg-muted">
                  <div
                    className="h-full bg-brand-accent"
                    style={{ width: `${c.weight_percent ?? 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-card border border-border bg-bg-surface p-5">
            <h3 className="text-h3 mb-3">Scope of work</h3>
            {rfp_analysis.scope_of_work.map((s, idx) => (
              <div key={idx} className="mb-2 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <CheckIcon className="text-status-verified-fg" />
                  <p className="text-body">{s.text}</p>
                </div>
                {s.page && (
                  <span className="flex-none rounded-chip bg-brand-accent-subtle px-2 py-0.5 text-small-medium text-brand-accent-strong">
                    RFP p.{s.page}
                  </span>
                )}
              </div>
            ))}
          </div>

          <div className="rounded-card border border-border bg-bg-surface p-5">
            <h3 className="text-h3 mb-3">Key dates</h3>
            {rfp_analysis.key_dates.map((d, idx) => (
              <div key={idx} className="mb-2 flex items-center justify-between">
                <span className="text-body text-text-secondary">{d.label}</span>
                <span className="text-body-medium">{d.value}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between">
          <p className="text-small text-text-tertiary">Extracted automatically. You review it before anything is exported.</p>
          <div className="flex gap-3">
            <Button variant="secondary" onClick={() => navigate(`/packs/${packId}/upload`)}>
              Back
            </Button>
            <Button variant="primary" onClick={() => navigate(`/packs/${packId}/past-work`)}>
              Find past work →
            </Button>
          </div>
        </div>
      </WizardPageShell>
    </AppLayout>
  )
}
