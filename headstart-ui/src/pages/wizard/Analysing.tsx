import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AppLayout } from '../../components/AppLayout'
import { WizardPageShell } from './WizardPageShell'
import { DocIcon, CheckIcon, ShieldIcon } from '../../components/Icons'
import { useAuth } from '../../state/AuthContext'
import { usePackWizard } from '../../state/PackWizardContext'
import { runRfpAnalysis } from '../../lib/agent'
import type { PastWorkItem } from '../../types'

const STAGES = [
  { key: 'read', label: 'Read the RFP', detail: 'Extracting goals, scope and evaluation criteria' },
  { key: 'search', label: 'Searching the approved library', detail: 'Case studies and proposals matching the RFP' },
  { key: 'experts', label: 'Matching experts to documented skills', detail: 'Resumes with proof, not invented names' },
  { key: 'outline', label: 'Drafting the story outline', detail: "Built around the client's ask" },
  { key: 'check', label: 'Checking every claim has a source', detail: 'Anything without evidence is flagged as a gap' },
] as const

export function Analysing() {
  const { packId } = useParams<{ packId: string }>()
  const { session } = useAuth()
  const { setPitchPack } = usePackWizard()
  const navigate = useNavigate()
  const [stageIdx, setStageIdx] = useState(0)
  const [found, setFound] = useState<PastWorkItem[]>([])
  const [error, setError] = useState<string | null>(null)
  const [stageElapsedMs, setStageElapsedMs] = useState(0)
  const started = useRef(false)
  const stageChangedAt = useRef(Date.now())

  useEffect(() => {
    if (!packId || !session || started.current) return
    started.current = true
    const raw = sessionStorage.getItem(`headstart.upload.${packId}`)
    if (!raw) {
      navigate(`/packs/${packId}/upload`)
      return
    }
    const { filename, text } = JSON.parse(raw) as { filename: string; text: string }
    const startedAt = Date.now()

    async function run() {
      setStageIdx(1)
      let sawSearch = false
      let sawExperts = false
      let sawSubmit = false
      let gotPack = false
      for await (const event of runRfpAnalysis(session!.idToken, packId!, text)) {
        if (event.kind === 'toolStart') {
          if (event.name === 'search_case_studies_and_proposals' && !sawSearch) {
            sawSearch = true
            setStageIdx(2)
          } else if (event.name === 'match_experts' && !sawExperts) {
            sawExperts = true
            setStageIdx(3)
          } else if (event.name === 'submit_pitch_pack' && !sawSubmit) {
            // The model has finished drafting the outline and started assembling
            // the final pack — this is the only signal we get between "experts
            // matched" and "pack ready" (no tool fires during drafting itself),
            // so without it stage 3 sits active for the whole remaining runtime.
            sawSubmit = true
            setStageIdx(4)
          }
        } else if (event.kind === 'pitchPack') {
          gotPack = true
          setStageIdx(5)
          setFound(event.pack.past_work.slice(0, 3))
          await setPitchPack(event.pack, filename, Date.now() - startedAt)
          setTimeout(() => navigate(`/packs/${packId}/brief`), 600)
        } else if (event.kind === 'error') {
          throw new Error(event.message)
        }
      }
      // The stream can end cleanly (reader hits `done`) without ever producing a
      // pitchPack event — e.g. the agent timed out mid-call and the connection
      // simply closed. Without this check the UI freezes on the last stage
      // forever with no error shown.
      if (!gotPack) {
        throw new Error('The agent stopped responding before finishing this pack. Please try again.')
      }
    }
    run().catch((err) => setError(err instanceof Error ? err.message : 'Analysis failed'))
  }, [packId, session])

  useEffect(() => {
    stageChangedAt.current = Date.now()
    setStageElapsedMs(0)
  }, [stageIdx])

  useEffect(() => {
    if (stageIdx >= STAGES.length) return
    const interval = setInterval(() => setStageElapsedMs(Date.now() - stageChangedAt.current), 1000)
    return () => clearInterval(interval)
  }, [stageIdx])

  const pct = Math.min(95, Math.round((stageIdx / STAGES.length) * 100))
  const stageTakingAWhile = stageElapsedMs > 8000 && stageIdx < STAGES.length

  return (
    <AppLayout>
      <WizardPageShell
        crumb="New pitch pack"
        title="Building your starter pack"
        description="Reading the RFP and searching your approved library. Nothing is invented: gaps are flagged."
        step={1}
      >
        <div className="grid grid-cols-[1fr_320px] gap-5">
          <div className="rounded-card border border-border bg-bg-surface p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-md bg-bg-subtle text-text-secondary">
                  <DocIcon />
                </div>
                <div className="text-body-medium">Processing RFP…</div>
              </div>
              <span className="rounded-chip bg-brand-accent-subtle px-2 py-0.5 text-small-medium text-brand-accent-strong">
                Processing
              </span>
            </div>

            {error ? (
              <p className="text-small text-status-risk-fg">{error}</p>
            ) : (
              <>
                <div className="mb-1 flex justify-between text-small text-text-secondary">
                  <span>
                    Step {Math.min(stageIdx + 1, STAGES.length)} of {STAGES.length}
                  </span>
                  <span>About {pct}% complete</span>
                </div>
                <div className="mb-1 h-1.5 w-full overflow-hidden rounded-full bg-bg-muted">
                  <div className="h-full bg-brand-accent transition-all" style={{ width: `${pct}%` }} />
                </div>
                <p className="mb-5 min-h-[1em] text-small text-text-tertiary">
                  {stageTakingAWhile ? 'Still working — larger RFPs can take up to a minute on this step.' : ''}
                </p>

                <div className="flex flex-col gap-4">
                  {STAGES.map((stage, idx) => {
                    const done = idx < stageIdx
                    const active = idx === stageIdx
                    return (
                      <div key={stage.key} className="flex items-start gap-3">
                        <div
                          className={`mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-full ${
                            done
                              ? 'bg-status-verified-fg text-text-inverse'
                              : active
                                ? 'border-2 border-brand-accent'
                                : 'border border-border-strong'
                          }`}
                        >
                          {done && <CheckIcon />}
                        </div>
                        <div>
                          <div className={`text-body-medium ${done || active ? 'text-text-primary' : 'text-text-tertiary'}`}>
                            {stage.label}
                          </div>
                          <div className="text-small text-text-tertiary">{stage.detail}</div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </>
            )}
          </div>

          <div>
            <div className="rounded-card border border-border bg-bg-surface p-4">
              <div className="text-body-medium mb-3">Found so far</div>
              {found.length === 0 && <p className="text-small text-text-tertiary">Searching…</p>}
              {found.map((item, idx) => (
                <div key={item.id} className={idx > 0 ? 'mt-3 border-t border-border pt-3' : ''}>
                  <p className="text-small">{item.title}</p>
                  <span className="mt-1 inline-flex items-center gap-1 rounded-chip bg-brand-accent-subtle px-2 py-0.5 text-small-medium text-brand-accent-strong">
                    {item.id}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-3 flex items-start gap-2 rounded-card border border-border bg-bg-subtle px-3 py-3 text-small text-text-secondary">
              <ShieldIcon className="mt-0.5 flex-none" />
              Headstart only uses approved, permitted documents. Where it finds nothing, it says so.
            </div>
          </div>
        </div>
      </WizardPageShell>
    </AppLayout>
  )
}
