import { useEffect, useMemo, useState, type ReactElement } from 'react'
import { useNavigate } from 'react-router-dom'
import { AppLayout } from '../components/AppLayout'
import { Button } from '../components/Button'
import { useAuth } from '../state/AuthContext'
import { listPacks } from '../lib/store'
import { EyeIcon, DownloadIcon, AlertTriangle, SearchIcon } from '../components/Icons'
import { SkeletonTableRows, SkeletonBlock } from '../components/Skeleton'
import type { PackRecord } from '../types'

const STATUS_LABEL: Record<PackRecord['status'], string> = {
  processing: 'Processing',
  draft: 'Draft',
  needs_review: 'Needs review',
  ready_to_export: 'Ready to export',
  exported: 'Exported',
}

const STATUS_STYLE: Record<PackRecord['status'], string> = {
  processing: 'bg-brand-50 text-brand-700',
  draft: 'bg-status-draft-bg text-status-draft-fg',
  needs_review: 'bg-status-needsreview-bg text-status-needsreview-fg',
  ready_to_export: 'bg-status-verified-bg text-status-verified-fg',
  exported: 'bg-brand-50 text-brand-700',
}

const PAGE_SIZE = 10
// Poll while any pack is still processing so the table reflects background
// analysis progress that's being written to DynamoDB from AnalysisContext,
// even though that run isn't tied to this page being mounted.
const POLL_MS = 5000

function countClaims(pack: PackRecord) {
  const statements = pack.pack?.story_outline.flatMap((s) => s.statements) ?? []
  const withSource = statements.filter((s) => s.status !== 'gap').length
  const gaps = statements.filter((s) => s.status === 'gap').length
  return { total: statements.length, withSource, gaps }
}

function wizardStepFor(pack: PackRecord) {
  if (pack.status === 'processing') return 'analysing'
  if (pack.status === 'exported') return 'done'
  if (!pack.pack) return 'upload'
  return 'review'
}

