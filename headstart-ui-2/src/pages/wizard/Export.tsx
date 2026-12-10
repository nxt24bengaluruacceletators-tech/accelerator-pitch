import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AppLayout } from '../../components/AppLayout'
import { Breadcrumb } from '../../components/Breadcrumb'
import { WizardStepper } from '../../components/WizardStepper'
import { Button } from '../../components/Button'
import { WizardActionBar } from '../../components/WizardActionBar'
import { usePackWizard } from '../../state/PackWizardContext'
import { WizardSkeleton } from '../../components/Skeleton'
import { buildSlides, downloadBlob, exportPdf, exportPpt, type Format } from '../../lib/exportPack'

export default function Export() {
  const { packId = '' } = useParams()
  const navigate = useNavigate()
  const { pack, persist, log, loading } = usePackWizard()
  const [includeEvidence, setIncludeEvidence] = useState(true)
  const [includeGaps, setIncludeGaps] = useState(true)
  const [includeDecisionLog, setIncludeDecisionLog] = useState(false)
  const [exportingFormat, setExportingFormat] = useState<Format | null>(null)
  const [exportError, setExportError] = useState<string | null>(null)

  const slides = useMemo(() => {
    if (!pack?.pack) return []
    return buildSlides(pack, {
      includeEvidenceAppendix: includeEvidence,
      includeGapsPage: includeGaps,
      includeReviewerLog: includeDecisionLog,
    })
  }, [pack, includeEvidence, includeGaps, includeDecisionLog])

  if (!pack?.pack) {
    return (
      <AppLayout>
        {loading ? <WizardSkeleton /> : <p className="text-sm text-gray-400">No analysis yet for this pack.</p>}
      </AppLayout>
    )
  }

  const alreadyExported = pack.status === 'exported'

  let notApproved = 0
  pack.pack.story_outline.forEach((section, sIdx) => {
    section.statements.forEach((stmt, stIdx) => {
      const key = `${sIdx}-${stIdx}`
      if (stmt.status !== 'gap' && pack.reviewDecisions[key] !== 'approved') notApproved += 1
    })
  })

  const filenameBase = pack.title.replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '') || 'pitch-pack'

  async function download(format: Format) {
    setExportingFormat(format)
    setExportError(null)
    try {
      const blob = format === 'pptx' ? await exportPpt(slides) : exportPdf(slides)
      if (!blob || blob.size === 0) throw new Error('Generated file was empty')
      downloadBlob(blob, `${filenameBase}.${format}`)
      await persist({ status: 'exported', exportedAt: new Date().toISOString() })
      await log('pack_exported', `Exported ${format.toUpperCase()} starter pack`)
    } catch (e) {
      setExportError(e instanceof Error ? e.message : 'Export failed. Please try again.')
    } finally {
      setExportingFormat(null)
    }
  }

  return (
    <AppLayout>
      <Breadcrumb items={[{ label: 'Dashboard', to: '/packs' }, { label: pack.title }]} />
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Export the starter pack</h1>
          <p className="mt-1 text-sm text-gray-500">Choose a format. Only approved statements are included.</p>
        </div>
        {alreadyExported && (
          <span className="shrink-0 rounded-full bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700">
            Exported {pack.exportedAt ? new Date(pack.exportedAt).toLocaleString() : ''}
          </span>
        )}
      </div>

      <div className="mt-6">
        <WizardStepper packId={packId} current="export" />
      </div>

      {alreadyExported && (
        <div className="mb-6 rounded-xl border border-dashed border-brand-200 bg-brand-50/60 p-4 text-sm text-brand-800">
          This pack has already been exported. Downloading again regenerates the file from the pack's current state
          — re-export if you've changed anything in Review since the last export.
        </div>
      )}

      {exportError && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{exportError}</div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-gray-100 sm:p-5">
            <p className="mb-3 text-sm font-semibold text-gray-900">{alreadyExported ? 'Re-download' : 'Download'}</p>
            <div className="grid grid-cols-2 gap-3">
              <Button
                variant="primary"
                disabled={exportingFormat !== null}
                onClick={() => void download('pptx')}
                className="min-h-[60px] flex-col !items-start !justify-center text-left"
              >
                <span>{exportingFormat === 'pptx' ? 'Exporting…' : alreadyExported ? 'Download again (PowerPoint)' : 'Download PowerPoint'}</span>
                <span className="text-xs font-normal text-white/80">.pptx</span>
              </Button>
              <Button
                disabled={exportingFormat !== null}
                onClick={() => void download('pdf')}
                className="min-h-[60px] flex-col !items-start !justify-center border border-gray-300 text-left"
              >
                <span>{exportingFormat === 'pdf' ? 'Exporting…' : alreadyExported ? 'Download again (PDF)' : 'Download PDF'}</span>
                <span className="text-xs font-normal text-gray-400">.pdf, read-only</span>
              </Button>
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
          <p className="mb-3 text-xs font-medium text-gray-400">Preview · {slides.length} slide{slides.length === 1 ? '' : 's'}</p>

          {/* Thumbnail strip reflecting the real, generated slide deck. */}
          <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
            {slides.map((slide, i) => (
              <div
                key={i}
                className="flex h-16 w-24 shrink-0 flex-col justify-between rounded-md border border-gray-200 bg-white p-1.5 shadow-sm"
                title={slide.title}
              >
                <p className="text-[9px] font-semibold leading-tight text-gray-700 line-clamp-2">{slide.title}</p>
                <p className="text-right text-[8px] text-gray-400">{String(i + 1).padStart(2, '0')}</p>
              </div>
            ))}
          </div>

          {slides[1] && (
            <div className="rounded-lg bg-white p-6 shadow-sm">
              <p className="text-xs text-gray-400">{slides[0]?.title}</p>
              <h2 className="mt-1 text-xl font-semibold text-gray-900">{slides[1].title}</h2>
              <ol className="mt-4 space-y-2 text-sm text-gray-600">
                {slides[1].lines.slice(0, 3).map((line, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="font-semibold text-gray-400">{i + 1}</span>
                    {line}
                  </li>
                ))}
                {slides[1].lines.length === 0 && <li className="text-gray-400">Nothing to show.</li>}
              </ol>
            </div>
          )}
        </div>
      </div>

      <WizardActionBar>
        <Button onClick={() => navigate(`/packs/${packId}/review`)}>Back</Button>
        {alreadyExported && (
          <Button onClick={() => navigate(`/packs/${packId}/done`)}>Go to summary</Button>
        )}
        <Button variant="primary" disabled={exportingFormat !== null} onClick={() => void download('pptx')}>
          {exportingFormat === 'pptx' ? 'Exporting…' : alreadyExported ? 'Re-export PowerPoint' : 'Download PowerPoint'}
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
