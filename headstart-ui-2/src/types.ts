export interface PageRef {
  text: string
  page: number | null
}

export interface EvaluationCriterion {
  label: string
  weight_percent: number | null
  page: number | null
}

export interface KeyDate {
  label: string
  value: string
  page: number | null
}

export interface RfpAnalysis {
  client_goals: PageRef[]
  scope_of_work: PageRef[]
  evaluation_criteria: EvaluationCriterion[]
  key_dates: KeyDate[]
}

export interface PastWorkItem {
  id: string
  type: 'case_study' | 'proposal'
  title: string
  note: string
  matched_to: string[]
}

export interface PastWorkGap {
  title: string
  matched_to: string[]
  reason: string
}

export interface Expert {
  id: string
  role_title: string
  documented_skills: string[]
  matched_to: string[]
  evidence: string[]
}

export interface ExpertGap {
  skill: string
  reason: string
}

export type StatementStatus = 'verified' | 'needs_review' | 'gap'

export interface OutlineStatement {
  text: string
  sources: string[]
  status: StatementStatus
}

export interface OutlineSection {
  title: string
  criterion_label: string | null
  statements: OutlineStatement[]
}

export interface PitchPack {
  rfp_analysis: RfpAnalysis
  past_work: PastWorkItem[]
  past_work_gaps: PastWorkGap[]
  experts: Expert[]
  expert_gaps: ExpertGap[]
  story_outline: OutlineSection[]
}

export type ReviewDecision = 'pending' | 'approved' | 'gap'
export type PackStatus = 'processing' | 'draft' | 'needs_review' | 'ready_to_export' | 'exported'

export interface PackRecord {
  packId: string
  title: string
  subtitle: string
  rfpFilename: string
  status: PackStatus
  pack: PitchPack | null
  pastWorkIncluded: Record<string, boolean>
  expertsIncluded: Record<string, boolean>
  reviewDecisions: Record<string, ReviewDecision>
  analysisMs: number | null
  createdAt: string
  updatedAt: string
  exportedAt: string | null
  // Incremental progress for an in-flight analysis run, written by
  // AnalysisContext as SSE tool-call events arrive, so the Dashboard can
  // reflect live-ish progress for packs with status "processing" even if
  // the user has navigated away from the Analysing page.
  currentStep?: number
  stepLabel?: string
  analysisError?: string | null
}

export interface ActivityEntry {
  sk: string
  action: string
  packId: string | null
  detail: string
  at: string
}

export interface ApprovalEntry {
  sk: string
  itemId: string
  packId: string | null
  approvedAt: string
}
