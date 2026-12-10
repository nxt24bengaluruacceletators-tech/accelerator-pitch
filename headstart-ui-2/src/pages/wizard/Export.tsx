import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AppLayout } from '../../components/AppLayout'
import { Breadcrumb } from '../../components/Breadcrumb'
import { WizardStepper } from '../../components/WizardStepper'
import { Button } from '../../components/Button'
import { WizardActionBar } from '../../components/WizardActionBar'
import { usePackWizard } from '../../state/PackWizardContext'

type Format = 'pptx' | 'pdf'

export default function Export() {
  const { packId = '' } = useParams()
  const navigate = useNavigate()
  const { pack, persist, log } = usePackWizard()
  const [format, setFormat] = useState<Format>('pptx')
  const [includeEvidence, setIncludeEvidence] = useState(true)
  const [includeGaps, setIncludeGaps] = useState(true)
  const [includeDecisionLog, setIncludeDecisionLog] = useState(false)
  const [exporting, setExporting] = useState(false)

  if (!pack?.pack) {
    return (
      <AppLayout>
        <p className="text-sm text-gray-400">No analysis yet for this pack.</p>
      </AppLayout>
    )
  }

  let notApproved = 0
  pack.pack.story_outline.forEach((section, sIdx) => {
    section.statements.forEach((stmt, stIdx) => {
      const key = `${sIdx}-${stIdx}`
      if (stmt.status !== 'gap' && pack.reviewDecisions[key] !== 'approved') notApproved += 1
    })
  })

  async function download() {
    setExporting(true)
    try {
      await persist({ status: 'exported', exportedAt: new Date().toISOString() })
      await log('pack_exported', `Exported ${format.toUpperCase()} starter pack`)
      navigate(`/packs/${packId}/done`)
    } finally {
      setExporting(false)
    }
  }

  return (
    <AppLayout>
      <Breadcrumb items={[{ label: 'Dashboard', to: '/packs' }, { label: pack.title }]} />
      <h1 className="text-2xl font-semibold text-gray-900">Export the starter pack</h1>
      <p className="mt-1 text-sm text-gray-500">Choose a format. Only approved statements are included.</p>

      <div className="mt-6">
        <WizardStepper packId={packId} current="export" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-gray-100 sm:p-5">
            <p className="mb-3 text-sm font-semibold text-gray-900">Format</p>
            <div className="grid grid-cols-2 gap-3">
              {(['pptx', 'pdf'] as Format[]).map((f) => (
                <button
                  key={f}
                  onClick={() => setFormat(f)}
                  className={`min-h-[44px] rounded-lg border px-3 py-3 text-left text-sm font-medium ${
                    format === f ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-gray-200 text-gray-600'
                  }`}
                >
                  {f === 'pptx' ? 'PowerPoint (.pptx)' : 'PDF (read-only)'}
                </button>
              ))}
            </div>
          </div>

          {notApproved > 0 && (
            <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50 p-4 text-sm text-amber-800">
              {notApproved} statement{notApproved === 1 ? '' : 's'} not approved yet. They are left out of the
              export.
            </div>
          )}

          <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-gray-100 sm:p-5">
            <p className="mb-3 text-sm font-semibold text-gray-900">Include</p>
            <Toggle label="Evidence appendix" hint="Source IDs and retrieved passages" checked={includeEvidence} onChange={setIncludeEvidence} />
            <Toggle label="Gaps page" hint="Where the library has no evidence" checked={includeGaps} onChange={setIncludeGaps} />
            <Toggle label="Reviewer decision log" hint="Who approved what, and when" checked={includeDecisionLog} onChange={setIncludeDecisionLog} />
          </div>
        </div>

        <div className="rounded-xl bg-gray-100 p-6">
          <p className="mb-3 text-xs font-medium text-gray-400">Preview</p>
          <div className="rounded-lg bg-white p-6 shadow-sm">
            <p className="text-xs text-gray-400">Our approach</p>
            <h2 className="mt-1 text-xl font-semibold text-gray-900">We have done this before, and we can show it.</h2>
            <ol className="mt-4 space-y-2 text-sm text-gray-600">
              {pack.pack.past_work.slice(0, 3).map((item, i) => (
                <li key={item.id} className="flex gap-2">
                  <span className="font-semibold text-gray-400">{i + 1}</span>
                  {item.note}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>

      <WizardActionBar>
        <Button onClick={() => navigate(`/packs/${packId}/review`)}>Back</Button>
        <Button variant="primary" disabled={exporting} onClick={() => void download()}>
          {exporting ? 'Exporting…' : `Download ${format === 'pptx' ? 'PowerPoint' : 'PDF'}`}
        </Button>
      </WizardActionBar>
    </AppLayout>
  )
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-gray-50 py-3 last:border-0">
      <div>
        <p className="text-sm font-medium text-gray-900">{label}</p>
        <p className="text-xs text-gray-400">{hint}</p>
      </div>
      <button
        onClick={() => onChange(!checked)}
        aria-pressed={checked}
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${checked ? 'bg-brand-600' : 'bg-gray-200'}`}
      >
        <span
          className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  )
}
