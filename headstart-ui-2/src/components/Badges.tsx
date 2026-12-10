import type { ReactNode } from 'react'
import { AlertTriangle, CheckCircle, LinkIcon } from './Icons'

export function SourceBadge({ id }: { id: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700">
      <LinkIcon width={13} height={13} />
      {id}
    </span>
  )
}

const STATUS_STYLES: Record<string, string> = {
  verified: 'bg-status-verified-bg text-status-verified-fg',
  needs_review: 'bg-status-needsreview-bg text-status-needsreview-fg',
  gap: 'bg-status-gap-bg text-status-gap-fg',
  unverified: 'bg-gray-100 text-gray-600',
}

const STATUS_LABELS: Record<string, string> = {
  verified: 'Verified',
  needs_review: 'Needs review',
  gap: 'Gap',
  unverified: 'Unverified',
}

export function StatusPill({ status }: { status: 'verified' | 'needs_review' | 'gap' | 'unverified' }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLES[status]}`}>
      {status === 'verified' && <CheckCircle width={13} height={13} />}
      {(status === 'gap' || status === 'needs_review') && <AlertTriangle width={13} height={13} />}
      {STATUS_LABELS[status]}
    </span>
  )
}

export function GapBanner({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-orange-300 bg-orange-50/70 p-4">
      <div className="flex items-start gap-2 text-orange-800">
        <AlertTriangle width={18} height={18} className="mt-0.5 shrink-0" />
        <div>
          <p className="font-medium">{title}</p>
          {children && <p className="mt-1 text-sm text-orange-700">{children}</p>}
        </div>
      </div>
    </div>
  )
}
