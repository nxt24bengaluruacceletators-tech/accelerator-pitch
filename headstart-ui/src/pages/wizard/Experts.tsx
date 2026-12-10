import { useNavigate, useParams } from 'react-router-dom'
import { AppLayout } from '../../components/AppLayout'
import { Button } from '../../components/Button'
import { WizardPageShell } from './WizardPageShell'
import { usePackWizard } from '../../state/PackWizardContext'
import { SourceChip, GapBadge } from '../../components/Badges'
import { CheckIcon, ClockIcon } from '../../components/Icons'

export function Experts() {
  const { packId } = useParams<{ packId: string }>()
  const navigate = useNavigate()
  const { record, loading, toggleIncluded } = usePackWizard()

  if (loading || !record) {
    return (
      <AppLayout>
        <p className="text-body text-text-secondary">Loading…</p>
      </AppLayout>
    )
  }

  const { experts, expert_gaps } = record.pack
  const includedCount = experts.filter((e) => record.expertsIncluded[e.id] !== false).length

  return (
    <AppLayout>
      <WizardPageShell
        crumb={record.title}
        title="Suggested experts"
        description="Matched using documented skills only. Each entry shows the evidence behind the match — real anonymized identifiers, never invented names."
        step={4}
      >
        <div className="grid grid-cols-3 gap-4">
          {experts.map((expert) => {
            const included = record.expertsIncluded[expert.id] !== false
            return (
              <div key={expert.id} className="rounded-card border border-border bg-bg-surface p-4">
                <div className="mb-3 flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-accent-subtle text-small-medium text-brand-accent-strong">
                      {expert.id.replace('EXP-', '').slice(-2)}
                    </div>
                    <div>
                      <div className="text-body-medium">{expert.id}</div>
                      <div className="text-small text-text-secondary">{expert.role_title}</div>
                    </div>
                  </div>
                  <button
                    onClick={() => toggleIncluded('experts', expert.id)}
                    className={`flex h-6 w-6 flex-none items-center justify-center rounded border ${
                      included ? 'border-brand-ink bg-brand-ink text-text-inverse' : 'border-border-strong'
                    }`}
                  >
                    {included && <CheckIcon />}
                  </button>
                </div>

                <div className="text-overline mb-1 text-text-tertiary">Documented skills</div>
                <div className="mb-3 flex flex-wrap gap-1.5">
                  {expert.documented_skills.map((s) => (
                    <span key={s} className="rounded-chip bg-bg-subtle px-2 py-0.5 text-small text-text-secondary">
                      {s}
                    </span>
                  ))}
                </div>

                <div className="text-overline mb-1 text-text-tertiary">Matched to</div>
                <div className="mb-3 flex flex-wrap gap-1.5">
                  {expert.matched_to.map((m) => (
                    <span key={m} className="rounded-chip bg-brand-accent-subtle px-2 py-0.5 text-small-medium text-brand-accent-strong">
                      {m}
                    </span>
                  ))}
                </div>

                <div className="text-overline mb-1 text-text-tertiary">Evidence</div>
                <div className="flex flex-wrap gap-1.5">
                  {expert.evidence.map((ev) => (
                    <SourceChip key={ev} id={ev} />
                  ))}
                </div>
              </div>
            )
          })}
        </div>

        {expert_gaps.map((gap, idx) => (
          <div key={idx} className="mt-4 rounded-card border border-dashed border-status-gap-fg bg-status-gap-bg p-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex gap-3">
                <GapBadge label={`No expert with documented ${gap.skill} skills`} />
              </div>
              <Button variant="secondary" disabled>
                Mark as known gap
              </Button>
            </div>
            <p className="mt-2 text-small text-text-secondary">
              {gap.reason} Headstart will not suggest someone it cannot back up.
            </p>
          </div>
        ))}

        <div className="mt-5 flex items-start gap-2 rounded-card border border-border bg-bg-subtle px-3 py-3 text-small text-text-secondary">
          <ClockIcon className="mt-0.5 flex-none" />
          Availability is not checked. Confirm each person before the pack goes to the client.
        </div>

        <div className="mt-6 flex items-center justify-between">
          <p className="text-small text-text-tertiary">
            {includedCount} experts included · {expert_gaps.length} gap{expert_gaps.length === 1 ? '' : 's'} will
            appear in the pack
          </p>
          <div className="flex gap-3">
            <Button variant="secondary" onClick={() => navigate(`/packs/${packId}/past-work`)}>
              Back
            </Button>
            <Button variant="primary" onClick={() => navigate(`/packs/${packId}/outline`)}>
              Draft story outline →
            </Button>
          </div>
        </div>
      </WizardPageShell>
    </AppLayout>
  )
}
