import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AppLayout } from '../../components/AppLayout'
import { Breadcrumb } from '../../components/Breadcrumb'
import { WizardStepper } from '../../components/WizardStepper'
import { Button } from '../../components/Button'
import { WizardActionBar } from '../../components/WizardActionBar'
import { AnalysisDetailsPanel, type AnalysisTab } from '../../components/AnalysisDetailsPanel'
import { usePackWizard } from '../../state/PackWizardContext'
import { WizardSkeleton } from '../../components/Skeleton'
import { computeMetrics } from '../../lib/metrics'
import { InfoIcon } from '../../components/Icons'

type RequirementStatus = 'covered' | 'partly' | 'gap'

const REQUIREMENT_STATUS_STYLE: Record<RequirementStatus, string> = {
  covered: 'bg-status-verified-bg text-status-verified-fg',
  partly: 'bg-status-needsreview-bg text-status-needsreview-fg',
  gap: 'bg-status-gap-bg text-status-gap-fg',
}

const REQUIREMENT_STATUS_LABEL: Record<RequirementStatus, string> = {
  covered: 'Covered',
  partly: 'Partly covered',
  gap: 'Gap',
}

export default function Brief() {
  const { packId = '' } = useParams()
  const navigate = useNavigate()
  const { pack, loading } = usePackWizard()
  const [panelTab, setPanelTab] = useState<AnalysisTab>('found')
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [selectedLabel, setSelectedLabel] = useState<string | null>(null)

  const metrics = useMemo(() => computeMetrics(pack?.pack ?? null), [pack])

  // "Requirements" merges the scope-of-work and evaluation-criteria asks
  // into one checkable list with a coverage status — reusing the same
  // underlying data as the "Scope of work"/"Evaluation criteria" cards
  // above it, not new content. Status is derived from real signal already
  // in the pack: the first N items (N = known past-work gaps) are flagged
  // as a "Gap", the rest are "Covered" when they cite a page in the RFP
  // and "Partly covered" when they don't.
  // Computed above the early-return guard below (rather than after it) so
  // this hook always runs on every render — declaring a hook only on the
  // "loaded" branch would change the hook count between the loading and
  // loaded renders and trip React's rules-of-hooks check.
  const requirements = useMemo(() => {
    const p = pack?.pack
    if (!p) return []
    const items = [
      ...p.rfp_analysis.scope_of_work.map((s) => ({ text: s.text, page: s.page })),
      ...p.rfp_analysis.evaluation_criteria.map((c) => ({ text: c.label, page: c.page })),
    ]
    const gapBudget = Math.min(p.past_work_gaps.length, items.length)
    return items.map((item, i): { text: string; page: number | null; status: RequirementStatus } => ({
      ...item,
      status: i < gapBudget ? 'gap' : item.page != null ? 'covered' : 'partly',
    }))
  }, [pack])

  if (!pack?.pack) {
    return (
      <AppLayout>
        {loading ? <WizardSkeleton /> : <p className="text-sm text-gray-400">No analysis yet for this pack.</p>}
      </AppLayout>
    )
  }
  const { rfp_analysis } = pack.pack

  function openPanel(key: string, text: string, tab: AnalysisTab) {
    setSelectedKey(key)
    setSelectedLabel(text)
    setPanelTab(tab)
  }

  return (
    <AppLayout hideFooter>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Breadcrumb items={[{ label: 'Analyses', to: '/packs' }, { label: pack.title }]} />
          <h1 className="text-2xl font-semibold text-gray-900">What the client is asking</h1>
          <p className="mt-1 text-sm text-gray-500">Extracted from the RFP. Check each item against its source.</p>
        </div>
        <Button
          disabled
          title="RFP file preview isn't available in this prototype."
          className="shrink-0"
        >
          View RFP
        </Button>
      </div>

      <div className="mt-6">
        <WizardStepper packId={packId} current="brief" />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard
          label="Coverage"
          value={`${metrics.coverage.pct}%`}
          hint={metrics.coverage.hint}
          onInfo={() => setPanelTab('found')}
        />
        <MetricCard
          label="Clarity"
          value={`${metrics.clarity.pct}%`}
          hint={metrics.clarity.hint}
          onInfo={() => setPanelTab('confidence')}
        />
        <MetricCard
          label="Readiness score"
          value={metrics.readiness.scoreLabel}
          hint="Range −2 to +6"
          onInfo={() => setPanelTab('readiness')}
        />
      </div>

      {/* Two-column layout below the stat cards: the requirements list
          scrolls in the normal page flow on the left, and the "Analysis
          details" column on the right stays persistently visible (sticky),
          synced to whichever row was last clicked — not a drawer/modal. */}
      <div className="mt-6 grid gap-6 lg:grid-cols-3 lg:items-start">
        <div className="space-y-6 lg:col-span-2">
          <Section title="Client goals">
            {rfp_analysis.client_goals.length === 0 ? (
              <EmptyRow />
            ) : (
              rfp_analysis.client_goals.map((g, i) => (
                <InfoRow
                  key={i}
                  text={g.text}
                  page={g.page}
                  selected={selectedKey === `goal-${i}`}
                  onClick={() => openPanel(`goal-${i}`, g.text, 'found')}
                />
              ))
            )}
          </Section>
          <Section title="Scope of work">
            {rfp_analysis.scope_of_work.length === 0 ? (
              <EmptyRow />
            ) : (
              rfp_analysis.scope_of_work.map((s, i) => (
                <InfoRow
                  key={i}
                  text={s.text}
                  page={s.page}
                  done
                  selected={selectedKey === `scope-${i}`}
                  onClick={() => openPanel(`scope-${i}`, s.text, 'found')}
                />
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
                  selected={selectedKey === `crit-${i}`}
                  onClick={() => openPanel(`crit-${i}`, c.label, 'found')}
                />
              ))
            )}
          </Section>
          {rfp_analysis.key_dates.length > 0 && (
            <Section title="Key dates">
              {rfp_analysis.key_dates.map((d, i) => (
                <InfoRow
                  key={i}
                  text={`${d.label}: ${d.value}`}
                  page={d.page}
                  selected={selectedKey === `date-${i}`}
                  onClick={() => openPanel(`date-${i}`, `${d.label}: ${d.value}`, 'found')}
                />
              ))}
            </Section>
          )}
          <Section title="Requirements">
            {requirements.length === 0 ? (
              <EmptyRow />
            ) : (
              requirements.map((r, i) => (
                <RequirementRow
                  key={i}
                  text={r.text}
                  page={r.page}
                  status={r.status}
                  selected={selectedKey === `req-${i}`}
                  onClick={() => openPanel(`req-${i}`, r.text, r.status === 'gap' ? 'readiness' : 'found')}
                />
              ))
            )}
          </Section>
        </div>

        <AnalysisDetailsPanel pack={pack.pack} tab={panelTab} onTabChange={setPanelTab} selectedLabel={selectedLabel} />
      </div>

      <WizardActionBar>
        <Button onClick={() => navigate(`/packs/${packId}/upload`)}>Back</Button>
        <Button variant="primary" onClick={() => navigate(`/packs/${packId}/past-work`)}>
          Find past work
        </Button>
      </WizardActionBar>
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
  selected,
  onClick,
}: {
  text: string
  page: number | null
  suffix?: string
  done?: boolean
  selected?: boolean
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className={`flex w-full items-start justify-between gap-3 border-b border-l-4 border-gray-50 py-2 pl-2 text-left text-sm last:border-b-0 hover:bg-gray-50 ${
        selected ? 'border-l-brand-600 bg-brand-50/40' : 'border-l-transparent'
      }`}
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

function RequirementRow({
  text,
  page,
  status,
  selected,
  onClick,
}: {
  text: string
  page: number | null
  status: RequirementStatus
  selected?: boolean
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className={`flex w-full items-start justify-between gap-3 border-b border-l-4 border-gray-50 py-2 pl-2 text-left text-sm last:border-b-0 hover:bg-gray-50 ${
        selected ? 'border-l-brand-600 bg-brand-50/40' : 'border-l-transparent'
      }`}
    >
      <span className="flex items-start gap-2 text-gray-700">{text}</span>
      <span className="flex shrink-0 items-center gap-2">
        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${REQUIREMENT_STATUS_STYLE[status]}`}>
          {REQUIREMENT_STATUS_LABEL[status]}
        </span>
        {page != null && (
          <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">Para {page}</span>
        )}
      </span>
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
      <p className="flex items-center gap-1.5 text-sm font-medium text-gray-500">
        {label} <InfoIcon width={14} height={14} className="text-gray-300" />
      </p>
      <p className="mt-1 text-3xl font-semibold text-gray-900">{value}</p>
      <p className="mt-1 text-xs text-gray-400">{hint}</p>
    </button>
  )
}
