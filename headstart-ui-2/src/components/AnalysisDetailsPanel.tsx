import { Button } from './Button'
import { computeMetrics } from '../lib/metrics'
import { FoundTab, ReadinessTab, ConfidenceTab } from './DetailsPanel'
import type { PitchPack } from '../types'

export type AnalysisTab = 'found' | 'readiness' | 'confidence'

const TABS: { key: AnalysisTab; label: string }[] = [
  { key: 'found', label: 'What we found' },
  { key: 'readiness', label: 'Why it matters' },
  { key: 'confidence', label: 'Confidence and considerations' },
]

/**
 * The Brief page's persistent "Analysis details" column — same tab content
 * as the `DetailsPanel` drawer used elsewhere (`FoundTab`/`ReadinessTab`/
 * `ConfidenceTab`, reused as-is), just presented as an always-visible
 * sticky card next to the requirements list instead of a slide-over, and
 * with tab labels renamed to match the Figma reference for this page
 * ("Why it matters" / "Confidence and considerations" instead of
 * "Readiness" / "Confidence").
 */
export function AnalysisDetailsPanel({
  pack,
  tab,
  onTabChange,
  selectedLabel,
}: {
  pack: PitchPack
  tab: AnalysisTab
  onTabChange: (tab: AnalysisTab) => void
  /** Short label of the currently-selected requirement row, shown in the
   * panel subtitle so the column visibly reflects which row is selected. */
  selectedLabel?: string | null
}) {
  const metrics = computeMetrics(pack)

  return (
    <div className="flex flex-col rounded-xl bg-white shadow-sm ring-1 ring-gray-100 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)]">
      {/* Title matches the left column's card-title treatment (`text-sm
          font-semibold text-gray-900`, same as `Section`'s `h2` in
          Brief.tsx) instead of a larger page-level heading size, so the two
          columns' cards read as the same visual family. */}
      <div className="shrink-0 border-b border-gray-100 px-4 py-4 sm:px-5">
        <h2 className="text-sm font-semibold text-gray-900">Analysis details</h2>
        <p className="mt-0.5 text-xs text-gray-400">View reasons, sources and context.</p>
        {selectedLabel && (
          <p className="mt-2 truncate rounded-lg bg-gray-50 px-2.5 py-1.5 text-xs text-gray-500" title={selectedLabel}>
            Selected: <span className="font-medium text-gray-700">{selectedLabel}</span>
          </p>
        )}
      </div>

      {/* The third tab's label is long enough that it reliably wraps to its
          own line at this column's width — that's expected (matches the
          Figma reference), not an accident, so `gap-y-1.5` and `pb-1` give
          the wrapped row deliberate breathing room instead of looking like
          leftover space. */}
      <div className="flex shrink-0 flex-wrap gap-x-1 gap-y-1.5 border-b border-gray-100 px-3 pb-1 pt-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => onTabChange(t.key)}
            className={`min-h-[40px] rounded-t-lg px-2.5 text-sm font-medium transition-colors ${
              tab === t.key
                ? 'border-b-2 border-brand-600 text-brand-700'
                : 'border-b-2 border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5 lg:max-h-[calc(100vh-14rem)]">
        {tab === 'found' && <FoundTab pack={pack} />}
        {tab === 'readiness' && <ReadinessTab pack={pack} metrics={metrics} />}
        {tab === 'confidence' && <ConfidenceTab pack={pack} metrics={metrics} />}
      </div>

      <div className="flex shrink-0 items-center justify-between gap-3 border-t border-gray-100 px-4 py-3 sm:px-5">
        <p className="text-xs text-gray-400">Flagging stays in Headstart.</p>
        <Button>Flag an issue</Button>
      </div>
    </div>
  )
}
