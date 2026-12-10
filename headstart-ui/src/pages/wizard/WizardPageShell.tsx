import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { WizardSteps } from '../../components/WizardSteps'

export function WizardPageShell({
  crumb,
  title,
  description,
  step,
  actions,
  children,
}: {
  crumb: string
  title: string
  description: string
  step: number
  actions?: ReactNode
  children: ReactNode
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <div className="text-small text-text-tertiary">
          <Link to="/packs" className="hover:underline">
            Pitch packs
          </Link>{' '}
          / {crumb}
        </div>
        {actions}
      </div>
      <h1 className="text-h1 mb-1">{title}</h1>
      <p className="mb-5 text-body text-text-secondary">{description}</p>
      <WizardSteps current={step} />
      {children}
    </div>
  )
}
