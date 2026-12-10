import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AppLayout } from '../../components/AppLayout'
import { WizardStepper } from '../../components/WizardStepper'
import { useAuth } from '../../state/AuthContext'
import { usePackWizard } from '../../state/PackWizardContext'
import { runRfpAnalysis, TOOL_LABELS } from '../../lib/agent'
import { CheckCircle } from '../../components/Icons'

const CHECKLIST_ORDER = [
  'Read the RFP',
  'Extracted the client’s ask',
  'Searching the approved library',
  'Matching experts to documented skills',
  'Checking every claim has a source',
]

export default function Analysing() {
  const { packId = '' } = useParams()
  const navigate = useNavigate()
  const { session } = useAuth()
  const { pack, setAnalysisResult } = usePackWizard()
  const [completed, setCompleted] = useState<Set<string>>(new Set(['Read the RFP', 'Extracted the client’s ask']))
  const [error, setError] = useState<string | null>(null)
  const started = useRef(false)

  useEffect(() => {
    if (started.current || !session) return
    started.current = true

    const rfpText = sessionStorage.getItem(`headstart2.rfp.${packId}`) ?? ''
    const sessionId = crypto.randomUUID()
    const startedAt = Date.now()

    async function run() {
      try {
        for await (const event of runRfpAnalysis(session!.idToken, sessionId, rfpText)) {
          if (event.kind === 'toolStart') {
            const label = TOOL_LABELS[event.name]
            if (label) setCompleted((prev) => new Set(prev).add(label))
          }
          if (event.kind === 'pitchPack') {
            setCompleted(new Set(CHECKLIST_ORDER))
            await setAnalysisResult(event.pack, Date.now() - startedAt)
            navigate(`/packs/${packId}/brief`, { replace: true })
          }
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Analysis failed')
      }
    }
    void run()
  }, [session, packId, navigate, setAnalysisResult])

  const progressPct = Math.round((completed.size / CHECKLIST_ORDER.length) * 100)

  return (
    <AppLayout>
      <p className="text-xs text-gray-400">Dashboard / {pack?.title ?? 'New pack'}</p>
      <h1 className="text-2xl font-semibold text-gray-900">Building your starter pack</h1>
      <p className="mt-1 text-sm text-gray-500">
        Reading the RFP and searching your approved library. Nothing is invented: gaps are flagged.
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
          <div className="mb-4 h-2 w-full overflow-hidden rounded-full bg-gray-100">
            <div className="h-full bg-brand-600 transition-all" style={{ width: `${progressPct}%` }} />
          </div>
          <ul className="space-y-3">
            {CHECKLIST_ORDER.map((item) => {
              const done = completed.has(item)
              return (
                <li key={item} className="flex items-center gap-3">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                      done ? 'bg-emerald-500 text-white' : 'border-2 border-gray-200'
                    }`}
                  >
                    {done && <CheckCircle width={14} height={14} />}
                  </span>
                  <span className={done ? 'text-gray-900' : 'text-gray-400'}>{item}</span>
                </li>
              )
            })}
          </ul>
          {error && <p className="mt-4 text-sm text-red-600">{error}</p>}
        </div>

        <aside className="rounded-xl bg-white p-4 text-sm text-gray-500 shadow-sm ring-1 ring-gray-100">
          <p className="font-medium text-gray-900">Headstart only uses approved, permitted documents.</p>
          <p className="mt-1 text-xs">Where it finds nothing, it says so. A full run can take 30–60 seconds.</p>
        </aside>
      </div>
    </AppLayout>
  )
}
