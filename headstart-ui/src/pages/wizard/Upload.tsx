import { useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AppLayout } from '../../components/AppLayout'
import { Button } from '../../components/Button'
import { WizardPageShell } from './WizardPageShell'
import { DocIcon, LockIcon, ShieldIcon, UploadIcon } from '../../components/Icons'
import { extractTextFromFile } from '../../lib/extractText'
import { SAMPLE_RFP_FILENAME, SAMPLE_RFP_PAGES, SAMPLE_RFP_TEXT } from '../../sampleRfp'

export function storeUpload(packId: string, filename: string, text: string) {
  sessionStorage.setItem(`headstart.upload.${packId}`, JSON.stringify({ filename, text }))
}

export function Upload() {
  const { packId } = useParams<{ packId: string }>()
  const navigate = useNavigate()
  const [file, setFile] = useState<{ name: string; pages: string; text: string } | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  async function handleFiles(files: FileList | null) {
    const f = files?.[0]
    if (!f) return
    try {
      const text = await extractTextFromFile(f)
      setFile({ name: f.name, pages: `${Math.max(1, Math.round(text.length / 1800))} pages (est.)`, text })
      setError(null)
    } catch {
      setError('Could not read that file — try a .docx or .txt RFP.')
    }
  }

  function useSample() {
    setFile({ name: SAMPLE_RFP_FILENAME, pages: `${SAMPLE_RFP_PAGES} pages`, text: SAMPLE_RFP_TEXT })
  }

  function analyse() {
    if (!packId || !file) return
    storeUpload(packId, file.name, file.text)
    navigate(`/packs/${packId}/analysing`)
  }

  return (
    <AppLayout>
      <WizardPageShell
        crumb="New pitch pack"
        title="Upload the RFP"
        description="Headstart reads the RFP, then builds a sourced starter pack from your approved library."
        step={1}
      >
        <div className="grid grid-cols-[1fr_320px] gap-5">
          <div>
            <div
              className={`flex flex-col items-center justify-center rounded-card border-2 border-dashed px-8 py-14 text-center ${
                dragOver ? 'border-brand-accent bg-brand-accent-subtle' : 'border-border-strong bg-bg-surface'
              }`}
              onDragOver={(e) => {
                e.preventDefault()
                setDragOver(true)
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDragOver(false)
                void handleFiles(e.dataTransfer.files)
              }}
            >
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-brand-accent-subtle text-brand-accent-strong">
                <UploadIcon />
              </div>
              <div className="text-body-medium">Drop the RFP here</div>
              <div className="mt-1 text-small text-text-tertiary">PDF or DOCX, up to 50 MB</div>
              <input
                ref={inputRef}
                type="file"
                accept=".pdf,.docx,.txt"
                className="hidden"
                onChange={(e) => void handleFiles(e.target.files)}
              />
              <Button variant="secondary" className="mt-4" onClick={() => inputRef.current?.click()}>
                <UploadIcon /> Browse files
              </Button>
            </div>

            {error && <p className="mt-2 text-small text-status-risk-fg">{error}</p>}

            <div className="mt-4 flex items-center justify-between rounded-card border border-border bg-bg-surface px-4 py-3">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-md bg-bg-subtle text-text-secondary">
                  <DocIcon />
                </div>
                <div>
                  <div className="text-small-medium">
                    {file?.name === SAMPLE_RFP_FILENAME ? 'No RFP to hand? Try the sample' : 'Sample RFP'}
                  </div>
                  <div className="text-small text-text-tertiary">
                    {SAMPLE_RFP_FILENAME} · {SAMPLE_RFP_PAGES} pages
                  </div>
                </div>
              </div>
              <Button variant="secondary" onClick={useSample}>
                Use sample RFP
              </Button>
            </div>

            {file && (
              <div className="mt-4 rounded-card border border-brand-accent bg-brand-accent-subtle px-4 py-3 text-small-medium text-brand-accent-strong">
                Ready: {file.name} · {file.pages}
              </div>
            )}
          </div>

          <div>
            <div className="rounded-card border border-border bg-bg-surface p-4">
              <div className="text-body-medium mb-3">Headstart will search</div>
              <div className="mb-3 flex gap-2">
                <DocIcon className="mt-0.5 flex-none text-text-secondary" />
                <div>
                  <div className="text-small-medium">Approved proposal and case-study library</div>
                  <div className="text-caption text-text-tertiary">Case studies, proposals</div>
                </div>
              </div>
              <div className="flex gap-2">
                <ShieldIcon className="mt-0.5 flex-none text-text-secondary" />
                <div>
                  <div className="text-small-medium">Credentials and experts dataset</div>
                  <div className="text-caption text-text-tertiary">Skills with proof</div>
                </div>
              </div>
              <div className="mt-3 inline-flex items-center gap-1 rounded-chip bg-status-verified-bg px-2 py-0.5 text-small-medium text-status-verified-fg">
                ✓ Both connected
              </div>
            </div>

            <div className="mt-3 flex items-start gap-2 rounded-card border border-border bg-bg-subtle px-3 py-3 text-small text-text-secondary">
              <LockIcon className="mt-0.5 flex-none" />
              Only documents you are allowed to use are searched. Restricted material never appears, not even as a
              hint.
            </div>
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <Button variant="secondary" onClick={() => navigate('/packs')}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!file} onClick={analyse}>
            Analyse RFP →
          </Button>
        </div>
      </WizardPageShell>
    </AppLayout>
  )
}
