import PptxGenJS from 'pptxgenjs'
import { jsPDF } from 'jspdf'
import type { PackRecord, ReviewDecision } from '../types'

export interface ExportOptions {
  format: 'pptx' | 'pdf'
  includeEvidenceAppendix: boolean
  includeGapsPage: boolean
  includeReviewerLog: boolean
}

interface Slide {
  title: string
  lines: string[]
}

function buildSlides(record: PackRecord, opts: ExportOptions): Slide[] {
  const { pack, reviewDecisions } = record
  const approvedText = (sectionIdx: number, stmtIdx: number) =>
    reviewDecisions[`${sectionIdx}-${stmtIdx}`] === 'approved'

  const slides: Slide[] = []

  slides.push({
    title: "The client's ask",
    lines: pack.rfp_analysis.client_goals.map((g) => `${g.text}${g.page ? ` (RFP p.${g.page})` : ''}`),
  })

  const approvedApproachLines: string[] = []
  pack.story_outline.forEach((section, sIdx) => {
    section.statements.forEach((stmt, stIdx) => {
      if (approvedText(sIdx, stIdx) && stmt.sources.some((s) => s.startsWith('LIB-'))) {
        approvedApproachLines.push(`${stmt.text} [${stmt.sources.join(', ')}]`)
      }
    })
  })
  slides.push({ title: 'Our approach', lines: approvedApproachLines })

  slides.push({
    title: 'Proof: past work',
    lines: record.pack.past_work
      .filter((item) => record.pastWorkIncluded[item.id] !== false)
      .map((item) => `${item.title} — ${item.note} [${item.id}]`),
  })

  slides.push({
    title: 'Suggested experts',
    lines: pack.experts
      .filter((e) => record.expertsIncluded[e.id] !== false)
      .map((e) => `${e.id} · ${e.role_title} — ${e.documented_skills.join(', ')}`),
  })

  const outlineLines: string[] = []
  pack.story_outline.forEach((section, sIdx) => {
    outlineLines.push(`${section.title}${section.criterion_label ? ` (${section.criterion_label})` : ''}`)
    section.statements.forEach((stmt, stIdx) => {
      if (approvedText(sIdx, stIdx)) outlineLines.push(`  - ${stmt.text}`)
    })
  })
  slides.push({ title: 'Story outline — approved statements', lines: outlineLines })

  if (opts.includeGapsPage) {
    const gapLines = [
      ...pack.past_work_gaps.map((g) => `Past work gap: ${g.title} — ${g.reason}`),
      ...pack.expert_gaps.map((g) => `Expert gap: ${g.skill} — ${g.reason}`),
    ]
    slides.push({ title: 'Gaps and evidence', lines: gapLines.length ? gapLines : ['No open gaps.'] })
  }

  if (opts.includeEvidenceAppendix) {
    const evidenceLines: string[] = []
    pack.past_work.forEach((i) => evidenceLines.push(`${i.id} — ${i.title}`))
    pack.experts.forEach((e) => evidenceLines.push(`${e.id} — ${e.role_title}`))
    slides.push({ title: 'Evidence appendix', lines: evidenceLines })
  }

  if (opts.includeReviewerLog) {
    const decisions = Object.entries(reviewDecisions) as [string, ReviewDecision][]
    slides.push({
      title: 'Reviewer decision log',
      lines: decisions.map(([key, decision]) => `${key}: ${decision}`),
    })
  }

  return slides
}

export async function exportPpt(record: PackRecord, opts: ExportOptions): Promise<Blob> {
  const pptx = new PptxGenJS()
  for (const slide of buildSlides(record, opts)) {
    const s = pptx.addSlide()
    s.addText(slide.title, { x: 0.5, y: 0.4, fontSize: 24, bold: true, color: '19181A' })
    s.addText(
      slide.lines.length ? slide.lines.map((l) => ({ text: l, options: { bullet: true, breakLine: true } })) : 'Nothing to show.',
      { x: 0.5, y: 1.2, w: 9, h: 4.5, fontSize: 14, color: '19181A', valign: 'top' },
    )
  }
  return (await pptx.write({ outputType: 'blob' })) as Blob
}

export function exportPdf(record: PackRecord, opts: ExportOptions): Blob {
  const doc = new jsPDF()
  const slides = buildSlides(record, opts)
  slides.forEach((slide, idx) => {
    if (idx > 0) doc.addPage()
    doc.setFontSize(18)
    doc.text(slide.title, 15, 20)
    doc.setFontSize(11)
    let y = 32
    const lines = slide.lines.length ? slide.lines : ['Nothing to show.']
    for (const line of lines) {
      const wrapped = doc.splitTextToSize(`• ${line}`, 180)
      doc.text(wrapped, 15, y)
      y += wrapped.length * 6 + 2
      if (y > 280) {
        doc.addPage()
        y = 20
      }
    }
  })
  return doc.output('blob')
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
