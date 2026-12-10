import type { PitchPack } from '../types'

export interface Metrics {
  coverage: { pct: number; matched: number; total: number; hint: string; gapsNote: string }
  clarity: { pct: number; matched: number; missing: string[]; hint: string }
  readiness: { score: number; scoreLabel: string; notes: string[] }
}

export function computeMetrics(pack: PitchPack | null): Metrics {
  if (!pack) {
    return {
      coverage: { pct: 0, matched: 0, total: 0, hint: '', gapsNote: '' },
      clarity: { pct: 0, matched: 0, missing: [], hint: '' },
      readiness: { score: 0, scoreLabel: '0', notes: [] },
    }
  }
  const matched = pack.past_work.length + pack.experts.length
  const total = matched + pack.past_work_gaps.length + pack.expert_gaps.length
  const coveragePct = total > 0 ? Math.round((matched / total) * 100) : 0

  const { rfp_analysis } = pack
  const coreFields: [string, boolean][] = [
    ['Client goals', rfp_analysis.client_goals.length > 0],
    ['Scope of work', rfp_analysis.scope_of_work.length > 0],
    ['Evaluation criteria', rfp_analysis.evaluation_criteria.length > 0],
    ['Key dates', rfp_analysis.key_dates.length > 0],
  ]
  const clarityMatched = coreFields.filter(([, present]) => present).length
  const clarityPct = Math.round((clarityMatched / 4) * 100)
  const missing = coreFields.filter(([, present]) => !present).map(([label]) => label)

  const statements = pack.story_outline.flatMap((s) => s.statements)
  const gapStatements = statements.filter((s) => s.status === 'gap').length
  const verified = statements.filter((s) => s.status === 'verified').length

  let score = 0
  const notes: string[] = []
  if (coveragePct >= 80) {
    score += 1
    notes.push('+1 Coverage at or above 80%.')
  }
  if (rfp_analysis.client_goals.length > 0) {
    score += 1
    notes.push('+1 Client goals stated.')
  }
  if (pack.experts.some((e) => e.documented_skills.length >= 2)) {
    score += 1
    notes.push('+1 Expert with 2 or more documented skills.')
  }
  if (gapStatements > 0) {
    score -= 1
    notes.push(`−1 ${gapStatements} statement${gapStatements === 1 ? '' : 's'} with no evidence.`)
  }
  if (verified === statements.length && statements.length > 0) {
    score += 1
    notes.push('+1 Every statement is verified.')
  }

  return {
    coverage: {
      pct: coveragePct,
      matched,
      total,
      hint: `${matched} of ${total || matched} evidence groups matched`,
      gapsNote:
        pack.past_work_gaps.length || pack.expert_gaps.length
          ? `${pack.past_work_gaps.length + pack.expert_gaps.length} requirement(s) have no match above the threshold.`
          : 'All requirements matched.',
    },
    clarity: { pct: clarityPct, matched: clarityMatched, missing, hint: `${clarityMatched} of 4 core fields stated` },
    readiness: { score, scoreLabel: score >= 0 ? `+${score}` : `${score}`, notes },
  }
}

export interface ScoreRow {
  label: string
  points: number
  detail: string
}

/**
 * The 8 fixed rules behind the "Score" card on the Details panel's
 * Readiness tab. A few rules (conflict detection, "close match" keyword
 * overlap, and whether the client supplied public material) have no
 * corresponding field in the PitchPack data model yet, so they're scored
 * 0 / "Not checked" rather than inventing a result.
 */
export function computeScoreRows(pack: PitchPack): { rows: ScoreRow[]; total: number } {
  const { rfp_analysis } = pack
  const statements = pack.story_outline.flatMap((s) => s.statements)
  const checked = statements.filter((s) => s.status !== 'gap').length
  const checkedPct = statements.length > 0 ? Math.round((checked / statements.length) * 100) : 0
  const matched = pack.past_work.length + pack.experts.length
  const total = matched + pack.past_work_gaps.length + pack.expert_gaps.length
  const coveragePct = total > 0 ? Math.round((matched / total) * 100) : 0
  const bestExpert = [...pack.experts].sort((a, b) => b.documented_skills.length - a.documented_skills.length)[0]

  const rows: ScoreRow[] = [
    {
      label: 'Requirements matched of at least 80%',
      points: coveragePct >= 80 ? 1 : 0,
      detail: `${matched} of ${total || matched} (${coveragePct}%)`,
    },
    {
      label: 'Evaluation criteria stated',
      points: rfp_analysis.evaluation_criteria.length > 0 ? 1 : 0,
      detail: rfp_analysis.evaluation_criteria.length > 0 ? `${rfp_analysis.evaluation_criteria.length} criteria` : 'Not stated',
    },
    {
      label: 'Client goals stated',
      points: rfp_analysis.client_goals.length > 0 ? 1 : 0,
      detail: rfp_analysis.client_goals.length > 0 ? `${rfp_analysis.client_goals.length} goals` : 'Not stated',
    },
    {
      label: 'Checked evidence of at least 50%',
      points: checkedPct >= 50 ? 1 : 0,
      detail: `${checked} of ${statements.length} checked (${checkedPct}%)`,
    },
    {
      label: 'Conflict in matched evidence',
      points: 0,
      detail: 'Not checked',
    },
    {
      label: 'Gap with a close match',
      points: 0,
      detail: pack.past_work_gaps.length > 0 ? 'Not checked' : 'No gaps',
    },
    {
      label: 'Expert with 2 or more skills',
      points: bestExpert && bestExpert.documented_skills.length >= 2 ? 1 : 0,
      detail: bestExpert ? `${bestExpert.documented_skills.length} skills` : 'No experts matched',
    },
    {
      label: 'Client public material supplied',
      points: 0,
      detail: 'Not checked',
    },
  ]

  return { rows, total: rows.reduce((sum, r) => sum + r.points, 0) }
}
