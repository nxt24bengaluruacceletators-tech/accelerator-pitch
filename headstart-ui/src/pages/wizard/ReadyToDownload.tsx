import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AppLayout } from '../../components/AppLayout'
import { Button } from '../../components/Button'
import { WizardPageShell } from './WizardPageShell'
import { usePackWizard } from '../../state/PackWizardContext'
import { useAuth } from '../../state/AuthContext'
import { listActivity } from '../../lib/dynamo'
import { CheckIcon, ClockIcon, DownloadIcon } from '../../components/Icons'
import type { ActivityEntry } from '../../types'

export function ReadyToDownload() {
  const { packId } = useParams<{ packId: string }>()
  const navigate = useNavigate()
  const { ddb, identityId } = useAuth()
  const { record, loading } = usePackWizard()
  const [activity, setActivity] = useState<ActivityEntry[]>([])

  useEffect(() => {
    if (!ddb || !identityId) return
    listActivity(ddb, identityId, 10).then((entries) => setActivity(entries.filter((e) => e.packId === packId)))
  }, [ddb, identityId, packId])

  if (loading || !record) {
    return (
      <AppLayout>
        <p className="text-body text-text-secondary">Loading…</p>
      </AppLayout>
    )
  }

  const allStatements = record.pack.story_outline.flatMap((s) => s.statements)
  const sourced = allStatements.filter((s) => s.status !== 'gap').length
  const approved = Object.values(record.reviewDecisions).filter((d) => d === 'approved').length
  const gapsFound = record.pack.past_work_gaps.length + record.pack.expert_gaps.length
  const timeToFirstDraft = record.analysisMs ? `${Math.round(record.analysisMs / 1000)}s` : '—'
  const baseName = (record.title || 'Pitch_Starter_Pack').replace(/[^a-z0-9]+/gi, '_')

  return (
    <AppLayout>
      <WizardPageShell
        crumb={record.title}
        title="Your starter pack is ready"
        description="Downloaded to your device. It stays a draft until a reviewer signs off."
        step={7}
        actions={
          <span className="inline-flex items-center gap-1 rounded-chip bg-status-verified-bg px-2 py-0.5 text-small-medium text-status-verified-fg">
            <CheckIcon /> Exported
          </span>
        }
      >
        <div className="grid grid-cols-[1fr_320px] gap-5">
          <div>
            <div className="rounded-card border border-border bg-bg-surface p-5">
              <div className="text-body-medium mb-3">Files</div>
              <div className="flex items-center justify-between rounded-chip border border-border px-3 py-2">
                <div>
                  <div className="text-small-medium">{baseName}.pptx / .pdf</div>
                  <div className="text-caption text-text-tertiary">Exported just now</div>
                </div>
                <Button variant="secondary" onClick={() => navigate(`/packs/${packId}/export`)}>
                  <DownloadIcon /> Export again
                </Button>
              </div>
            </div>

            <div className="mt-4 rounded-card border border-border bg-bg-surface p-5">
              <div className="text-body-medium mb-3">What is inside</div>
              {[
                { label: "The client's ask", detail: `${record.pack.rfp_analysis.client_goals.length} goals, scope and ${record.pack.rfp_analysis.evaluation_criteria.length} evaluation criteria` },
                { label: 'Past work and credentials', detail: `${record.pack.past_work.length} items, each with its source ID` },
                { label: 'Suggested experts', detail: `${record.pack.experts.length} people, with the evidence behind each match` },
                { label: 'Story outline', detail: 'Approved statements only' },
                { label: 'Gaps page', detail: `${gapsFound} gaps stated, nothing invented` },
                { label: 'Evidence appendix', detail: 'Source IDs and retrieved passages' },
              ].map((item) => (
                <div key={item.label} className="mb-3 flex items-start gap-2 last:mb-0">
                  <CheckIcon className="mt-0.5 flex-none text-status-verified-fg" />
                  <div>
                    <div className="text-small-medium">{item.label}</div>
                    <div className="text-caption text-text-tertiary">{item.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="rounded-card border border-border bg-bg-surface p-4">
              <div className="text-body-medium mb-3">How this pack did</div>
              <div className="grid grid-cols-2 gap-3">
                <Stat label="Time to first draft" value={timeToFirstDraft} />
                <Stat label="Statements with a source" value={`${sourced} of ${allStatements.length}`} />
                <Stat label="Gaps found early" value={gapsFound} />
                <Stat label="Reviewer approval" value={`${approved} of ${allStatements.length}`} />
              </div>
              <p className="mt-3 text-caption text-text-tertiary">
                Measured for this pack. Sample data, not a claim about time saved.
              </p>
            </div>

            <div className="mt-3 rounded-card border border-border bg-bg-surface p-4">
              <div className="text-body-medium mb-3">Activity log</div>
              {activity.length === 0 && <p className="text-small text-text-tertiary">No activity yet.</p>}
              {activity.map((entry) => (
                <div key={entry.sk} className="mb-3 flex gap-2 last:mb-0">
                  <ClockIcon className="mt-0.5 flex-none text-text-tertiary" />
                  <div>
                    <div className="text-small">{entry.detail}</div>
                    <div className="text-caption text-text-tertiary">{new Date(entry.at).toLocaleString()}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <Button variant="primary" onClick={() => navigate('/packs')}>
            Back to pitch packs
          </Button>
        </div>
      </WizardPageShell>
    </AppLayout>
  )
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-chip bg-bg-subtle p-3">
      <div className="text-caption text-text-tertiary">{label}</div>
      <div className="text-h3 mt-0.5">{value}</div>
    </div>
  )
}
