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

export type PackStatus = 'draft' | 'needs_review' | 'ready_to_export' | 'exported'

export interface IndustrySource {
  title: string | null
  url: string
  published_at: string | null
}

export interface IndustryTrend {
  name: string
  description: string
  why_it_matters: string
  source_url: string
}

export type RecommendationBasis = 'sourced' | 'ai_recommendation'

export interface IndustryRecommendation {
  text: string
  basis: RecommendationBasis
}

export interface IndustryInsights {
  industry_overview: string
  trends: IndustryTrend[]
  business_opportunities: string[]
  recommendations: IndustryRecommendation[]
  sources: IndustrySource[]
}

export interface PackRecord {
  packId: string
  title: string
  subtitle: string
  rfpFilename: string
  status: PackStatus
  pack: PitchPack
  pastWorkIncluded: Record<string, boolean>
  expertsIncluded: Record<string, boolean>
  reviewDecisions: Record<string, ReviewDecision> // key: `${sectionIdx}-${stmtIdx}`
  analysisMs: number | null
  createdAt: string
  updatedAt: string
  exportedAt: string | null
  industryInsights: IndustryInsights | null
}

export interface ActivityEntry {
  sk: string
  action: string
  packId: string | null
  detail: string
  at: string
}
