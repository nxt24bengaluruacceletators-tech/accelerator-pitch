import { useEffect, useState, type ReactNode } from 'react'
import { Button } from './Button'
import { AlertTriangle, CloseIcon } from './Icons'
import { computeMetrics, computeScoreRows } from '../lib/metrics'
import { SkeletonBlock, SkeletonText } from './Skeleton'
import type { PitchPack } from '../types'

export type DetailsTab = 'found' | 'readiness' | 'confidence'

const TABS: { key: DetailsTab; label: string }[] = [
  { key: 'found', label: 'What we found' },
  { key: 'readiness', label: 'Readiness' },
  { key: 'confidence', label: 'Confidence' },
]

interface DetailsPanelProps {
  open: boolean
  onClose: () => void
  pack: PitchPack | null
  initialTab?: DetailsTab
  /** Show a skeleton instead of tab content while the pack is still hydrating. */
  loading?: boolean
}

function DetailsSkeleton() {
  return (
    <div className="space-y-4">
      {[1, 2, 3].map((i) => (
        <div key={i} className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
          <SkeletonText width="w-1/3" className="mb-3" />
          <SkeletonBlock className="h-16 w-full" />
        </div>
      ))}
    </div>
  )
}

/**
 * The "Details" slide-over — a right-docked drawer on desktop, full-screen
 * on mobile. Structure is deliberately header/tabs/footer `shrink-0` with
 * only the middle content area set to `overflow-y-auto` inside a height
 * that's bounded by the fixed-position outer wrapper (`h-full`) — that's
 * what makes long tab content scroll independently instead of clipping or
 * pushing the header/footer out of view.
 */
export function DetailsPanel({ open, onClose, pack, initialTab = 'found', loading = false }: DetailsPanelProps) {
  const [tab, setTab] = useState<DetailsTab>(initialTab)

  useEffect(() => {
    if (open) setTab(initialTab)
  }, [open, initialTab])

  if (!open) return null

  const showSkeleton = loading || !pack
  const metrics = pack ? computeMetrics(pack) : null

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
      <button aria-label="Close panel" onClick={onClose} className="absolute inset-0 bg-black/30" />
      <div className="relative flex h-full w-full flex-col bg-white shadow-xl md:w-[480px]">
        {/* Sticky header */}
        <div className="flex shrink-0 items-start justify-between border-b border-gray-100 px-5 py-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Details</h2>
            <p className="text-xs text-gray-400">Reasons, sources and context.</p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100"
          >
            <CloseIcon width={18} height={18} />
          </button>
        </div>

        {/* Sticky tab bar */}
        <div className="flex shrink-0 gap-1 border-b border-gray-100 px-3 pt-2">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`min-h-[44px] rounded-t-lg px-3 text-sm font-medium transition-colors ${
                tab === t.key
                  ? 'border-b-2 border-brand-600 text-brand-700'
                  : 'border-b-2 border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Independently scrolling content */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {showSkeleton || !pack || !metrics ? (
            <DetailsSkeleton />
          ) : (
            <>
              {tab === 'found' && <FoundTab pack={pack} />}
              {tab === 'readiness' && <ReadinessTab pack={pack} metrics={metrics} />}
              {tab === 'confidence' && <ConfidenceTab pack={pack} metrics={metrics} />}
            </>
          )}
        </div>

        {/* Sticky footer */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-gray-100 px-5 py-3">
          <p className="text-xs text-gray-400">Flagging stays in Headstart.</p>
          <Button>Flag an issue</Button>
        </div>
      </div>
    </div>
  )
}

// `FoundTab`/`ReadinessTab`/`ConfidenceTab` (and the small `Card`/`DashedBox`/
// `Pill` building blocks they use) are exported so the Brief page's
// persistent "Analysis details" column can reuse the exact same content —
// just renamed/retabbed — instead of this drawer. Every OTHER page keeps
// using this component as a drawer, unchanged.
export function Card({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
      <p className="text-sm font-semibold text-gray-900">{title}</p>
      {subtitle && <p className="text-xs text-gray-400">{subtitle}</p>}
      <div className="mt-3">{children}</div>
    </div>
  )
}

export function DashedBox({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-gray-300 bg-gray-50/70 p-3">
      {label && <p className="text-xs font-medium text-gray-400">{label}</p>}
      <p className="mt-1 text-sm text-gray-600">{children}</p>
    </div>
  )
}

export function Pill({ tone, children }: { tone: 'verified' | 'gap' | 'needsreview' | 'gray' | 'brand'; children: ReactNode }) {
  const style = {
    verified: 'bg-status-verified-bg text-status-verified-fg',
    gap: 'bg-status-gap-bg text-status-gap-fg',
    needsreview: 'bg-status-needsreview-bg text-status-needsreview-fg',
    gray: 'bg-gray-100 text-gray-600',
    brand: 'bg-brand-50 text-brand-700',
  }[tone]
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${style}`}>{children}</span>
}

