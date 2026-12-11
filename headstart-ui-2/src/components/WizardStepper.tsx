import { useNavigate } from 'react-router-dom'
import { usePackWizard } from '../state/PackWizardContext'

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
  const { pack } = usePackWizard()
  const currentIndex = WIZARD_STEPS.findIndex((s) => s.key === current)
  // Every page past Upload/Brief reads from the completed analysis (pack.pack)
  // and already renders a "no analysis yet" fallback when it's missing, so
  // once that analysis exists every step is safe to jump to — not just the
  // ones at or before the current step.
  const hasAnalysis = Boolean(pack?.pack)

  return (
    // Sticks to the top of the scrolling content area so the current step
    // (and the ability to jump to another reachable step) stays visible on
    // long wizard pages, instead of requiring a scroll back to the top.
    <div className="sticky top-0 z-10 -mx-4 mb-4 bg-gray-50 px-4 pb-3 pt-2 md:-mx-8 md:px-8">
      {/* Compact indicator on mobile */}
      <p className="mb-2 text-sm font-medium text-gray-500 sm:hidden">
        Step {currentIndex + 1} of {WIZARD_STEPS.length} · {WIZARD_STEPS[currentIndex].label}
      </p>
      <div className="flex items-center gap-1 overflow-x-auto rounded-xl bg-white p-3 shadow-sm ring-1 ring-gray-100 sm:gap-2">
        {WIZARD_STEPS.map((step, idx) => {
          const done = idx < currentIndex
          const active = idx === currentIndex
          const reachable = idx <= currentIndex || hasAnalysis
          return (
            <div key={step.key} className="flex shrink-0 items-center gap-1 sm:gap-2">
              <button
                disabled={!reachable}
                onClick={() => reachable && navigate(`/packs/${packId}/${step.key}`)}
                className={`flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-2 text-sm font-medium transition-colors
                  ${active || done ? 'text-gray-900' : 'text-gray-400'}
                  ${reachable ? 'cursor-pointer hover:bg-gray-50' : 'cursor-not-allowed'}`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold
                    ${
                      active
                        ? 'bg-brand-600 text-white'
                        : done
                          ? 'bg-status-verified-fg text-white'
                          : 'border-2 border-gray-200 bg-white text-gray-400'
                    }`}
                >
                  {done ? '✓' : idx + 1}
                </span>
                {step.label}
              </button>
              {idx < WIZARD_STEPS.length - 1 && <span className="h-px w-4 shrink-0 bg-gray-200 sm:w-6" />}
            </div>
          )
        })}
      </div>
    </div>
  )
}
