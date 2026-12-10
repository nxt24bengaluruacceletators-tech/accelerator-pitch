import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AppLayout } from '../../components/AppLayout'
import { Breadcrumb } from '../../components/Breadcrumb'
import { WizardStepper } from '../../components/WizardStepper'
import { Button } from '../../components/Button'
import { WizardActionBar } from '../../components/WizardActionBar'
import { SourceBadge, GapBanner } from '../../components/Badges'
import { usePackWizard } from '../../state/PackWizardContext'
import { WizardSkeleton } from '../../components/Skeleton'

type Filter = 'all' | 'case_study' | 'proposal' | 'gaps'

export default function PastWork() {
  const { packId = '' } = useParams()
  const navigate = useNavigate()
  const { pack, toggleIncluded, loading } = usePackWizard()
  const [filter, setFilter] = useState<Filter>('all')

  if (!pack?.pack) {
    return (
      <AppLayout>
        {loading ? <WizardSkeleton /> : <p className="text-sm text-gray-400">No analysis yet for this pack.</p>}
      </AppLayout>
    )
  }
  const { past_work, past_work_gaps } = pack.pack
  const items = past_work.filter((item) => {
    if (filter === 'all') return true
    if (filter === 'gaps') return false
    return item.type === filter
  })

  return (
    <AppLayout hideFooter>
      <Breadcrumb items={[{ label: 'Dashboard', to: '/packs' }, { label: pack.title }]} />
      <h1 className="text-2xl font-semibold text-gray-900">Past work and credentials</h1>
      <p className="mt-1 text-sm text-gray-500">From the approved library only. Each item shows its source and why it matched.</p>

      <div className="mt-6">
        <WizardStepper packId={packId} current="past-work" />
      </div>

      <div className="mb-4 flex gap-2 overflow-x-auto">
        {([
          ['all', `All (${past_work.length + past_work_gaps.length})`],
          ['case_study', `Case studies (${past_work.filter((p) => p.type === 'case_study').length})`],
          ['proposal', `Proposals (${past_work.filter((p) => p.type === 'proposal').length})`],
          ['gaps', `Gaps (${past_work_gaps.length})`],
        ] as [Filter, string][]).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-full px-4 text-sm font-medium ${
              filter === key ? 'bg-gray-900 text-white' : 'bg-white text-gray-600 ring-1 ring-gray-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {(filter === 'all' || filter !== 'gaps') &&
          items.map((item) => {
            const included = pack.pastWorkIncluded[item.id] ?? true
            return (
              <div key={item.id} className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-gray-100 sm:p-5">
                <div className="mb-2 flex items-start justify-between gap-2">
                  <span className="text-xs uppercase tracking-wide text-gray-400">
                    {item.type === 'case_study' ? 'Case study' : 'Proposal'}
                  </span>
                  <button
                    onClick={() => toggleIncluded('pastWork', item.id, !included)}
                    className={`flex h-7 w-7 items-center justify-center rounded-full ${
                      included ? 'bg-gray-900 text-white' : 'border border-gray-300 text-transparent'
                    }`}
                    aria-label={included ? 'Included' : 'Excluded'}
                  >
                    ✓
                  </button>
                </div>
                <h3 className="font-semibold text-gray-900">{item.title}</h3>
                <p className="mt-1 text-sm text-gray-500">{item.note}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {item.matched_to.map((m) => (
                    <span key={m} className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                      {m}
                    </span>
                  ))}
                </div>
                <div className="mt-3">
                  <SourceBadge id={item.id} />
                </div>
              </div>
            )
          })}

        {(filter === 'all' || filter === 'gaps') &&
          past_work_gaps.map((gap, i) => (
            <div key={i} className="sm:col-span-2">
              <GapBanner title={gap.title}>
                {gap.reason} The library has no evidence for this part of the RFP (
                {gap.matched_to.join(', ')}). Headstart will not invent one.
              </GapBanner>
            </div>
          ))}
      </div>

      <p className="mt-4 text-sm text-gray-500">
        {Object.values(pack.pastWorkIncluded).filter(Boolean).length} of {past_work.length} items included ·{' '}
        {past_work_gaps.length} gap{past_work_gaps.length === 1 ? '' : 's'} will appear in the pack.
      </p>

      <WizardActionBar>
        <Button onClick={() => navigate(`/packs/${packId}/brief`)}>Back</Button>
        <Button variant="primary" onClick={() => navigate(`/packs/${packId}/experts`)}>
          Match experts
        </Button>
      </WizardActionBar>
    </AppLayout>
  )
}