export function FoundTab({ pack }: { pack: PitchPack }) {
  const matched = pack.past_work.length
  const missing = pack.past_work_gaps.length
  const partly = 0
  const total = matched + missing + partly
  const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0)

  return (
    <div className="space-y-4">
      <Card title="Communication" subtitle="Source: Outlook">
        <DashedBox label="Not connected">Connect Outlook or upload a sample export.</DashedBox>
      </Card>

      <Card title="Market" subtitle="Sources: GDELT, World Bank">
        <p className="text-sm text-gray-700">News about retail media in the last 30 days: 42 articles.</p>
        <p className="mt-1 text-sm text-gray-700">GDP growth of 2.3% in 2024.</p>
        <p className="mt-2 text-xs text-gray-400">Background only. Not a market size.</p>
      </Card>

      <Card title="Metrics" subtitle="Sources: Library records, status unknown">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm text-gray-700">+25% sales</p>
            <Pill tone="gray">Self-reported</Pill>
          </div>
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm text-gray-700">63% lower cost per acquisition</p>
            <Pill tone="gray">Self-reported</Pill>
          </div>
        </div>
        <p className="mt-2 text-xs text-gray-400">Shown one by one. Not averaged.</p>
      </Card>

      <Card title="Past work" subtitle="Source: Library matching">
        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-gray-100">
          {matched > 0 && <div className="h-full bg-status-verified-fg" style={{ width: `${pct(matched)}%` }} />}
          {partly > 0 && <div className="h-full bg-amber-400" style={{ width: `${pct(partly)}%` }} />}
          {missing > 0 && <div className="h-full bg-status-gap-fg" style={{ width: `${pct(missing)}%` }} />}
        </div>
        <p className="mt-2 text-xs text-gray-400">
          {total} requirement{total === 1 ? '' : 's'} checked against past work.
        </p>
        <div className="mt-2 flex flex-wrap gap-4 text-xs text-gray-600">
          <LegendDot colorClass="bg-status-verified-fg" label={`Matched ${matched}`} />
          <LegendDot colorClass="bg-amber-400" label={`Partly matched ${partly}`} />
          <LegendDot colorClass="bg-status-gap-fg" label={`Missing ${missing}`} />
        </div>
      </Card>
    </div>
  )
}

function LegendDot({ colorClass, label }: { colorClass: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`h-2 w-2 rounded-full ${colorClass}`} />
      {label}
    </span>
  )
}

