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

// Slide lines carry their source IDs as a trailing "[PW-1, EX-2]" suffix
// (see buildSlides in lib/exportPack). Split that out so the preview can
// render it as pills, matching the real deck's content exactly.
function parseLine(line: string): { text: string; sources: string[] } {
  const m = line.match(/^(.*)\s\[([^\]]+)\]\s*$/)
  if (!m) return { text: line, sources: [] }
  return { text: m[1], sources: m[2].split(',').map((s) => s.trim()).filter(Boolean) }
}

export default function Export() {
  const { packId = '' } = useParams()
  const navigate = useNavigate()
  const { pack, persist, log, loading } = usePackWizard()
  const [includeEvidence, setIncludeEvidence] = useState(true)
  const [includeGaps, setIncludeGaps] = useState(true)
  const [includeDecisionLog, setIncludeDecisionLog] = useState(false)
  const [exportingFormat, setExportingFormat] = useState<Format | null>(null)
  const [exportError, setExportError] = useState<string | null>(null)
  const [selectedSlide, setSelectedSlide] = useState(0)
  // First-time export uses the Figma format-selector pattern: pick one
  // format, one primary download button whose label follows the pick. The
  // already-exported/re-download state keeps its own two-button pattern
  // (that's a distinct, deliberate state) and doesn't use this.
  const [format, setFormat] = useState<Format>('pptx')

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
  const activeSlideIndex = slides.length > 0 ? Math.min(selectedSlide, slides.length - 1) : 0
  const activeSlide = slides[activeSlideIndex]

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
    <AppLayout hideFooter>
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
          {alreadyExported ? (
            <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-gray-100 sm:p-5">
              <p className="mb-3 text-sm font-semibold text-gray-900">Re-download</p>
              <div className="grid grid-cols-2 gap-3">
                <Button
                  variant="primary"
                  disabled={exportingFormat !== null}
                  onClick={() => void download('pptx')}
                  className="min-h-[60px] flex-col !items-start !justify-center text-left"
                >
                  <span>{exportingFormat === 'pptx' ? 'Exporting…' : 'Download again (PowerPoint)'}</span>
                  <span className="text-xs font-normal text-white/80">.pptx</span>
                </Button>
                <Button
                  disabled={exportingFormat !== null}
                  onClick={() => void download('pdf')}
                  className="min-h-[60px] flex-col !items-start !justify-center border border-gray-300 text-left"
                >
                  <span>{exportingFormat === 'pdf' ? 'Exporting…' : 'Download again (PDF)'}</span>
                  <span className="text-xs font-normal text-gray-400">.pdf, read-only</span>
                </Button>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-gray-100 sm:p-5">
              <p className="mb-3 text-sm font-semibold text-gray-900">Format</p>
              <div className="grid grid-cols-2 gap-3">
                {(['pptx', 'pdf'] as Format[]).map((f) => (
                  <button
                    key={f}
                    onClick={() => setFormat(f)}
                    aria-pressed={format === f}
                    className={`flex min-h-[44px] items-start gap-2 rounded-lg border px-3 py-3 text-left text-sm font-medium ${
                      format === f ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-gray-200 text-gray-600'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${
                        format === f ? 'border-brand-600' : 'border-gray-300'
                      }`}
                    >
                      {format === f && <span className="h-2 w-2 rounded-full bg-brand-600" />}
                    </span>
                    <span>{f === 'pptx' ? 'PowerPoint (.pptx)' : 'PDF (read-only)'}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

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

          {/* Full slide content card — always the same `slides` array used
              for the actual pptx/pdf export, so preview and download can
              never drift apart. */}
          {activeSlide ? (
            <div className="rounded-lg bg-white p-6 shadow-sm">
              <p className="text-xs text-gray-400">
                Slide {activeSlideIndex + 1} of {slides.length}
              </p>
              <h2 className="mt-1 text-xl font-semibold text-gray-900">{activeSlide.title}</h2>
              {activeSlide.lines.length === 0 ? (
                <p className="mt-4 text-sm text-gray-400">Nothing to show — no approved content for this slide.</p>
              ) : (
                <ol className="mt-4 space-y-3 text-sm text-gray-600">
                  {activeSlide.lines.map((rawLine, i) => {
                    const { text, sources } = parseLine(rawLine)
                    return (
                      <li key={i} className="flex gap-2">
                        <span className="shrink-0 font-semibold text-gray-400">{i + 1}</span>
                        <div className="min-w-0">
                          <p>{text}</p>
                          {sources.length > 0 && (
                            <div className="mt-1 flex flex-wrap gap-1">
                              {sources.map((s) => (
                                <span key={s} className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">
                                  {s}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ol>
              )}
            </div>
          ) : (
            <div className="rounded-lg bg-white p-6 text-sm text-gray-400 shadow-sm">Nothing to preview yet.</div>
          )}

          {/* Horizontal thumbnail strip — numbered, scrollable, current
              slide outlined. Any slide with no real content (e.g. a gaps
              page when there are no gaps, or an appendix nobody approved
              anything into) gets a diagonal-hatch "empty" treatment
              instead of pretending to show content. */}
          <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
            {slides.map((slide, i) => {
              const isEmpty = slide.lines.length === 0
              const isActive = i === activeSlideIndex
              return (
                <button
                  key={i}
                  onClick={() => setSelectedSlide(i)}
                  title={slide.title}
                  className={`flex h-16 w-24 shrink-0 flex-col justify-between rounded-md border p-1.5 text-left transition-colors ${
                    isActive ? 'border-brand-500 ring-2 ring-brand-200' : 'border-gray-200 hover:border-gray-300'
                  } ${isEmpty ? 'bg-gray-50' : 'bg-white shadow-sm'}`}
                  style={
                    isEmpty
                      ? {
                          backgroundImage:
                            'repeating-linear-gradient(45deg, rgba(148,163,184,0.35) 0, rgba(148,163,184,0.35) 1px, transparent 1px, transparent 6px)',
                        }
                      : undefined
                  }
                >
                  <p className={`text-[9px] font-semibold leading-tight line-clamp-2 ${isEmpty ? 'text-gray-400' : 'text-gray-700'}`}>
                    {slide.title}
                  </p>
                  <p className="text-right text-[8px] text-gray-400">{String(i + 1).padStart(2, '0')}</p>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      <WizardActionBar>
        <Button onClick={() => navigate(`/packs/${packId}/review`)}>Back</Button>
        {alreadyExported ? (
          <>
            <Button onClick={() => navigate(`/packs/${packId}/done`)}>Go to summary</Button>
            <Button variant="primary" disabled={exportingFormat !== null} onClick={() => void download('pptx')}>
              {exportingFormat === 'pptx' ? 'Exporting…' : 'Re-export PowerPoint'}
            </Button>
          </>
        ) : (
          <Button variant="primary" disabled={exportingFormat !== null} onClick={() => void download(format)}>
            {exportingFormat === format ? 'Exporting…' : `Download ${format === 'pptx' ? 'PowerPoint' : 'PDF'} →`}
          </Button>
        )}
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
        className={`relative h-7 w-12 shrink-0 rounded-full text-left transition-colors ${checked ? 'bg-brand-600' : 'bg-gray-200'}`}
      >
        {/* `left-1` pins the knob's un-transformed position explicitly —
            relying on `left`/`right: auto` here resolves (via the
            `<button>`'s default `text-align: center`) to the knob's static
            position sitting at the track's horizontal CENTER rather than its
            left edge, so the `translate-x-*` slide distance below used to
            stack on top of that center offset and push the knob flush
            against, or fully past, the track's right edge in both states. */}
        <span
          className={`absolute left-1 top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  )
}
