import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AppLayout } from '../../components/AppLayout'
import { WizardStepper } from '../../components/WizardStepper'
import { Button } from '../../components/Button'
import { WizardActionBar } from '../../components/WizardActionBar'
import { Sheet } from '../../components/Sheet'
import { usePackWizard } from '../../state/PackWizardContext'
import type { PitchPack } from '../../types'

type MetricKey = 'coverage' | 'clarity' | 'readiness'

export default function Brief() {
  const { packId = '' } = useParams()
  const navigate = useNavigate()
  const { pack } = usePackWizard()
  const [openMetric, setOpenMetric] = useState<MetricKey | null>(null)

  const metrics = useMemo(() => computeMetrics(pack?.pack ?? null), [pack])

  if (!pack?.pack) {
    return (
      <AppLayout>
        <p className="text-sm text-gray-400">No analysis yet for this pack.</p>
      </AppLayout>
    )
  }
  const { rfp_analysis } = pack.pack

  return (
    <AppLayout>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs text-gray-400">Analyses / {pack.title}</p>
          <h1 className="text-2xl font-semibold text-gray-900">What the client is asking</h1>
          <p className="mt-1 text-sm text-gray-500">Extracted from the RFP. Check each item against its source.</p>
        </div>
      </div>

      <div className="mt-6">
        <WizardStepper packId={packId} current="brief" />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard label="Coverage" value={`${metrics.coverage.pct}%`} hint={metrics.coverage.hint} onInfo={() => setOpenMetric('coverage')} />
        <MetricCard label="Clarity" value={`${metrics.clarity.pct}%`} hint={metrics.clarity.hint} onInfo={() => setOpenMetric('clarity')} />
        <MetricCard label="Readiness score" value={metrics.readiness.scoreLabel} hint="Range −2 to +6" onInfo={() => setOpenMetric('readiness')} />
      </div>

      <div className="mt-6 space-y-6">
        <Section title="Client goals">
          {rfp_analysis.client_goals.length === 0 ? (
            <EmptyRow />
          ) : (
            rfp_analysis.client_goals.map((g, i) => <InfoRow key={i} text={g.text} page={g.page} />)
          )}
        </Section>
        <Section title="Scope of work">
          {rfp_analysis.scope_of_work.length === 0 ? (
            <EmptyRow />
          ) : (
            rfp_analysis.scope_of_work.map((s, i) => <InfoRow key={i} text={s.text} page={s.page} done />)
          )}
        </Section>
        <Section title="Evaluation criteria">
          {rfp_analysis.evaluation_criteria.length === 0 ? (
            <p className="text-sm text-amber-700">None stated in this RFP. The outline uses the client's ask.</p>
          ) : (
            rfp_analysis.evaluation_criteria.map((c, i) => (
              <InfoRow key={i} text={c.label} page={c.page} suffix={c.weight_percent != null ? `${c.weight_percent}%` : undefined} />
            ))
          )}
        </Section>
        {rfp_analysis.key_dates.length > 0 && (
          <Section title="Key dates">
            {rfp_analysis.key_dates.map((d, i) => (
              <InfoRow key={i} text={`${d.label}: ${d.value}`} page={d.page} />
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

      <Sheet open={openMetric === 'coverage'} onClose={() => setOpenMetric(null)} eyebrow="How we calculated this" title="Coverage">
        <MetricDetail
          formula="Matched evidence groups (past work + experts), divided by total evidence groups found or searched for."
          inputs={`${metrics.coverage.matched} of ${metrics.coverage.total} = ${metrics.coverage.pct}%`}
          note={metrics.coverage.gapsNote}
        />
      </Sheet>
      <Sheet open={openMetric === 'clarity'} onClose={() => setOpenMetric(null)} eyebrow="How we calculated this" title="Clarity">
        <MetricDetail
          formula="Core fields stated in the RFP, divided by core fields checked. The four core fields are goals, scope, evaluation criteria and key dates."
          inputs={`${metrics.clarity.matched} of 4 = ${metrics.clarity.pct}%`}
          note={metrics.clarity.missing.length ? `Not stated in this RFP: ${metrics.clarity.missing.join(', ')}.` : 'All four core fields were stated.'}
        />
      </Sheet>
      <Sheet open={openMetric === 'readiness'} onClose={() => setOpenMetric(null)} eyebrow="How we calculated this" title="Readiness score">
        <MetricDetail
          formula="Sum of points from fixed rules. Each rule scores +1, 0 or −1. Range −2 to +6."
          inputs={metrics.readiness.scoreLabel}
          note={metrics.readiness.notes.join(' ')}
        />
      </Sheet>
    </AppLayout>
  )
}

function computeMetrics(pack: PitchPack | null) {
  if (!pack) {
    return {
      coverage: { pct: 0, matched: 0, total: 0, hint: '', gapsNote: '' },
      clarity: { pct: 0, matched: 0, missing: [] as string[], hint: '' },
      readiness: { scoreLabel: '0', notes: [] as string[] },
    }
  }
  const matched = pack.past_work.length + pack.experts.length
  const total = matched + pack.past_work_gaps.length + pack.expert_gaps.length
  const coveragePct = total > 0 ? Math.round((matched / total) * 100) : 0

  const { rfp_analysis } = pack
  const coreFields: [string, boolean][] = [
    ['Client goals', rfp_analysis.client_goals.length > 0],
    ['Scope of work', rfp_analysis.scope_of_work.length > 0],
    ['Evaluation criteria', rfp_analysis.evaluation_criteria.length > 0],
    ['Key dates', rfp_analysis.key_dates.length > 0],
  ]
  const clarityMatched = coreFields.filter(([, present]) => present).length
  const clarityPct = Math.round((clarityMatched / 4) * 100)
  const missing = coreFields.filter(([, present]) => !present).map(([label]) => label)

  const statements = pack.story_outline.flatMap((s) => s.statements)
  const gapStatements = statements.filter((s) => s.status === 'gap').length
  const verified = statements.filter((s) => s.status === 'verified').length

  let score = 0
  const notes: string[] = []
  if (coveragePct >= 80) {
    score += 1
    notes.push('+1 Coverage at or above 80%.')
  }
  if (rfp_analysis.client_goals.length > 0) {
    score += 1
    notes.push('+1 Client goals stated.')
  }
  if (pack.experts.some((e) => e.documented_skills.length >= 2)) {
    score += 1
    notes.push('+1 Expert with 2 or more documented skills.')
  }
  if (gapStatements > 0) {
    score -= 1
    notes.push(`−1 ${gapStatements} statement${gapStatements === 1 ? '' : 's'} with no evidence.`)
  }
  if (verified === statements.length && statements.length > 0) {
    score += 1
    notes.push('+1 Every statement is verified.')
  }

  return {
    coverage: {
      pct: coveragePct,
      matched,
      total,
      hint: `${matched} of ${total || matched} evidence groups matched`,
      gapsNote:
        pack.past_work_gaps.length || pack.expert_gaps.length
          ? `${pack.past_work_gaps.length + pack.expert_gaps.length} requirement(s) have no match above the threshold.`
          : 'All requirements matched.',
    },
    clarity: { pct: clarityPct, matched: clarityMatched, missing, hint: `${clarityMatched} of 4 core fields stated` },
    readiness: { scoreLabel: score >= 0 ? `+${score}` : `${score}`, notes },
  }
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-gray-100 sm:p-5">
      <h2 className="mb-3 text-sm font-semibold text-gray-900">{title}</h2>
      <div className="space-y-2">{children}</div>
    </div>
  )
}

function InfoRow({ text, page, suffix, done }: { text: string; page: number | null; suffix?: string; done?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-gray-50 py-2 text-sm last:border-0">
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
    </div>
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

function MetricDetail({ formula, inputs, note }: { formula: string; inputs: string; note: string }) {
  return (
    <div className="space-y-5 text-sm">
      <div>
        <p className="font-medium text-gray-900">Formula</p>
        <p className="mt-1 text-gray-500">{formula}</p>
      </div>
      <div>
        <p className="font-medium text-gray-900">Inputs</p>
        <p className="mt-1 text-gray-500">{inputs}</p>
      </div>
      <div>
        <p className="font-medium text-gray-900">What affected this result</p>
        <p className="mt-1 text-gray-500">{note}</p>
      </div>
    </div>
  )
}