export function ReadinessTab({ pack, metrics }: { pack: PitchPack; metrics: ReturnType<typeof computeMetrics> }) {
  const strengths = metrics.readiness.notes.filter((n) => n.startsWith('+'))
  const weaknesses = metrics.readiness.notes.filter((n) => n.startsWith('−') || n.startsWith('-'))
  const statusTone = metrics.readiness.score >= 3 ? 'verified' : metrics.readiness.score >= 0 ? 'needsreview' : 'gap'
  const statusLabel = metrics.readiness.score >= 3 ? 'Ready' : metrics.readiness.score >= 0 ? 'Partly ready' : 'Not ready'
  const { rows, total } = computeScoreRows(pack)

  return (
    <div className="space-y-4">
      <Card title="Readiness">
        <div className="flex items-center gap-2">
          <p className="text-sm font-medium text-gray-500">Status</p>
          <Pill tone={statusTone}>{statusLabel}</Pill>
        </div>
        <p className="mt-1 text-xs text-gray-400">A guide, not a forecast.</p>

        {strengths.length > 0 && (
          <div className="mt-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Strengths</p>
            <ul className="mt-2 space-y-1.5">
              {strengths.map((s, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                  <span className="mt-0.5 font-semibold text-status-verified-fg">+</span>
                  <span>{s.replace(/^\+1\s*/, '')}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {weaknesses.length > 0 && (
          <div className="mt-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Weaknesses</p>
            <ul className="mt-2 space-y-1.5">
              {weaknesses.map((w, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                  <span className="mt-0.5 font-semibold text-status-gap-fg">–</span>
                  <span>{w.replace(/^[−-]1\s*/, '')}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      <Card title="Score">
        <p className="text-3xl font-semibold text-gray-900">{total >= 0 ? `+${total}` : total}</p>
        <p className="text-xs text-gray-400">Calculated from fixed rules, not a probability. Range −2 to +6.</p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-xs text-gray-400">
                <th className="py-1.5 pr-2 font-medium">What is checked</th>
                <th className="py-1.5 pr-2 font-medium">Points</th>
                <th className="py-1.5 font-medium">Detail</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label} className="border-t border-gray-50">
                  <td className="py-2 pr-2 text-gray-700">
                    <span className="mr-1 text-gray-300" title={row.label}>
                      ⓘ
                    </span>
                    {row.label}
                  </td>
                  <td className={`py-2 pr-2 font-medium ${row.points > 0 ? 'text-status-verified-fg' : row.points < 0 ? 'text-status-gap-fg' : 'text-gray-400'}`}>
                    {row.points > 0 ? `+${row.points}` : row.points}
                  </td>
                  <td className="py-2 text-gray-500">{row.detail}</td>
                </tr>
              ))}
              <tr className="border-t border-gray-200 font-semibold text-gray-900">
                <td className="py-2 pr-2">Total</td>
                <td className="py-2 pr-2">{total >= 0 ? `+${total}` : total}</td>
                <td className="py-2" />
              </tr>
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}

export function ConfidenceTab({ pack, metrics }: { pack: PitchPack; metrics: ReturnType<typeof computeMetrics> }) {
  const { rfp_analysis } = pack
  const checklist = [
    { label: "Client's need stated", ok: rfp_analysis.client_goals.length > 0 },
    { label: 'Goals stated', ok: rfp_analysis.client_goals.length > 0 },
    { label: 'Scope stated', ok: rfp_analysis.scope_of_work.length > 0 },
    { label: 'Criteria stated', ok: rfp_analysis.evaluation_criteria.length > 0 },
  ]
  const allItems = [
    ...rfp_analysis.client_goals,
    ...rfp_analysis.scope_of_work,
    ...rfp_analysis.evaluation_criteria,
    ...rfp_analysis.key_dates,
  ]
  const withPage = allItems.filter((i) => i.page != null).length
  const confidenceLabel = metrics.coverage.pct >= 80 && metrics.clarity.pct >= 80 ? 'High' : metrics.coverage.pct >= 50 || metrics.clarity.pct >= 50 ? 'Medium' : 'Low'

  return (
    <div className="space-y-4">
      <Card title="Details stated">
        <p className="text-3xl font-semibold text-gray-900">{metrics.clarity.pct}%</p>
        <ul className="mt-3 space-y-1.5">
          {checklist.map((item) => (
            <li key={item.label} className="flex items-center gap-2 text-sm">
              {item.ok ? (
                <span className="text-status-verified-fg">✓</span>
              ) : (
                <span className="text-status-gap-fg">✗</span>
              )}
              <span className={item.ok ? 'text-gray-700' : 'text-gray-400'}>
                {item.ok ? item.label : `${item.label.replace(' stated', '')} not stated`}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-gray-400">
          {withPage} of {allItems.length} items ({allItems.length > 0 ? Math.round((withPage / allItems.length) * 100) : 0}%) point to a
          page in the RFP.
        </p>
      </Card>

      <Card title="Confidence">
        <Pill tone={confidenceLabel === 'High' ? 'verified' : confidenceLabel === 'Medium' ? 'needsreview' : 'gap'}>
          {confidenceLabel}
        </Pill>
        <p className="mt-2 text-xs text-gray-400">
          Based on fixed rules and the current library. This is not a statistical measure or a win forecast.
        </p>
      </Card>

      <Card title="Missing information">
        <div className="space-y-3">
          <DashedBox label="Data access needed">Pitch results: upload the win and loss log.</DashedBox>
          <DashedBox label="Data access needed">Pricing approach: add the rate card.</DashedBox>
        </div>
      </Card>

      <div className="rounded-xl border border-dashed border-status-gap-fg/30 bg-status-gap-bg p-4">
        <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-status-gap-fg">
          <AlertTriangle width={16} height={16} /> Data quality
        </p>
        <ul className="space-y-1.5 text-sm text-status-gap-fg">
          <li className="flex items-start gap-2">
            <AlertTriangle width={13} height={13} className="mt-0.5 shrink-0" />4 matched items have unknown status.
          </li>
          <li className="flex items-start gap-2">
            <AlertTriangle width={13} height={13} className="mt-0.5 shrink-0" />1 conflict between two matched credentials.
          </li>
          <li className="flex items-start gap-2">
            <AlertTriangle width={13} height={13} className="mt-0.5 shrink-0" />Data last updated 10 Dec.
          </li>
        </ul>
      </div>

      <Card title="Next steps">
        <div className="space-y-3">
          <NextStep text='Mark one credential as approved in the library.' cta="Go to library" />
          <NextStep text='Add approved evidence for "Complete the look."' cta="Add evidence" />
          <NextStep text="Confirm expert availability." cta="Check availability" />
        </div>
      </Card>
    </div>
  )
}

function NextStep({ text, cta }: { text: string; cta: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-gray-50 pb-3 text-sm last:border-0 last:pb-0">
      <p className="text-gray-700">{text}</p>
      <Button className="shrink-0">{cta}</Button>
    </div>
  )
}
