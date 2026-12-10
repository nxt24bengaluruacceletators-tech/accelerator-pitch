import { AppLayout } from '../components/AppLayout'

export default function Help() {
  return (
    <AppLayout>
      <p className="text-xs text-gray-400">Workspace</p>
      <h1 className="text-2xl font-semibold text-gray-900">Help and instructions</h1>
      <div className="mt-6 space-y-4 rounded-xl bg-white p-4 shadow-sm ring-1 ring-gray-100 sm:p-6">
        <Step n={1} title="Upload an RFP" text="Drop a PDF or DOCX, or try the sample RFP." />
        <Step n={2} title="Review the brief" text="Check coverage, clarity and readiness against the client's ask." />
        <Step n={3} title="Check past work and experts" text="Only approved, permitted library items are ever shown. Gaps are stated, never invented." />
        <Step n={4} title="Approve the outline" text="Every statement is sourced or flagged as a gap before it can be approved." />
        <Step n={5} title="Export" text="Only approved statements are included in the exported pack." />
      </div>
    </AppLayout>
  )
}

function Step({ n, title, text }: { n: number; title: string; text: string }) {
  return (
    <div className="flex gap-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-700">
        {n}
      </span>
      <div>
        <p className="font-medium text-gray-900">{title}</p>
        <p className="text-sm text-gray-500">{text}</p>
      </div>
    </div>
  )
}
