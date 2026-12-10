import { useNavigate, useParams } from 'react-router-dom'
import { AppLayout } from '../../components/AppLayout'
import { Breadcrumb } from '../../components/Breadcrumb'
import { WizardStepper } from '../../components/WizardStepper'
import { Button } from '../../components/Button'
import { WizardActionBar } from '../../components/WizardActionBar'
import { SourceBadge, GapBanner } from '../../components/Badges'
import { usePackWizard } from '../../state/PackWizardContext'
import { WizardSkeleton } from '../../components/Skeleton'
import { Avatar } from '../../components/Avatar'

export default function Experts() {
  const { packId = '' } = useParams()
  const navigate = useNavigate()
  const { pack, toggleIncluded, loading } = usePackWizard()

  if (!pack?.pack) {
    return (
      <AppLayout>
        {loading ? <WizardSkeleton /> : <p className="text-sm text-gray-400">No analysis yet for this pack.</p>}
      </AppLayout>
    )
  }
  const { experts, expert_gaps } = pack.pack

  return (
    <AppLayout hideFooter>
      <Breadcrumb items={[{ label: 'Dashboard', to: '/packs' }, { label: pack.title }]} />
      <h1 className="text-2xl font-semibold text-gray-900">Suggested experts</h1>
      <p className="mt-1 text-sm text-gray-500">Matched using documented skills only. Each person shows the evidence behind the match.</p>

      <div className="mt-6">
        <WizardStepper packId={packId} current="experts" />
      </div>

      {expert_gaps.map((gap, i) => (
        <div key={i} className="mb-4">
          <GapBanner title={`No expert with documented ${gap.skill} skills`}>{gap.reason}</GapBanner>
        </div>
      ))}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {experts.map((expert) => {
          const included = pack.expertsIncluded[expert.id] ?? true
          return (
            <div key={expert.id} className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-gray-100 sm:p-5">
              <div className="mb-3 flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <Avatar seed={expert.id} label={expert.role_title} size="md" />
                  <div>
                    <p className="font-semibold text-gray-900">{expert.id}</p>
                    <p className="text-xs text-gray-500">{expert.role_title}</p>
                  </div>
                </div>
                <button
                  onClick={() => toggleIncluded('experts', expert.id, !included)}
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                    included ? 'bg-gray-900 text-white' : 'border border-gray-300 text-transparent'
                  }`}
                  aria-label={included ? 'Included' : 'Excluded'}
                >
                  ✓
                </button>
              </div>
              <p className="mb-1 text-xs font-medium text-gray-400">Documented skills</p>
              <div className="mb-3 flex flex-wrap gap-1.5">
                {expert.documented_skills.map((s) => (
                  <span key={s} className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                    {s}
                  </span>
                ))}
              </div>
              <p className="mb-1 text-xs font-medium text-gray-400">Matched to</p>
              <div className="mb-3 flex flex-wrap gap-1.5">
                {expert.matched_to.map((m) => (
                  <span key={m} className="rounded-full bg-brand-50 px-2 py-0.5 text-xs text-brand-700">
                    {m}
                  </span>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {expert.evidence.map((e) => (
                  <SourceBadge key={e} id={e} />
                ))}
              </div>
            </div>
          )
        })}
      </div>

      <div className="mt-4 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
        Availability is not checked. Confirm each person before the pack goes to the client.
      </div>

      <WizardActionBar>
        <Button onClick={() => navigate(`/packs/${packId}/past-work`)}>Back</Button>
        <Button variant="primary" onClick={() => navigate(`/packs/${packId}/outline`)}>
          Draft story outline
        </Button>
      </WizardActionBar>
    </AppLayout>
  )
}
