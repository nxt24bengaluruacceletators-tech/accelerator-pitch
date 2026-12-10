import { useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AppLayout } from '../../components/AppLayout'
import { WizardStepper } from '../../components/WizardStepper'
import { Button } from '../../components/Button'
import { UploadIcon, LockIcon } from '../../components/Icons'
import { usePackWizard } from '../../state/PackWizardContext'
import { extractTextFromFile } from '../../lib/extractText'
import { SAMPLE_RFP_FILENAME, SAMPLE_RFP_TEXT } from '../../sampleRfp'

export default function Upload() {
  const { packId = '' } = useParams()
  const navigate = useNavigate()
  const { createDraft } = usePackWizard()
  const [dragOver, setDragOver] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  async function proceed(filename: string, text: string) {
    createDraft(packId, filename)
    sessionStorage.setItem(`headstart2.rfp.${packId}`, text)
    navigate(`/packs/${packId}/analysing`)
  }

  async function onFile(f: File) {
    setError(null)
    if (f.size > 50 * 1024 * 1024) {
      setError('File is larger than 50 MB.')
      return
    }
    setFile(f)
  }

  async function analyse() {
    if (!file) return
    try {
      const text = await extractTextFromFile(file)
      await proceed(file.name, text)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read file')
    }
  }

  return (
    <AppLayout>
      <p className="text-xs text-gray-400">Dashboard / New pitch pack</p>
      <h1 className="text-2xl font-semibold text-gray-900">Upload the RFP</h1>
      <p className="mt-1 text-sm text-gray-500">
        Headstart reads the RFP, then builds a sourced starter pack from your approved library.
      </p>

      <div className="mt-6">
        <WizardStepper packId={packId} current="upload" />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div>
          <div
            onDragOver={(e) => {
              e.preventDefault()
              setDragOver(true)
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragOver(false)
              const f = e.dataTransfer.files?.[0]
              if (f) void onFile(f)
            }}
            className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition-colors sm:p-12 ${
              dragOver ? 'border-brand-500 bg-brand-50' : 'border-gray-300 bg-white'
            }`}
          >
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-600">
              <UploadIcon />
            </div>
            <p className="font-medium text-gray-900">{file ? file.name : 'Drop the RFP here'}</p>
            <p className="mt-1 text-sm text-gray-400">PDF or DOCX, up to 50 MB</p>
            <input
              ref={inputRef}
              type="file"
              accept=".pdf,.docx"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void onFile(f)
              }}
            />
            <Button onClick={() => inputRef.current?.click()} className="mt-4">
              Browse files
            </Button>
          </div>

          {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

          <div className="mt-4 flex flex-col gap-3 rounded-xl bg-white p-4 shadow-sm ring-1 ring-gray-100 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium text-gray-900">No RFP to hand? Try the sample</p>
              <p className="text-xs text-gray-400">{SAMPLE_RFP_FILENAME}</p>
            </div>
            <Button onClick={() => void proceed(SAMPLE_RFP_FILENAME, SAMPLE_RFP_TEXT)}>Use sample RFP</Button>
          </div>
        </div>

        <aside className="space-y-4">
          <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-gray-100">
            <p className="mb-3 text-sm font-semibold text-gray-900">Headstart will search</p>
            <div className="space-y-3 text-sm">
              <div>
                <p className="font-medium text-gray-900">Approved proposal and case-study library</p>
                <p className="text-xs text-gray-400">Case studies, proposals</p>
              </div>
              <div>
                <p className="font-medium text-gray-900">Credentials and experts dataset</p>
                <p className="text-xs text-gray-400">Skills with proof</p>
              </div>
            </div>
            <span className="mt-3 inline-block rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
              ✓ Both connected
            </span>
          </div>
          <div className="flex items-start gap-2 rounded-xl bg-white p-4 text-xs text-gray-500 shadow-sm ring-1 ring-gray-100">
            <LockIcon width={16} height={16} className="mt-0.5 shrink-0" />
            Only documents you are allowed to use are searched. Restricted material never appears, not even as a
            hint.
          </div>
        </aside>
      </div>

      <div className="mt-6 flex justify-end gap-3">
        <Button onClick={() => navigate('/packs')}>Cancel</Button>
        <Button variant="primary" disabled={!file} onClick={analyse}>
          Analyse RFP
        </Button>
      </div>
    </AppLayout>
  )
}
