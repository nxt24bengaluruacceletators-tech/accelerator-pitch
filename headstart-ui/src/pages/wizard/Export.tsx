import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AppLayout } from '../../components/AppLayout'
import { Button } from '../../components/Button'
import { WizardPageShell } from './WizardPageShell'
import { usePackWizard } from '../../state/PackWizardContext'
import { downloadBlob, exportPdf, exportPpt, type ExportOptions } from '../../lib/exportPack'
import { WarnIcon } from '../../components/Icons'

export function Export() {
  const { packId } = useParams<{ packId: string }>()
  const navigate = useNavigate()
  const { record, loading, markExported } = usePackWizard()
  const [format, setFormat] = useState<'pptx' | 'pdf'>('pptx')
  const [includeEvidenceAppendix, setIncludeEvidenceAppendix] = useState(true)
  const [includeGapsPage, setIncludeGapsPage] = useState(true)
  const [includeReviewerLog, setIncludeReviewerLog] = useState(false)
  const [busy, setBusy] = useState(false)

  if (loading || !record) {
    return (
      <AppLayout>
        <p className="text-body text-text-secondary">Loading…</p>
      </AppLayout>
    )
  }

  const allStatements = record.pack.story_outline.flatMap((s) => s.statements)
  const notApproved = allStatements.length - Object.values(record.reviewDecisions).filter((d) => d === 'approved').length

  const slidesPreview = [
    "The client's ask",
    'Our approach',
    'Proof: past work',
    'Suggested experts',
    'Story outline',
    ...(includeGapsPage ? ['Gaps and evidence'] : []),
  ]

  async function handleExport() {
    setBusy(true)
    try {
      const opts: ExportOptions = { format, includeEvidenceAppendix, includeGapsPage, includeReviewerLog }
      const baseName = (record!.title || 'Pitch_Starter_Pack').replace(/[^a-z0-9]+/gi, '_')
      if (format === 'pptx') {
        const blob = await exportPpt(record!, opts)
        downloadBlob(blob, `${baseName}.pptx`)
      } else {
        const blob = exportPdf(record!, opts)
        downloadBlob(blob, `${baseName}.pdf`)
      }
      await markExported()
      navigate(`/packs/${packId}/done`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AppLayout>
      <WizardPageShell
        crumb={record.title}
        title="Export the starter pack"
        description="Choose a format. Only approved statements are included."
        step={7}
      >
        <div className="grid grid-cols-[320px_1fr] gap-5">
          <div>
            <div className="mb-4 rounded-card border border-border bg-bg-surface p-4">
              <div className="text-body-medium mb-3">Format</div>
              <div className="flex gap-3">
                <FormatCard
                  label="PowerPoint"
                  caption="Editable slides (.pptx)"
                  active={format === 'pptx'}
                  onClick={() => setFormat('pptx')}
                />
                <FormatCard label="PDF" caption="Read-only (.pdf)" active={format === 'pdf'} onClick={() => setFormat('pdf')} />
              </div>
            </div>

            <div className="mb-4 rounded-card border border-border bg-bg-surface p-4">
              <div className="text-body-medium mb-3">Include</div>
              <Toggle
                label="Evidence appendix"
                caption="Source IDs and retrieved passages"
                value={includeEvidenceAppendix}
                onChange={setIncludeEvidenceAppendix}
              />
              <Toggle
                label="Gaps page"
                caption="Where the library has no evidence"
                value={includeGapsPage}
                onChange={setIncludeGapsPage}
              />
              <Toggle
                label="Reviewer decision log"
                caption="Who approved what, and when"
                value={includeReviewerLog}
                onChange={setIncludeReviewerLog}
              />
            </div>

            <div className="rounded-card border border-border bg-bg-surface p-4">
              <div className="text-body-medium mb-2">Template</div>
              <select className="w-full rounded-chip border border-border px-3 py-2 text-body" disabled>
                <option>Standard pitch starter</option>
              </select>
            </div>

            {notApproved > 0 && (
              <div className="mt-4 flex items-start gap-2 rounded-card border border-status-gap-fg bg-status-gap-bg px-3 py-3 text-small text-status-gap-fg">
                <WarnIcon className="mt-0.5 flex-none" />
                {notApproved} statement{notApproved === 1 ? '' : 's'} not approved yet
              </div>
            )}
          </div>

          <div>
            <div className="mb-3 flex items-center justify-between">
              <div className="text-body-medium">Preview</div>
              <span className="text-small text-text-tertiary">{slidesPreview.length} slides · sample layout</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {slidesPreview.map((title, idx) => (
                <div key={title} className="rounded-card border border-border bg-bg-surface p-4">
                  <div className="text-small text-text-tertiary">{String(idx + 1).padStart(2, '0')}</div>
                  <div className="text-body-medium mt-1">{title}</div>
                  <div className="mt-3 h-2 w-3/4 rounded bg-bg-muted" />
                  <div className="mt-1.5 h-2 w-1/2 rounded bg-bg-muted" />
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <Button variant="secondary" onClick={() => navigate(`/packs/${packId}/review`)}>
            Back
          </Button>
          <Button variant="primary" disabled={busy} onClick={handleExport}>
            {busy ? 'Exporting…' : `Export ${format === 'pptx' ? 'PowerPoint' : 'PDF'} →`}
          </Button>
        </div>
      </WizardPageShell>
    </AppLayout>
  )
}

function FormatCard({ label, caption, active, onClick }: { label: string; caption: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`flex-1 rounded-card border p-3 text-left ${
        active ? 'border-brand-accent bg-brand-accent-subtle' : 'border-border bg-bg-surface'
      }`}
    >
      <div className="text-body-medium">{label}</div>
      <div className="text-caption text-text-tertiary">{caption}</div>
    </button>
  )
}

function Toggle({
  label,
  caption,
  value,
  onChange,
}: {
  label: string
  caption: string
  value: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <div className="mb-3 flex items-center justify-between last:mb-0">
      <div>
        <div className="text-small-medium">{label}</div>
        <div className="text-caption text-text-tertiary">{caption}</div>
      </div>
      <button
        onClick={() => onChange(!value)}
        className={`relative h-5 w-9 flex-none rounded-full transition-colors ${value ? 'bg-brand-ink' : 'bg-bg-muted'}`}
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${value ? 'translate-x-4' : 'translate-x-0.5'}`}
        />
      </button>
    </div>
  )
}
