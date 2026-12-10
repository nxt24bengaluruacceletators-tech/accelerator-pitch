import PptxGenJS from 'pptxgenjs'
import { jsPDF } from 'jspdf'
import type { PackRecord, ReviewDecision } from '../types'

export type Format = 'pptx' | 'pdf'

export interface ExportOptions {
  includeEvidenceAppendix: boolean
  includeGapsPage: boolean
  includeReviewerLog: boolean
}

export interface Slide {
  title: string
  lines: string[]
}

// Safety net: split any slide that ends up with more lines than fit
// comfortably, rather than let pptxgenjs/jsPDF cram it in and either
// overflow the slide or shrink the font to fit.
const MAX_BULLETS_PER_SLIDE = 6

function splitOvercrowdedSlides(slides: Slide[]): Slide[] {
  const result: Slide[] = []
  for (const slide of slides) {
    if (slide.lines.length <= MAX_BULLETS_PER_SLIDE) {
      result.push(slide)
      continue
    }
    const chunks: string[][] = []
    for (let i = 0; i < slide.lines.length; i += MAX_BULLETS_PER_SLIDE) {
      chunks.push(slide.lines.slice(i, i + MAX_BULLETS_PER_SLIDE))
    }
    chunks.forEach((chunk, i) => {
      result.push({ title: `${slide.title} (${i + 1}/${chunks.length})`, lines: chunk })
    })
  }
  return result
}

function prepareSlidesForRender(rawSlides: Slide[]): Slide[] {
  return splitOvercrowdedSlides(rawSlides)
}

// jsPDF's built-in standard fonts render via WinAnsi (CP1252). Characters
// truly outside that range (arrows, checkmarks, stars) corrupt the line's
// width calculation and wrapping rather than just failing to render, so
// swap the specific offenders for ASCII equivalents before laying out text.
const PDF_CHAR_REPLACEMENTS: Record<string, string> = {
  '→': '->',
  '←': '<-',
  '↔': '<->',
  '⇒': '=>',
  '⇔': '<=>',
  '✓': 'OK',
  '✔': 'OK',
  '✗': 'x',
  '✘': 'x',
  '★': '*',
  '☆': '*',
  '●': '-',
  '▸': '-',
  '►': '-',
  '–': '-',
  '—': '-',
}

function sanitizeForPdf(text: string): string {
  let out = text
  for (const [from, to] of Object.entries(PDF_CHAR_REPLACEMENTS)) {
    out = out.split(from).join(to)
  }
  return out
}

/** Builds the slide deck (title + bullet lines) from the pack's approved
 * content — the same data backing the Review/Outline pages — so the export
 * always reflects what the reviewer actually approved, never placeholder
 * copy. */
export function buildSlides(record: PackRecord, opts: ExportOptions): Slide[] {
  const pack = record.pack
  if (!pack) return []
  const { reviewDecisions } = record
  const approved = (sectionIdx: number, stmtIdx: number) => reviewDecisions[`${sectionIdx}-${stmtIdx}`] === 'approved'

  const slides: Slide[] = []

  slides.push({
    title: "The client's ask",
    lines: pack.rfp_analysis.client_goals.map((g) => `${g.text}${g.page ? ` (p.${g.page})` : ''}`),
  })

  const approvedApproachLines: string[] = []
  pack.story_outline.forEach((section, sIdx) => {
    section.statements.forEach((stmt, stIdx) => {
      if (approved(sIdx, stIdx) && stmt.sources.length > 0) {
        approvedApproachLines.push(`${stmt.text} [${stmt.sources.join(', ')}]`)
      }
    })
  })
  slides.push({ title: 'Our approach', lines: approvedApproachLines })

  slides.push({
    title: 'Proof: past work',
    lines: pack.past_work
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
      if (approved(sIdx, stIdx)) outlineLines.push(`  - ${stmt.text}`)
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
      lines: decisions.length ? decisions.map(([key, decision]) => `${key}: ${decision}`) : ['No decisions logged yet.'],
    })
  }

  return slides
}

const BRAND = { title: '19181A', accent: '3D5AFE', muted: '8888A1' }

export async function exportPpt(rawSlides: Slide[]): Promise<Blob> {
  const slides = prepareSlidesForRender(rawSlides)
  const pptx = new PptxGenJS()

  slides.forEach((slide, idx) => {
    const s = pptx.addSlide()
    s.addText(slide.title, { x: 0.6, y: 0.35, w: 8.8, fontSize: 26, bold: true, color: BRAND.title })
    s.addShape('rect', { x: 0.6, y: 1.0, w: 1.2, h: 0.045, fill: { color: BRAND.accent } })

    const lines = slide.lines.length ? slide.lines : ['Nothing to show.']
    s.addText(
      lines.map((l) => ({ text: l, options: { bullet: true, breakLine: true, paraSpaceAfter: 10 } })),
      { x: 0.6, y: 1.35, w: 8.8, h: 4.8, fontSize: 16, lineSpacingMultiple: 1.25, color: BRAND.title, valign: 'top' },
    )

    s.addText(`${idx + 1} / ${slides.length}`, {
      x: 9.0,
      y: 5.35,
      w: 0.9,
      h: 0.3,
      fontSize: 9,
      color: BRAND.muted,
      align: 'right',
    })
  })

  return (await pptx.write({ outputType: 'blob' })) as Blob
}

export function exportPdf(rawSlides: Slide[]): Blob {
  const slides = prepareSlidesForRender(rawSlides)
  const doc = new jsPDF()
  const pageW = 210
  const pageH = 297
  const marginX = 18

  slides.forEach((slide, idx) => {
    if (idx > 0) doc.addPage()

    doc.setFont('helvetica', 'bold')
    doc.setTextColor('#19181A')
    doc.setFontSize(20)
    doc.text(doc.splitTextToSize(sanitizeForPdf(slide.title), pageW - marginX * 2), marginX, 17)

    doc.setFillColor('#3D5AFE')
    doc.rect(marginX, 24, 22, 1.2, 'F')

    doc.setFont('helvetica', 'normal')
    doc.setTextColor('#19181A')
    doc.setFontSize(12)
    let y = 34
    const lines = slide.lines.length ? slide.lines : ['Nothing to show.']
    for (const rawLine of lines) {
      const line = sanitizeForPdf(rawLine)
      const wrapped = doc.splitTextToSize(`•  ${line}`, pageW - marginX * 2 - 4)
      doc.text(wrapped, marginX + 2, y)
      y += wrapped.length * 6.5 + 4
      if (y > pageH - 20) {
        doc.addPage()
        y = 24
      }
    }

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.setTextColor('#8888A1')
    doc.text(`${idx + 1} / ${slides.length}`, pageW - marginX, pageH - 10, { align: 'right' })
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
