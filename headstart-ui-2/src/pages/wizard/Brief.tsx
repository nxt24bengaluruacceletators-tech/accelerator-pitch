import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AppLayout } from '../../components/AppLayout'
import { Breadcrumb } from '../../components/Breadcrumb'
import { WizardStepper } from '../../components/WizardStepper'
import { Button } from '../../components/Button'
import { WizardActionBar } from '../../components/WizardActionBar'
import { DetailsPanel, type DetailsTab } from '../../components/DetailsPanel'
import { usePackWizard } from '../../state/PackWizardContext'
import { WizardSkeleton } from '../../components/Skeleton'
import { computeMetrics } from '../../lib/metrics'

export default function Brief() {
  const { packId = '' } = useParams()
  const navigate = useNavigate()
  const { pack, loading } = usePackWizard()
  const [detailsTab, setDetailsTab] = useState<DetailsTab | null>(null)

  const metrics = useMemo(() => computeMetrics(pack?.pack ?? null), [pack])

  if (!pack?.pack) {
    return (
      <AppLayout>
        {loading ? <WizardSkeleton /> : <p className="text-sm text-gray-400">No analysis yet for this pack.</p>}
      </AppLayout>
    )
  }
  const { rfp_analysis } = pack.pack

  return (
    <AppLayout hideFooter>
      <Breadcrumb items={[{ label: 'Dashboard', to: '/packs' }, { label: pack.title }]} />
      <h1 className="text-2xl font-semibold text-gray-900">What the client is asking</h1>
      <p className="mt-1 text-sm text-gray-500">Extracted from the RFP. Check each item against its source.</p>

      <div className="mt-6">
        <WizardStepper packId={packId} current="brief" />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard label="Coverage" value={`${metrics.coverage.pct}%`} hint={metrics.coverage.hint} onInfo={() => setDetailsTab('found')} />
        <MetricCard label="Clarity" value={`${metrics.clarity.pct}%`} hint={metrics.clarity.hint} onInfo={() => setDetailsTab('confidence')} />
        <MetricCard
          label="Readiness score"
          value={metrics.readiness.scoreLabel}
          hint="Range −2 to +6"
          onInfo={() => setDetailsTab('readiness')}
        />
      </div>

      <div className="mt-6 space-y-6">
        <Section title="Client goals">
          {rfp_analysis.client_goals.length === 0 ? (
            <EmptyRow />
          ) : (
            rfp_analysis.client_goals.map((g, i) => (
              <InfoRow key={i} text={g.text} page={g.page} onDetails={() => setDetailsTab('found')} />
            ))
          )}
        </Section>
        <Section title="Scope of work">
          {rfp_analysis.scope_of_work.length === 0 ? (
            <EmptyRow />
          ) : (
            rfp_analysis.scope_of_work.map((s, i) => (
              <InfoRow key={i} text={s.text} page={s.page} done onDetails={() => setDetailsTab('found')} />
            ))
          )}
        </Section>
        <Section title="Evaluation criteria">
          {rfp_analysis.evaluation_criteria.length === 0 ? (
            <p className="text-sm text-amber-700">None stated in this RFP. The outline uses the client's ask.</p>
          ) : (
            rfp_analysis.evaluation_criteria.map((c, i) => (
              <InfoRow
                key={i}
                text={c.label}
                page={c.page}
                suffix={c.weight_percent != null ? `${c.weight_percent}%` : undefined}
                onDetails={() => setDetailsTab('found')}
              />
            ))
          )}
        </Section>
        {rfp_analysis.key_dates.length > 0 && (
          <Section title="Key dates">
            {rfp_analysis.key_dates.map((d, i) => (
              <InfoRow key={i} text={`${d.label}: ${d.value}`} page={d.page} onDetails={() => setDetailsTab('found')} />
            ))}
          </Section>
        )}
      </div>

      <WizardActionBar>
        <Button onClick={() => navigate(`/packs/${packId}/upload`)}>Back</Button>
        <Button variant="primary" onClick={() => navigate(`/packs/${packId}/past-work`)}>
          Find past work
        </Button>
      </WizardActionBar>

      <DetailsPanel open={detailsTab !== null} onClose={() => setDetailsTab(null)} pack={pack.pack} initialTab={detailsTab ?? 'found'} />
    </AppLayout>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-gray-100 sm:p-5">
      <h2 className="mb-3 text-sm font-semibold text-gray-900">{title}</h2>
      <div className="space-y-2">{children}</div>
    </div>
  )
}

function InfoRow({
  text,
  page,
  suffix,
  done,
  onDetails,
}: {
  text: string
  page: number | null
  suffix?: string
  done?: boolean
  onDetails: () => void
}) {
  return (
    <button
      onClick={onDetails}
      className="flex w-full items-start justify-between gap-3 border-b border-gray-50 py-2 text-left text-sm last:border-0 hover:bg-gray-50"
    >
      <span className={`flex items-start gap-2 ${done ? 'text-gray-900' : 'text-gray-700'}`}>
        {done && <span className="mt-0.5 text-emerald-600">✓</span>}
        {text}
        {suffix && <span className="text-gray-400">· {suffix}</span>}
      </span>
      {page != null && (
        <span className="shrink-0 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">
          Para {page}
        </span>
      )}
    </button>
  )
}

function EmptyRow() {
  return <p className="text-sm text-gray-400">Not stated in this RFP.</p>
}

function MetricCard({ label, value, hint, onInfo }: { label: string; value: string; hint: string; onInfo: () => void }) {
  return (
    <button
      onClick={onInfo}
      className="rounded-xl bg-white p-5 text-left shadow-sm ring-1 ring-gray-100 transition-shadow hover:shadow-md"
    >
      <p className="text-sm font-medium text-gray-500">{label} <span className="text-gray-300">ⓘ</span></p>
      <p className="mt-1 text-3xl font-semibold text-gray-900">{value}</p>
      <p className="mt-1 text-xs text-gray-400">{hint}</p>
    </button>
  )
}
