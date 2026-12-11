import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import { useAuth } from './AuthContext'
import { getPack, savePack } from '../lib/store'
import { runRfpAnalysis, TOOL_LABELS } from '../lib/agent'
import type { PackRecord, PitchPack } from '../types'

export const STEP_LABELS = [
  'Read the RFP',
  'Extracted the client’s ask',
  'Searching the approved library',
  'Matching experts to documented skills',
  'Checking every claim has a source',
]

export interface AnalysisProgress {
  stepIndex: number
  stepLabel: string
  done: boolean
  error?: string
}

interface AnalysisValue {
  progress: Record<string, AnalysisProgress>
  // Starts (or no-ops if already running) the background analysis for a
  // pack. This lives at app-lifetime scope (mounted once in App.tsx, not
  // inside a wizard route) specifically so the fetch/SSE stream keeps
  // running when the user navigates to another page — the per-route
  // Analysing component used to own this fetch, so leaving that route
  // aborted the request.
  startAnalysis: (packId: string, rfpFilename: string, rfpText: string) => void
}

const AnalysisContext = createContext<AnalysisValue | null>(null)

function blankPack(packId: string, rfpFilename: string): PackRecord {
  const now = new Date().toISOString()
  return {
    packId,
    title: rfpFilename.replace(/\.(pdf|docx?)$/i, ''),
    subtitle: rfpFilename,
    rfpFilename,
    status: 'processing',
    pack: null,
    pastWorkIncluded: {},
    expertsIncluded: {},
    reviewDecisions: {},
    analysisMs: null,
    createdAt: now,
    updatedAt: now,
    exportedAt: null,
    currentStep: 0,
    stepLabel: STEP_LABELS[0],
  }
}

export function AnalysisProvider({ children }: { children: ReactNode }) {
  const { ddb, identityId, session } = useAuth()
  const [progress, setProgress] = useState<Record<string, AnalysisProgress>>({})
  const running = useRef<Set<string>>(new Set())

  const startAnalysis = useCallback(
    (packId: string, rfpFilename: string, rfpText: string) => {
      if (running.current.has(packId)) return
      if (!ddb || !identityId || !session) return
      running.current.add(packId)

      const sessionId = crypto.randomUUID()
      const startedAt = Date.now()
      // stepIndex is the 0-based index into STEP_LABELS of the step that's
      // currently ACTIVE (in progress), not the count of completed steps —
      // every consumer (persistStep, the toolStart handler below, and the
      // Analysing page's `idx < stepIndex` / `idx === stepIndex` checks)
      // relies on that single consistent meaning. Mixing up "index of
      // current step" with "count of completed steps" (an off-by-one) is
      // what previously made the just-started step's checklist entry show
      // up as both the last *completed* item and the current one at once.
      // "Read the RFP" and "Extracted the client's ask" (indices 0 and 1)
      // happen before the first tool call we can observe, so step index 2
      // ("Searching the approved library") is active from the start.
      let stepIndex = 2

      setProgress((p) => ({ ...p, [packId]: { stepIndex, stepLabel: STEP_LABELS[stepIndex], done: false } }))

      async function persistStep(idx: number, label: string) {
        try {
          const existing = await getPack(ddb!, identityId!, packId)
          const base = existing ?? blankPack(packId, rfpFilename)
          await savePack(ddb!, identityId!, {
            ...base,
            status: 'processing',
            currentStep: idx,
            stepLabel: label,
            updatedAt: new Date().toISOString(),
          })
        } catch {
          // Progress persistence is best-effort — never block the run on it.
        }
      }

      async function finish(pack: PitchPack) {
        const analysisMs = Date.now() - startedAt
        const included = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, true]))
        try {
          const existing = await getPack(ddb!, identityId!, packId)
          const base = existing ?? blankPack(packId, rfpFilename)
          const next: PackRecord = {
            ...base,
            pack,
            status: 'needs_review',
            pastWorkIncluded: included(pack.past_work.map((p) => p.id)),
            expertsIncluded: included(pack.experts.map((e) => e.id)),
            analysisMs,
            currentStep: STEP_LABELS.length,
            stepLabel: 'Done',
            analysisError: null,
            updatedAt: new Date().toISOString(),
          }
          await savePack(ddb!, identityId!, next)
        } finally {
          setProgress((p) => ({ ...p, [packId]: { stepIndex: STEP_LABELS.length, stepLabel: 'Done', done: true } }))
        }
      }

      async function run() {
        await persistStep(stepIndex, STEP_LABELS[stepIndex])
        try {
          for await (const event of runRfpAnalysis(session!.idToken, sessionId, rfpText)) {
            if (event.kind === 'toolStart') {
              const label = TOOL_LABELS[event.name]
              if (label) {
                const idx = STEP_LABELS.indexOf(label)
                if (idx > stepIndex) {
                  stepIndex = idx
                  setProgress((p) => ({ ...p, [packId]: { stepIndex, stepLabel: label, done: false } }))
                  await persistStep(stepIndex, label)
                }
              }
            }
            if (event.kind === 'pitchPack') {
              await finish(event.pack)
            }
          }
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Analysis failed'
          setProgress((p) => ({ ...p, [packId]: { ...(p[packId] ?? { stepIndex, stepLabel: STEP_LABELS[stepIndex] }), done: false, error: message } }))
          try {
            const existing = await getPack(ddb!, identityId!, packId)
            if (existing) {
              await savePack(ddb!, identityId!, { ...existing, analysisError: message, updatedAt: new Date().toISOString() })
            }
          } catch {
            // best-effort
          }
        } finally {
          running.current.delete(packId)
        }
      }

      void run()
    },
    [ddb, identityId, session],
  )

  return <AnalysisContext.Provider value={{ progress, startAnalysis }}>{children}</AnalysisContext.Provider>
}

export function useAnalysis(): AnalysisValue {
  const ctx = useContext(AnalysisContext)
  if (!ctx) throw new Error('useAnalysis must be used within AnalysisProvider')
  return ctx
}
