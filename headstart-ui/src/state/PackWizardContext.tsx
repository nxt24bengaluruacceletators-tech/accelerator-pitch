import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { useAuth } from './AuthContext'
import { getPack, logActivity, savePack } from '../lib/dynamo'
import type { IndustryInsights, PackRecord, PitchPack, ReviewDecision } from '../types'

function freshRecord(packId: string): PackRecord {
  const now = new Date().toISOString()
  return {
    packId,
    title: 'Untitled pitch pack',
    subtitle: '',
    rfpFilename: '',
    status: 'draft',
    pack: {
      rfp_analysis: { client_goals: [], scope_of_work: [], evaluation_criteria: [], key_dates: [] },
      past_work: [],
      past_work_gaps: [],
      experts: [],
      expert_gaps: [],
      story_outline: [],
    },
    pastWorkIncluded: {},
    expertsIncluded: {},
    reviewDecisions: {},
    analysisMs: null,
    createdAt: now,
    updatedAt: now,
    exportedAt: null,
    industryInsights: null,
  }
}

function computeStatus(record: PackRecord): PackRecord['status'] {
  if (record.exportedAt) return 'exported'
  const total = record.pack.story_outline.reduce((n, s) => n + s.statements.length, 0)
  if (total === 0) return 'draft'
  const approved = Object.values(record.reviewDecisions).filter((d) => d === 'approved' || d === 'gap').length
  return approved >= total ? 'ready_to_export' : 'needs_review'
}

interface WizardContextValue {
  record: PackRecord | null
  loading: boolean
  setPitchPack: (pack: PitchPack, rfpFilename: string, analysisMs: number) => Promise<void>
  toggleIncluded: (kind: 'pastWork' | 'experts', id: string) => void
  setReviewDecision: (key: string, decision: ReviewDecision) => Promise<void>
  markExported: () => Promise<void>
  setIndustryInsights: (insights: IndustryInsights) => Promise<void>
  persist: () => Promise<void>
}

const WizardContext = createContext<WizardContextValue | null>(null)

export function PackWizardProvider({ children }: { children: ReactNode }) {
  const { packId } = useParams<{ packId: string }>()
  const { ddb, identityId, session } = useAuth()
  const [record, setRecord] = useState<PackRecord | null>(null)
  const [loading, setLoading] = useState(true)
  const loadedFor = useRef<string | null>(null)

  useEffect(() => {
    if (!packId || !ddb || !identityId) return
    if (loadedFor.current === packId) return
    loadedFor.current = packId
    setLoading(true)
    getPack(ddb, identityId, packId)
      .then((existing) => setRecord(existing ?? freshRecord(packId)))
      .catch(() => setRecord(freshRecord(packId)))
      .finally(() => setLoading(false))
  }, [packId, ddb, session])

  const persist = async (next?: PackRecord) => {
    const toSave = next ?? record
    if (!toSave || !ddb || !identityId) return
    const updated = { ...toSave, updatedAt: new Date().toISOString() }
    updated.status = computeStatus(updated)
    await savePack(ddb, identityId, updated)
    setRecord(updated)
  }

  const setPitchPack: WizardContextValue['setPitchPack'] = async (pack, rfpFilename, analysisMs) => {
    if (!record) return
    const title = pack.rfp_analysis.client_goals[0]?.text.slice(0, 40) || rfpFilename || 'Untitled pitch pack'
    const next: PackRecord = {
      ...record,
      pack,
      rfpFilename,
      analysisMs,
      title: record.title === 'Untitled pitch pack' ? title : record.title,
      subtitle: rfpFilename,
      pastWorkIncluded: Object.fromEntries(pack.past_work.map((i) => [i.id, true])),
      expertsIncluded: Object.fromEntries(pack.experts.map((e) => [e.id, true])),
    }
    await persist(next)
    if (ddb && identityId) {
      await logActivity(ddb, identityId, 'pack_created', `Headstart drafted the pack from ${rfpFilename}`, record.packId)
    }
  }

  const toggleIncluded: WizardContextValue['toggleIncluded'] = (kind, id) => {
    if (!record) return
    const field = kind === 'pastWork' ? 'pastWorkIncluded' : 'expertsIncluded'
    const next = { ...record, [field]: { ...record[field], [id]: !(record[field][id] ?? true) } }
    setRecord(next)
    void persist(next)
  }

  const setReviewDecision: WizardContextValue['setReviewDecision'] = async (key, decision) => {
    if (!record) return
    const next = { ...record, reviewDecisions: { ...record.reviewDecisions, [key]: decision } }
    await persist(next)
    if (ddb && identityId && decision === 'approved') {
      await logActivity(ddb, identityId, 'statement_approved', `Approved statement ${key}`, record.packId)
    }
  }

  const markExported: WizardContextValue['markExported'] = async () => {
    if (!record) return
    const next = { ...record, exportedAt: new Date().toISOString() }
    await persist(next)
    if (ddb && identityId) {
      await logActivity(ddb, identityId, 'pack_exported', `${session?.email ?? 'Someone'} exported the pack`, record.packId)
    }
  }

  const setIndustryInsights: WizardContextValue['setIndustryInsights'] = async (insights) => {
    if (!record) return
    await persist({ ...record, industryInsights: insights })
    if (ddb && identityId) {
      await logActivity(ddb, identityId, 'industry_insights_generated', 'Generated industry insights', record.packId)
    }
  }

  return (
    <WizardContext.Provider
      value={{
        record,
        loading,
        setPitchPack,
        toggleIncluded,
        setReviewDecision,
        markExported,
        setIndustryInsights,
        persist: () => persist(),
      }}
    >
      {children}
    </WizardContext.Provider>
  )
}

export function usePackWizard(): WizardContextValue {
  const ctx = useContext(WizardContext)
  if (!ctx) throw new Error('usePackWizard must be used within PackWizardProvider')
  return ctx
}
