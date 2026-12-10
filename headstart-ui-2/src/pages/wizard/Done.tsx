import { useNavigate, useParams } from 'react-router-dom'
import { AppLayout } from '../../components/AppLayout'
import { Breadcrumb } from '../../components/Breadcrumb'
import { WizardStepper } from '../../components/WizardStepper'
import { Button } from '../../components/Button'
import { WizardActionBar } from '../../components/WizardActionBar'
import { usePackWizard } from '../../state/PackWizardContext'

export default function Done() {
  const { packId = '' } = useParams()
  const navigate = useNavigate()
  const { pack } = usePackWizard()

  if (!pack) {
    return (
      <AppLayout>
        <p className="text-sm text-gray-400">Pack not found.</p>
      </AppLayout>
    )
  }

  const approved = Object.values(pack.reviewDecisions).filter((d) => d === 'approved').length
  const total = pack.pack ? pack.pack.story_outline.flatMap((s) => s.statements).length : 0
  const gaps = pack.pack
    ? pack.pack.past_work_gaps.length + pack.pack.expert_gaps.length
    : 0
  const seconds = pack.analysisMs ? Math.round(pack.analysisMs / 1000) : null

  return (
    <AppLayout>
      <Breadcrumb items={[{ label: 'Dashboard', to: '/packs' }, { label: pack.title }]} />
      <h1 className="text-2xl font-semibold text-gray-900">Your starter pack is ready</h1>
      <p className="mt-1 text-sm text-gray-500">It stays a draft until a reviewer signs off.</p>

      <div className="mt-6">
        <WizardStepper packId={packId} current="export" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-gray-100">
          <p className="text-sm font-semibold text-gray-900">How this pack did</p>
          <div className="mt-3 grid grid-cols-2 gap-4 text-center">
            <Stat label="Time to first draft" value={seconds ? `${seconds}s` : '—'} />
            <Stat label="Statements with a source" value={`${approved} of ${total}`} />
            <Stat label="Gaps found" value={String(gaps)} />
            <Stat label="Reviewer approval" value={`${approved} of ${total}`} />
          </div>
          <p className="mt-3 text-xs text-gray-400">Measured for this pack. Sample data, not a claim about time saved.</p>
        </div>

        <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-gray-100">
          <p className="text-sm font-semibold text-gray-900">What's inside</p>
          <ul className="mt-3 space-y-2 text-sm text-gray-600">
            <li>✓ The client's ask</li>
            <li>✓ Past work and credentials</li>
            <li>✓ Suggested experts</li>
            <li>✓ Story outline — approved statements only</li>
            <li>✓ Gaps page — nothing invented</li>
          </ul>
        </div>
      </div>

      <WizardActionBar>
        <Button onClick={() => navigate('/packs')}>Back to dashboard</Button>
        <Button
          variant="primary"
          onClick={() => navigate(`/packs/${crypto.randomUUID()}/upload`)}
        >
          Start another pack
        </Button>
      </WizardActionBar>
    </AppLayout>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xl font-semibold text-gray-900">{value}</p>
      <p className="text-xs text-gray-400">{label}</p>
    </div>
  )
}
