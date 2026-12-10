import { useEffect, useState } from 'react'
import { AppLayout } from '../components/AppLayout'
import { useAuth } from '../state/AuthContext'
import { listPacks } from '../lib/dynamo'
import { SourceChip } from '../components/Badges'
import type { PackRecord } from '../types'

export function ApprovedLibrary() {
  const { ddb, identityId } = useAuth()
  const [packs, setPacks] = useState<PackRecord[]>([])

  useEffect(() => {
    if (!ddb || !identityId) return
    listPacks(ddb, identityId).then(setPacks)
  }, [ddb, identityId])

  const docs = new Map<string, { id: string; title: string; type: string }>()
  const experts = new Map<string, { id: string; title: string }>()
  for (const p of packs) {
    for (const item of p.pack.past_work) {
      docs.set(item.id, { id: item.id, title: item.title, type: item.type })
    }
    for (const e of p.pack.experts) {
      experts.set(e.id, { id: e.id, title: e.role_title })
    }
  }

  return (
    <AppLayout>
      <div className="mb-1 text-small text-text-tertiary">Workspace</div>
      <h1 className="text-h1 mb-1">Approved library</h1>
      <p className="mb-6 text-body text-text-secondary">
        Evidence that has been retrieved into your pitch packs so far — case studies, proposals and experts, each
        with its stable source ID. Connected · sample data.
      </p>

      <div className="grid grid-cols-2 gap-5">
        <div className="rounded-card border border-border bg-bg-surface p-5">
          <h3 className="text-h3 mb-3">Case studies &amp; proposals ({docs.size})</h3>
          {docs.size === 0 && <p className="text-small text-text-tertiary">Nothing retrieved yet — run a pitch pack first.</p>}
          {[...docs.values()].map((d) => (
            <div key={d.id} className="mb-2 flex items-center justify-between border-b border-border pb-2 last:mb-0 last:border-0">
              <span className="text-small">{d.title}</span>
              <SourceChip id={d.id} />
            </div>
          ))}
        </div>

        <div className="rounded-card border border-border bg-bg-surface p-5">
          <h3 className="text-h3 mb-3">Experts ({experts.size})</h3>
          {experts.size === 0 && <p className="text-small text-text-tertiary">Nothing matched yet — run a pitch pack first.</p>}
          {[...experts.values()].map((e) => (
            <div key={e.id} className="mb-2 flex items-center justify-between border-b border-border pb-2 last:mb-0 last:border-0">
              <span className="text-small">{e.title}</span>
              <SourceChip id={e.id} />
            </div>
          ))}
        </div>
      </div>
    </AppLayout>
  )
}
