import { CheckIcon } from './Icons'

export const WIZARD_STEPS = ['Upload', 'Brief', 'Past work', 'Experts', 'Outline', 'Review', 'Export'] as const

export function WizardSteps({ current }: { current: number }) {
  return (
    <div className="mb-6 flex items-center rounded-card border border-border bg-bg-surface px-4 py-3">
      {WIZARD_STEPS.map((label, idx) => {
        const stepNum = idx + 1
        const isDone = stepNum < current
        const isActive = stepNum === current
        return (
          <div key={label} className="flex flex-1 items-center last:flex-none">
            <div className="flex items-center gap-2">
              <div
                className={`flex h-6 w-6 flex-none items-center justify-center rounded-full text-small-medium ${
                  isDone
                    ? 'bg-brand-ink text-text-inverse'
                    : isActive
                      ? 'bg-brand-accent text-text-inverse'
                      : 'bg-bg-muted text-text-tertiary'
                }`}
              >
                {isDone ? <CheckIcon /> : stepNum}
              </div>
              <span className={`text-small-medium whitespace-nowrap ${isActive ? 'text-text-primary' : isDone ? 'text-text-primary' : 'text-text-tertiary'}`}>
                {label}
              </span>
            </div>
            {idx < WIZARD_STEPS.length - 1 && <div className="mx-3 h-px flex-1 bg-border" />}
          </div>
        )
      })}
    </div>
  )
}
