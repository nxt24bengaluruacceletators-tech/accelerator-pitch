import { useNavigate, useParams } from 'react-router-dom'
import { AppLayout } from '../../components/AppLayout'
import { Breadcrumb } from '../../components/Breadcrumb'
import { WizardStepper } from '../../components/WizardStepper'
import { Button } from '../../components/Button'
import { WizardActionBar } from '../../components/WizardActionBar'
import { SourceBadge, StatusPill } from '../../components/Badges'
import { usePackWizard } from '../../state/PackWizardContext'
import { WizardSkeleton } from '../../components/Skeleton'

export default function Outline() {
  const { packId = '' } = useParams()
  const navigate = useNavigate()
  const { pack, loading } = usePackWizard()

  if (!pack?.pack) {
    return (
      <AppLayout>
        {loading ? <WizardSkeleton /> : <p className="text-sm text-gray-400">No analysis yet for this pack.</p>}
      </AppLayout>
    )
  }
  const { story_outline } = pack.pack
  const statements = story_outline.flatMap((s) => s.statements)
  const withSource = statements.filter((s) => s.status !== 'gap').length
  const gaps = statements.filter((s) => s.status === 'gap').length

  return (
    <AppLayout hideFooter>
      <Breadcrumb items={[{ label: 'Dashboard', to: '/packs' }, { label: pack.title }]} />
      <h1 className="text-2xl font-semibold text-gray-900">Story outline</h1>
      <p className="mt-1 text-sm text-gray-500">
        Your pitch story, built around what the client asked for. Every statement shows where it came from, or is
        marked as a gap.
      </p>

      <div className="mt-6">
        <WizardStepper packId={packId} current="outline" />
      </div>

      <div className="mb-6 grid grid-cols-3 gap-4 text-center sm:text-left">
        <Stat label="Statements" value={statements.length} />
        <Stat label="With a source" value={withSource} />
        <Stat label="Gaps" value={gaps} tone="orange" />
      </div>

      <div className="space-y-5">
        {story_outline.map((section, idx) => (
          <div key={idx} className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-gray-100 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold text-gray-900">{section.title}</h2>
              {section.criterion_label && (
                <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs text-gray-600">
                  {section.criterion_label}
                </span>
              )}
            </div>
            <ul className="space-y-3">
              {section.statements.map((stmt, sIdx) => (
                <li key={sIdx} className="border-t border-gray-50 pt-3 first:border-0 first:pt-0">
                  <p className={`text-sm ${stmt.status === 'gap' ? 'italic text-orange-700' : 'text-gray-800'}`}>
                    {stmt.status === 'gap' && !stmt.text ? 'No approved evidence for this claim.' : stmt.text}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <StatusPill status={stmt.status} />
                    {stmt.sources.map((src) => (
                      <SourceBadge key={src} id={src} />
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <WizardActionBar>
        <Button onClick={() => navigate(`/packs/${packId}/experts`)}>Back</Button>
        <Button variant="primary" onClick={() => navigate(`/packs/${packId}/review`)}>
          Review and approve
        </Button>
      </WizardActionBar>
    </AppLayout>
  )
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: 'orange' }) {
  return (
    <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-gray-100">
      <p className={`text-2xl font-semibold ${tone === 'orange' ? 'text-orange-600' : 'text-gray-900'}`}>{value}</p>
      <p className="text-xs text-gray-400">{label}</p>
    </div>
  )
}