export default function Dashboard() {
  const { ddb, identityId } = useAuth()
  const navigate = useNavigate()
  const [packs, setPacks] = useState<PackRecord[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)

  useEffect(() => {
    if (!ddb || !identityId) return
    let active = true
    async function load() {
      try {
        const items = await listPacks(ddb!, identityId!)
        if (active) setPacks(items)
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : 'Failed to load packs')
      }
    }
    void load()
    const interval = setInterval(() => void load(), POLL_MS)
    return () => {
      active = false
      clearInterval(interval)
    }
  }, [ddb, identityId])

  const inProgress = packs?.filter((p) => p.status === 'draft' || p.status === 'needs_review' || p.status === 'processing').length ?? 0
  const readyToExport = packs?.filter((p) => p.status === 'ready_to_export').length ?? 0
  const openGaps = packs?.reduce((sum, p) => sum + countClaims(p).gaps, 0) ?? 0

  const filtered = useMemo(() => {
    if (!packs) return []
    const q = query.trim().toLowerCase()
    if (!q) return packs
    return packs.filter(
      (p) => p.title.toLowerCase().includes(q) || p.rfpFilename.toLowerCase().includes(q) || p.subtitle.toLowerCase().includes(q),
    )
  }, [packs, query])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  function startNewPack() {
    const packId = crypto.randomUUID()
    navigate(`/packs/${packId}/upload`)
  }

  const header = (
    <>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs text-gray-400">Workspace</p>
          <h1 className="text-2xl font-semibold text-gray-900">Dashboard</h1>
          <p className="mt-1 text-sm text-gray-500">Sourced first drafts for your RFP responses. Sample data.</p>
        </div>
        <Button variant="primary" onClick={startNewPack} className="shrink-0">
          + New pitch pack
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="In progress" value={inProgress} hint="Packs being reviewed" tone="brand" icon={EyeIcon} />
        <StatCard
          label="Ready to export"
          value={readyToExport}
          hint="All sections approved"
          tone="emerald"
          icon={DownloadIcon}
        />
        <StatCard
          label="Open gaps"
          value={openGaps}
          hint="Where the library has no evidence"
          tone="orange"
          icon={AlertTriangle}
        />
      </div>
    </>
  )

  return (
    <AppLayout header={header}>
      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-sm font-semibold text-gray-900">
          Pitch packs
          {packs && (
            <span className="ml-2 font-normal text-gray-400">
              {filtered.length} pack{filtered.length === 1 ? '' : 's'}
            </span>
          )}
        </h2>
        <div className="relative w-full sm:w-80">
          <SearchIcon width={16} height={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setPage(1)
            }}
            placeholder="Search packs by title or filename…"
            className="min-h-[44px] w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
          />
        </div>
      </div>

      <div className="rounded-xl bg-white shadow-sm ring-1 ring-gray-100">
        {!packs ? (
          error ? (
            <p className="p-6 text-sm text-gray-400">Could not load pitch packs.</p>
          ) : (
            <>
              <table className="hidden w-full text-sm md:table" aria-hidden="true">
                <thead>
                  <tr className="border-b border-gray-100 text-left text-xs text-gray-400">
                    <th className="px-5 py-3 font-medium">Pack</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 font-medium">Claims sourced</th>
                    <th className="px-5 py-3 font-medium">Gaps</th>
                    <th className="px-5 py-3 font-medium">Updated</th>
                  </tr>
                </thead>
                <tbody>
                  <SkeletonTableRows />
                </tbody>
              </table>
              <div className="space-y-3 p-4 md:hidden">
                {Array.from({ length: 4 }).map((_, i) => (
                  <SkeletonBlock key={i} className="h-16 w-full rounded-lg" />
                ))}
              </div>
            </>
          )
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-400">
            {packs.length === 0
              ? 'No pitch packs yet. Start one from an RFP to see it here.'
              : 'No packs match your search.'}
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <table className="hidden w-full text-sm md:table">
              <thead>
                <tr className="border-b border-gray-100 text-left text-xs text-gray-400">
                  <th className="px-5 py-3 font-medium">Pack</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Claims sourced</th>
                  <th className="px-5 py-3 font-medium">Gaps</th>
                  <th className="px-5 py-3 font-medium">Updated</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map((pack) => {
                  const { total, withSource, gaps } = countClaims(pack)
                  return (
                    <tr
                      key={pack.packId}
                      className="cursor-pointer border-b border-gray-50 last:border-0 hover:bg-gray-50"
                      onClick={() => navigate(`/packs/${pack.packId}/${wizardStepFor(pack)}`)}
                    >
                      <td className="px-5 py-4">
                        <p className="font-medium text-gray-900">{pack.title}</p>
                        <p className="text-xs text-gray-400">{pack.subtitle}</p>
                      </td>
                      <td className="px-5 py-4">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLE[pack.status]}`}>
                          {STATUS_LABEL[pack.status]}
                        </span>
                        {pack.status === 'processing' && pack.stepLabel && (
                          <p className="mt-1 text-xs text-gray-400">{pack.stepLabel}…</p>
                        )}
                      </td>
                      <td className="px-5 py-4 text-gray-600">{total ? `${withSource} of ${total} claims` : '—'}</td>
                      <td className={`px-5 py-4 ${gaps > 0 ? 'font-medium text-orange-600' : 'text-gray-400'}`}>
                        {gaps} gap{gaps === 1 ? '' : 's'}
                      </td>
                      <td className="px-5 py-4 text-gray-500">{new Date(pack.updatedAt).toLocaleString()}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>

            {/* Mobile stacked cards */}
            <div className="divide-y divide-gray-50 md:hidden">
              {pageItems.map((pack) => {
                const { total, withSource, gaps } = countClaims(pack)
                return (
                  <button
                    key={pack.packId}
                    onClick={() => navigate(`/packs/${pack.packId}/${wizardStepFor(pack)}`)}
                    className="flex w-full flex-col gap-2 p-4 text-left"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-medium text-gray-900">{pack.title}</p>
                        <p className="text-xs text-gray-400">{pack.subtitle}</p>
                      </div>
                      <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLE[pack.status]}`}>
                        {STATUS_LABEL[pack.status]}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-gray-500">
                      <span>{total ? `${withSource} of ${total} claims sourced` : 'Not analysed yet'}</span>
                      <span className={gaps > 0 ? 'font-medium text-orange-600' : ''}>
                        {gaps} gap{gaps === 1 ? '' : 's'}
                      </span>
                    </div>
                    <p className="text-xs text-gray-400">Updated {new Date(pack.updatedAt).toLocaleString()}</p>
                  </button>
                )
              })}
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-gray-100 px-5 py-3 text-sm text-gray-500">
                <span>
                  Page {safePage} of {totalPages}
                </span>
                <div className="flex gap-2">
                  <Button disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                    Prev
                  </Button>
                  <Button disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
                    Next
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </AppLayout>
  )
}

function StatCard({
  label,
  value,
  hint,
  tone,
  icon: Icon,
}: {
  label: string
  value: number
  hint: string
  tone: 'brand' | 'emerald' | 'orange'
  icon: (props: { width?: number; height?: number }) => ReactElement
}) {
  const toneStyle = {
    brand: 'text-brand-700',
    emerald: 'text-status-verified-fg',
    orange: 'text-status-gap-fg',
  }[tone]
  const chipStyle = {
    brand: 'bg-brand-50 text-brand-600',
    emerald: 'bg-status-verified-bg text-status-verified-fg',
    orange: 'bg-status-gap-bg text-status-gap-fg',
  }[tone]
  return (
    <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-gray-100">
      <div className="flex items-start justify-between">
        <p className={`text-sm font-medium ${toneStyle}`}>{label}</p>
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${chipStyle}`}>
          <Icon width={16} height={16} />
        </span>
      </div>
      <p className="mt-1 text-3xl font-semibold text-gray-900">{value}</p>
      <p className="mt-1 text-xs text-gray-400">{hint}</p>
    </div>
  )
}
