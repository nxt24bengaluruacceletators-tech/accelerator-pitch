import { CheckIcon, EyeIcon, LinkIcon, WarnIcon } from './Icons'
import type { StatementStatus } from '../types'

export function StatusBadge({ status }: { status: StatementStatus | 'draft' }) {
  const map: Record<string, { label: string; fg: string; bg: string; icon?: React.ReactNode }> = {
    verified: { label: 'Verified', fg: 'text-status-verified-fg', bg: 'bg-status-verified-bg', icon: <CheckIcon /> },
    gap: { label: 'Gap', fg: 'text-status-gap-fg', bg: 'bg-status-gap-bg', icon: <WarnIcon /> },
    needs_review: { label: 'Needs review', fg: 'text-brand-accent', bg: 'bg-brand-accent-subtle', icon: <EyeIcon /> },
    draft: { label: 'Draft', fg: 'text-text-secondary', bg: 'bg-bg-muted' },
  }
  const s = map[status] ?? map.draft
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-chip px-2 py-0.5 text-small-medium ${s.fg} ${s.bg}`}
    >
      {s.icon}
      {s.label}
    </span>
  )
}

export function PackStatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; fg: string; bg: string }> = {
    draft: { label: 'Draft', fg: 'text-text-secondary', bg: 'bg-bg-muted' },
    needs_review: { label: 'Needs review', fg: 'text-brand-accent', bg: 'bg-brand-accent-subtle' },
    ready_to_export: { label: 'Ready to export', fg: 'text-status-verified-fg', bg: 'bg-status-verified-bg' },
    exported: { label: 'Exported', fg: 'text-status-verified-fg', bg: 'bg-status-verified-bg' },
  }
  const s = map[status] ?? map.draft
  const icon = status === 'draft' ? null : status === 'needs_review' ? <EyeIcon /> : <CheckIcon />
  return (
    <span className={`inline-flex items-center gap-1 rounded-chip px-2 py-0.5 text-small-medium ${s.fg} ${s.bg}`}>
      {icon}
      {s.label}
    </span>
  )
}

export function SourceChip({ id }: { id: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-chip bg-brand-accent-subtle px-2 py-0.5 text-small-medium text-brand-accent-strong">
      <LinkIcon />
      {id}
    </span>
  )
}

export function GapBadge({ label = 'Gap · no evidence in library' }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-chip bg-status-gap-bg px-2 py-0.5 text-small-medium text-status-gap-fg">
      <WarnIcon />
      {label}
    </span>
  )
}
