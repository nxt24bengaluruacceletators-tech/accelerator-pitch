import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { useAuth } from './AuthContext'
import { getPack, logActivity, savePack } from '../lib/store'
import type { PackRecord, PitchPack, ReviewDecision } from '../types'

interface WizardValue {
  pack: PackRecord | null
  loading: boolean
  error: string | null
  loadPack: (packId: string) => Promise<void>
  createDraft: (packId: string, rfpFilename: string) => PackRecord
  setAnalysisResult: (result: PitchPack, analysisMs: number) => Promise<void>
  toggleIncluded: (kind: 'pastWork' | 'experts', id: string, included: boolean) => void
  setReviewDecision: (key: string, decision: ReviewDecision) => void
  persist: (patch?: Partial<PackRecord>) => Promise<void>
  log: (action: string, detail: string) => Promise<void>
}

const WizardContext = createContext<WizardValue | null>(null)

function emptyPack(packId: string, rfpFilename: string): PackRecord {
  const now = new Date().toISOString()
  return {
    packId,
    title: rfpFilename.replace(/\.(pdf|docx?)$/i, ''),
    subtitle: rfpFilename,
    rfpFilename,
    status: 'draft',
    pack: null,
    pastWorkIncluded: {},
    expertsIncluded: {},
    reviewDecisions: {},
    analysisMs: null,
    createdAt: now,
    updatedAt: now,
    exportedAt: null,
  }
}

export function PackWizardProvider({ children }: { children: ReactNode }) {
  const { packId } = useParams()
  const { ddb, identityId } = useAuth()
  const [pack, setPack] = useState<PackRecord | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const packRef = useRef<PackRecord | null>(null)
  packRef.current = pack

  // The IAM row-isolation policy checks `cognito-identity.amazonaws.com:sub`,
  // which is the Cognito Identity Pool's `identityId` — not the User Pool
  // JWT's `sub` claim. Always partition DynamoDB rows on `identityId`.
  const withDdb = useCallback(async () => {
    if (!ddb || !identityId) throw new Error('Not signed in')
    return { ddb, sub: identityId }
  }, [ddb, identityId])

  const loadPack = useCallback(
    async (packId: string) => {
      setLoading(true)
      setError(null)
      try {
        const { ddb, sub } = await withDdb()
        const existing = await getPack(ddb, sub, packId)
        setPack(existing)
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load pack')
      } finally {
        setLoading(false)
      }
    },
    [withDdb],
  )

  // Every wizard page under /packs/:packId/* shares this provider instance
  // while navigating step-to-step (React Router keeps it mounted because
  // the surrounding WizardRoute/PackWizardProvider tree is structurally
  // identical across those routes). But a hard reload, or navigating
  // straight to a URL like /packs/<id>/done, mounts a *fresh* provider
  // with pack = null and nothing ever called loadPack — every wizard page
  // would render its "no data" / "not found" fallback. Auto-hydrate from
  // the persisted DynamoDB record whenever the packId changes, unless a
  // local, not-yet-persisted draft for that same packId already exists
  // (e.g. Upload just called createDraft a moment ago).
  useEffect(() => {
    if (!packId || !ddb || !identityId) return
    if (packRef.current?.packId === packId) return
    let active = true
    setLoading(true)
    setError(null)
    getPack(ddb, identityId, packId)
      .then((existing) => {
        if (!active || packRef.current?.packId === packId) return
        setPack(existing)
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : 'Failed to load pack')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [packId, ddb, identityId])

  const createDraft = useCallback((packId: string, rfpFilename: string) => {
    const draft = emptyPack(packId, rfpFilename)
    // Update the ref synchronously too — callers (e.g. Upload.tsx) often
    // need to persist() this draft immediately afterwards, before React
    // has re-rendered and refreshed packRef.current from state.
    packRef.current = draft
    setPack(draft)
    return draft
  }, [])

  const persist = useCallback(
    async (patch?: Partial<PackRecord>) => {
      const current = packRef.current
      if (!current) return
      const next: PackRecord = { ...current, ...patch, updatedAt: new Date().toISOString() }
      setPack(next)
      const { ddb, sub } = await withDdb()
      await savePack(ddb, sub, next)
    },
    [withDdb],
  )

  const log = useCallback(
    async (action: string, detail: string) => {
      try {
        const { ddb, sub } = await withDdb()
        await logActivity(ddb, sub, action, detail, packRef.current?.packId ?? null)
      } catch {
        // activity logging is best-effort; never block the wizard on it
      }
    },
    [withDdb],
  )

  const setAnalysisResult = useCallback(
    async (result: PitchPack, analysisMs: number) => {
      const included = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, true]))
      await persist({
        pack: result,
        status: 'needs_review',
        pastWorkIncluded: included(result.past_work.map((p) => p.id)),
        expertsIncluded: included(result.experts.map((e) => e.id)),
        analysisMs,
      })
      await log('pack_created', `Headstart drafted the pack from ${packRef.current?.rfpFilename ?? 'the RFP'}`)
    },
    [persist, log],
  )

  const toggleIncluded = useCallback(
    (kind: 'pastWork' | 'experts', id: string, included: boolean) => {
      const current = packRef.current
      if (!current) return
      const key = kind === 'pastWork' ? 'pastWorkIncluded' : 'expertsIncluded'
      void persist({ [key]: { ...current[key], [id]: included } } as Partial<PackRecord>)
    },
    [persist],
  )

  const setReviewDecision = useCallback(
    (key: string, decision: ReviewDecision) => {
      const current = packRef.current
      if (!current) return
      void persist({ reviewDecisions: { ...current.reviewDecisions, [key]: decision } })
    },
    [persist],
  )

  const value = useMemo<WizardValue>(
    () => ({
      pack,
      loading,
      error,
      loadPack,
      createDraft,
      setAnalysisResult,
      toggleIncluded,
      setReviewDecision,
      persist,
      log,
    }),
    [pack, loading, error, loadPack, createDraft, setAnalysisResult, toggleIncluded, setReviewDecision, persist, log],
  )

  return <WizardContext.Provider value={value}>{children}</WizardContext.Provider>
}

export function usePackWizard(): WizardValue {
  const ctx = useContext(WizardContext)
  if (!ctx) throw new Error('usePackWizard must be used within PackWizardProvider')
  return ctx
}
