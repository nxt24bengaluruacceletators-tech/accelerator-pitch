import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AppLayout } from '../../components/AppLayout'
import { Button } from '../../components/Button'
import { WizardPageShell } from './WizardPageShell'
import { usePackWizard } from '../../state/PackWizardContext'
import { SourceChip, GapBadge } from '../../components/Badges'
import { CheckIcon } from '../../components/Icons'

type Filter = 'all' | 'case_study' | 'proposal' | 'gaps'

export function PastWork() {
  const { packId } = useParams<{ packId: string }>()
  const navigate = useNavigate()
  const { record, loading, toggleIncluded } = usePackWizard()
  const [filter, setFilter] = useState<Filter>('all')

  if (loading || !record) {
    return (
      <AppLayout>
        <p className="text-body text-text-secondary">Loading…</p>
      </AppLayout>
    )
  }

  const { past_work, past_work_gaps } = record.pack
  const caseStudies = past_work.filter((i) => i.type === 'case_study')
  const proposals = past_work.filter((i) => i.type === 'proposal')
  const includedCount = past_work.filter((i) => record.pastWorkIncluded[i.id] !== false).length

  const visibleItems =
    filter === 'all' ? past_work : filter === 'case_study' ? caseStudies : filter === 'proposal' ? proposals : []
  const showGaps = filter === 'all' || filter === 'gaps'

  const criteriaCount = new Set(record.pack.rfp_analysis.evaluation_criteria.map((c) => c.label)).size

  return (
    <AppLayout>
      <WizardPageShell
        crumb={record.title}
        title="Past work and credentials"
        description="From the approved library only. Each item shows its source and why it matched."
        step={3}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex gap-2">
            <FilterPill active={filter === 'all'} onClick={() => setFilter('all')} label={`All ${past_work.length}`} />
            <FilterPill
              active={filter === 'case_study'}
              onClick={() => setFilter('case_study')}
              label={`Case studies ${caseStudies.length}`}
            />
            <FilterPill
              active={filter === 'proposal'}
              onClick={() => setFilter('proposal')}
              label={`Proposals ${proposals.length}`}
            />
            <FilterPill
              active={filter === 'gaps'}
              onClick={() => setFilter('gaps')}
              label={`Gaps ${past_work_gaps.length}`}
            />
          </div>
          <span className="text-small text-text-tertiary">Matched against {criteriaCount} evaluation criteria</span>
        </div>

        <div className="grid grid-cols-2 gap-4">
          {visibleItems.map((item) => {
            const included = record.pastWorkIncluded[item.id] !== false
            return (
              <div key={item.id} className="rounded-card border border-border bg-bg-surface p-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="rounded-chip bg-bg-subtle px-2 py-0.5 text-small-medium text-text-secondary">
                    {item.type === 'case_study' ? 'Case study' : 'Proposal'}
                  </span>
                  <button
                    onClick={() => toggleIncluded('pastWork', item.id)}
                    className={`flex h-6 w-6 items-center justify-center rounded border ${
                      included ? 'border-brand-ink bg-brand-ink text-text-inverse' : 'border-border-strong'
                    }`}
                    title={included ? 'Included — click to exclude' : 'Excluded — click to include'}
                  >
                    {included && <CheckIcon />}
                  </button>
                </div>
                <h3 className="text-h3 mb-1">{item.title}</h3>
                <p className="mb-3 text-small text-text-secondary">Library note: {item.note}</p>
                <div className="mb-3 text-small-medium text-text-tertiary">
                  MATCHED TO{' '}
                  {item.matched_to.map((m) => (
                    <span key={m} className="ml-1 rounded-chip bg-bg-subtle px-2 py-0.5 text-text-secondary">
                      {m}
                    </span>
                  ))}
                </div>
                <div className="flex items-center justify-between">
                  <SourceChip id={item.id} />
                  <span className="text-small text-text-tertiary">Approved library</span>
                </div>
              </div>
            )
          })}

          {showGaps &&
            past_work_gaps.map((gap, idx) => (
              <div
                key={idx}
                className="rounded-card border border-dashed border-status-gap-fg bg-status-gap-bg p-4"
              >
                <GapBadge label="Gap" />
                <h3 className="text-h3 mt-2 mb-1">{gap.title}</h3>
                <p className="mb-3 text-small text-text-secondary">
                  {gap.reason} Headstart will not invent one.
                </p>
                <div className="mb-3 text-small-medium text-text-tertiary">
                  MATCHED TO{' '}
                  {gap.matched_to.map((m) => (
                    <span key={m} className="ml-1 rounded-chip bg-white/60 px-2 py-0.5 text-text-secondary">
                      {m}
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Button variant="secondary" disabled>
                    Mark as known gap
                  </Button>
                  <Button variant="ghost" disabled>
                    Ask knowledge team
                  </Button>
                </div>
              </div>
            ))}
        </div>

        <div className="mt-6 flex items-center justify-between">
          <p className="text-small text-text-tertiary">
            {includedCount} of {past_work.length} items included · {past_work_gaps.length} gap
            {past_work_gaps.length === 1 ? '' : 's'} will appear in the pack
          </p>
          <div className="flex gap-3">
            <Button variant="secondary" onClick={() => navigate(`/packs/${packId}/brief`)}>
              Back
            </Button>
            <Button variant="primary" onClick={() => navigate(`/packs/${packId}/experts`)}>
              Match experts →
            </Button>
          </div>
        </div>
      </WizardPageShell>
    </AppLayout>
  )
}

function FilterPill({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      onClick={onClick}
      className={`rounded-chip px-3 py-1.5 text-small-medium ${
        active ? 'bg-brand-ink text-text-inverse' : 'border border-border bg-bg-surface text-text-secondary'
      }`}
    >
      {label}
    </button>
  )
}
