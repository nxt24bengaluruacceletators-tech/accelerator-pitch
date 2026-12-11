import { useEffect, useRef } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AppLayout } from '../../components/AppLayout'
import { Breadcrumb } from '../../components/Breadcrumb'
import { WizardStepper } from '../../components/WizardStepper'
import { usePackWizard } from '../../state/PackWizardContext'
import { useAnalysis, STEP_LABELS } from '../../state/AnalysisContext'
import { CheckCircle, ShieldIcon } from '../../components/Icons'
import { SourceBadge } from '../../components/Badges'

export default function Analysing() {
  const { packId = '' } = useParams()
  const navigate = useNavigate()
  const { pack, loadPack } = usePackWizard()
  const { progress, startAnalysis } = useAnalysis()
  const navigated = useRef(false)

  // The analysis is actually started from Upload.tsx (so it survives
  // navigating straight past this page). This call is a safety net only —
  // startAnalysis no-ops if a run for this packId is already in flight —
  // covering the case where this page is reached directly (e.g. a reload)
  // while nothing is currently running for this pack.
  useEffect(() => {
    if (!pack || pack.status !== 'processing') return
    const rfpText = sessionStorage.getItem(`headstart2.rfp.${packId}`)
    if (!rfpText) return
    startAnalysis(packId, pack.rfpFilename, rfpText)
  }, [pack, packId, startAnalysis])

  const live = progress[packId]
  const stepIndex = live?.stepIndex ?? pack?.currentStep ?? 0
  const stepLabel = live?.stepLabel ?? pack?.stepLabel ?? STEP_LABELS[0]
  const error = live?.error ?? pack?.analysisError ?? null
  const done = live?.done ?? (pack?.status === 'needs_review' && !!pack.pack)

  useEffect(() => {
    if (!done || navigated.current) return
    navigated.current = true
    // PackWizardProvider is shared/kept mounted across the wizard's steps
    // (by design — see PackWizardContext) rather than remounted per route,
    // so it never notices that AnalysisContext just wrote the finished
    // pack to DynamoDB through its own, separate getPack/savePack calls.
    // Without an explicit refetch here, Brief would mount with the same
    // stale in-memory `pack` (status still "processing", pack: null) and
    // show "No analysis yet" even though the real data is already in the
    // database — force a reload of this specific pack before handing off,
    // so Brief renders with the real, just-finished pack on first paint.
    void loadPack(packId).finally(() => {
      navigate(`/packs/${packId}/brief`, { replace: true })
    })
  }, [done, navigate, packId, loadPack])

  const progressPct = Math.round((Math.min(stepIndex, STEP_LABELS.length) / STEP_LABELS.length) * 100)
  const foundSoFar = pack?.pack?.past_work.map((p) => ({ id: p.id, label: p.title })).slice(0, 4) ?? []

  return (
    <AppLayout>
      <Breadcrumb items={[{ label: 'Dashboard', to: '/packs' }, { label: pack?.title ?? 'New pack' }]} />
      <h1 className="text-2xl font-semibold text-gray-900">Building your starter pack</h1>
      <p className="mt-1 text-sm text-gray-500">
        Reading the RFP and searching your approved library. Nothing is invented: gaps are flagged. You can leave
        this page — the run keeps going in the background and the Dashboard will show progress.
      </p>

      <div className="mt-6">
        <WizardStepper packId={packId} current="brief" />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-gray-100">
          <div className="mb-4 flex items-center justify-between">
            <p className="text-sm font-medium text-gray-900">{pack?.rfpFilename}</p>
            <span className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700">
              Processing
            </span>
          </div>
          <div className="mb-1 flex items-center justify-between text-xs text-gray-500">
            <span>
              Step {Math.min(stepIndex + 1, STEP_LABELS.length)} of {STEP_LABELS.length}
            </span>
            <span>About {progressPct}% complete</span>
          </div>
          <div className="mb-4 h-2 w-full overflow-hidden rounded-full bg-gray-100">
            <div className="h-full bg-brand-600 transition-all" style={{ width: `${progressPct}%` }} />
          </div>
          <ul className="space-y-3">
            {STEP_LABELS.map((item, idx) => {
              const stepDone = idx < stepIndex
              const isCurrent = !stepDone && idx === stepIndex
              return (
                <li key={item} className="flex items-center gap-3">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                      stepDone
                        ? 'bg-status-verified-fg text-white'
                        : isCurrent
                          ? 'border-2 border-brand-600'
                          : 'border-2 border-gray-200'
                    }`}
                  >
                    {stepDone && <CheckCircle width={14} height={14} />}
                    {isCurrent && <span className="h-2.5 w-2.5 rounded-full bg-brand-600" />}
                  </span>
                  <span className={stepDone || isCurrent ? 'text-gray-900' : 'text-gray-400'}>
                    {isCurrent ? stepLabel : item}
                  </span>
                </li>
              )
            })}
          </ul>
          {error && <p className="mt-4 text-sm text-red-600">{error}</p>}
        </div>

        <aside className="flex flex-col gap-4">
          <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-gray-100">
            <p className="text-sm font-semibold text-gray-900">Found so far</p>
            {foundSoFar.length === 0 ? (
              <p className="mt-3 text-xs text-gray-400">Searching: retail media, APAC…</p>
            ) : (
              <ul className="mt-3 divide-y divide-gray-50">
                {foundSoFar.map((item) => (
                  <li key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                    <p className="text-sm text-gray-900">{item.label}</p>
                    <SourceBadge id={item.id} />
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex items-start gap-2 rounded-xl bg-status-verified-bg p-4 text-sm text-status-verified-fg">
            <ShieldIcon width={18} height={18} className="mt-0.5 shrink-0" />
            <div>
              <p className="font-medium">Headstart only uses approved, permitted documents.</p>
              <p className="mt-1 text-xs">Where it finds nothing, it says so. A full run can take 30–60 seconds.</p>
            </div>
          </div>
        </aside>
      </div>
    </AppLayout>
  )
}
