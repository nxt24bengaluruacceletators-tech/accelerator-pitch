import { useNavigate } from 'react-router-dom'

export const WIZARD_STEPS = [
  { key: 'upload', label: 'Upload' },
  { key: 'brief', label: 'Brief' },
  { key: 'past-work', label: 'Past work' },
  { key: 'experts', label: 'Experts' },
  { key: 'outline', label: 'Outline' },
  { key: 'review', label: 'Review' },
  { key: 'export', label: 'Export' },
] as const

export type WizardStepKey = (typeof WIZARD_STEPS)[number]['key']

export function WizardStepper({ packId, current }: { packId: string; current: WizardStepKey }) {
  const navigate = useNavigate()
  const currentIndex = WIZARD_STEPS.findIndex((s) => s.key === current)

  return (
    <div className="mb-4">
      {/* Compact indicator on mobile */}
      <p className="mb-2 text-sm font-medium text-gray-500 sm:hidden">
        Step {currentIndex + 1} of {WIZARD_STEPS.length} · {WIZARD_STEPS[currentIndex].label}
      </p>
      <div className="flex gap-2 overflow-x-auto rounded-xl bg-white p-2 shadow-sm ring-1 ring-gray-100 sm:gap-1">
        {WIZARD_STEPS.map((step, idx) => {
          const done = idx < currentIndex
          const active = idx === currentIndex
          const reachable = idx <= currentIndex
          return (
            <button
              key={step.key}
              disabled={!reachable}
              onClick={() => reachable && navigate(`/packs/${packId}/${step.key}`)}
              className={`flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors
                ${active ? 'bg-brand-600 text-white' : done ? 'text-brand-700 hover:bg-brand-50' : 'text-gray-400'}
                ${reachable ? 'cursor-pointer' : 'cursor-not-allowed'}`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px]
                  ${active ? 'bg-white/20' : done ? 'bg-brand-100 text-brand-700' : 'bg-gray-100'}`}
              >
                {done ? '✓' : idx + 1}
              </span>
              {step.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
