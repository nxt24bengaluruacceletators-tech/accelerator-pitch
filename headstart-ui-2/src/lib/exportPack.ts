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

const SPLIT_SUFFIX_RE = / \((\d+)\/(\d+)\)$/

function baseTitle(title: string): string {
  return title.replace(SPLIT_SUFFIX_RE, '')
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

// --- Premium visual design system for PPT/PDF export ----------------------
// Presentation-only — never touches the agent's content, grounding, or
// business logic in buildSlides() above. Colors are pulled straight from
// the app's own Tailwind brand scale (tailwind.config.js) and status tokens
// so an exported deck reads as the same product, not a generic bullet dump.
const DESIGN = {
  navyDark: '1A1F36', // brand-900
  offWhite: 'F9FAFB', // gray-50
  accent: '3D5AFE', // brand-500
  cardLight: 'FFFFFF',
  cardBorder: 'E5E7EB', // gray-200
  textOnLight: '111827', // gray-900
  textMuted: '6B7280', // gray-500
  textOnDark: 'F9FAFB',
  font: 'Arial',
}

type SlideLayout = 'cover' | 'cards' | 'profiles' | 'table'

// Keyed by buildSlides()'s fixed titles (stripped of any " (n/m)" split
// suffix) so layout choice survives slide-splitting without needing extra
// metadata threaded through the Slide type.
const SLIDE_LAYOUT_BY_TITLE: Record<string, SlideLayout> = {
  "The client's ask": 'cover',
  'Our approach': 'cards',
  'Proof: past work': 'cards',
  'Suggested experts': 'profiles',
  'Gaps and evidence': 'table',
  'Evidence appendix': 'table',
  'Reviewer decision log': 'table',
}

const SECTION_LABEL_BY_TITLE: Record<string, string> = {
  "The client's ask": 'OVERVIEW',
  'Our approach': 'APPROACH',
  'Proof: past work': 'EVIDENCE',
  'Suggested experts': 'TEAM',
  'Story outline — approved statements': 'NARRATIVE',
  'Gaps and evidence': 'GAPS & MITIGATION',
  'Evidence appendix': 'APPENDIX',
  'Reviewer decision log': 'AUDIT TRAIL',
}

function layoutFor(title: string): SlideLayout | 'bullets' {
  return SLIDE_LAYOUT_BY_TITLE[baseTitle(title)] ?? 'bullets'
}

function sectionLabelFor(title: string): string {
  return SECTION_LABEL_BY_TITLE[baseTitle(title)] ?? ''
}

// Visual "card" capacity differs from the generic 6-bullet cap above — a 2x2
// profile grid or 3-wide card grid needs its own ceiling so the grid stays
// readable, independent of what the plain bullet limit allowed.
function maxItemsForLayout(layout: SlideLayout | 'bullets'): number {
  switch (layout) {
    case 'profiles':
      return 4
    case 'cards':
      return 6
    case 'table':
      return 10
    case 'cover':
      return 8
    default:
      return 6
  }
}

function splitByLayoutCapacity(slides: Slide[]): Slide[] {
  const result: Slide[] = []
  for (const slide of slides) {
    const cap = maxItemsForLayout(layoutFor(slide.title))
    if (slide.lines.length <= cap) {
      result.push(slide)
      continue
    }
    const chunks: string[][] = []
    for (let i = 0; i < slide.lines.length; i += cap) {
      chunks.push(slide.lines.slice(i, i + cap))
    }
    chunks.forEach((chunk, i) => {
      result.push({ title: `${baseTitle(slide.title)} (${i + 1}/${chunks.length})`, lines: chunk })
    })
  }
  return result
}

// --- Line parsers — each buildSlides() layout has a known plain-text shape
// ("Title — detail [SOURCE-1]"), so parse that back apart for card/table/
// profile rendering. Every parser falls back to showing the raw line
// untouched rather than throwing or dropping content if the shape doesn't
// match exactly.
function parseTrailingCitation(line: string): { body: string; citation: string | null } {
  const m = line.match(/^(.+?)\s*\[([^\]]+)\]\s*$/)
  return m ? { body: m[1], citation: m[2] } : { body: line, citation: null }
}

function parsePastWorkCard(line: string): { header: string | null; body: string; citation: string | null } {
  const { body: withoutCitation, citation } = parseTrailingCitation(line)
  const m = withoutCitation.match(/^(.+?)\s—\s(.+)$/)
  return m ? { header: m[1], body: m[2], citation } : { header: null, body: withoutCitation, citation }
}

function parseExpertLine(line: string): { id: string | null; role: string; skills: string } {
  const m = line.match(/^([A-Za-z]+-\d+)\s*·\s*(.+?)\s—\s(.+)$/)
  if (m) return { id: m[1], role: m[2], skills: m[3] }
  return { id: null, role: line, skills: '' }
}

function parseTableRow(baseT: string, line: string): [string, string] {
  if (baseT === 'Gaps and evidence') {
    const m = line.match(/^(?:Past work gap|Expert gap):\s*(.+?)\s—\s(.+)$/)
    if (m) return [m[1], m[2]]
  } else if (baseT === 'Evidence appendix') {
    const m = line.match(/^([A-Za-z]+-\d+)\s—\s(.+)$/)
    if (m) return [m[1], m[2]]
  } else if (baseT === 'Reviewer decision log') {
    const m = line.match(/^(.+?):\s*(.+)$/)
    if (m) return [m[1], m[2]]
  }
  return [line, '']
}

// Detect a leading number/percentage/dollar token without inventing or
// reformatting the underlying fact, so a line like "30+ vendors onboarded"
// splits into a big "30+" highlight with the rest as caption text.
function splitLeadingMetric(text: string): { metric: string; caption: string } | null {
  const m = text.match(/^(\$?\d[\d,.]*\+?%?)\s+(.+)$/)
  if (!m || m[1].length > 7) return null
  return { metric: m[1], caption: m[2] }
}

export async function exportPpt(rawSlides: Slide[]): Promise<Blob> {
  const slides = splitByLayoutCapacity(prepareSlidesForRender(rawSlides))
  const pptx = new PptxGenJS()
  pptx.layout = 'LAYOUT_16x9'
  const font = { fontFace: DESIGN.font }

  const CONTENT_X = 0.6
  const CONTENT_W = 8.8
  const CONTENT_Y = 1.3
  const CONTENT_BOTTOM = 5.15

  slides.forEach((slide, idx) => {
    const s = pptx.addSlide()
    const layout = layoutFor(slide.title)
    const isCover = layout === 'cover'
    const label = sectionLabelFor(slide.title)
    const lines = slide.lines.length ? slide.lines : ['Nothing to show.']

    s.addShape('rect', { x: 0, y: 0, w: '100%', h: '100%', fill: { color: isCover ? DESIGN.navyDark : DESIGN.offWhite } })

    const titleColor = isCover ? DESIGN.textOnDark : DESIGN.textOnLight

    if (isCover) {
      if (label) {
        s.addText(label, { x: 0.8, y: 1.9, w: 8.4, fontSize: 12, bold: true, color: DESIGN.accent, charSpacing: 2, ...font })
      }
      s.addText(slide.title, { x: 0.8, y: 2.2, w: 8.4, fontSize: 34, bold: true, color: titleColor, ...font })
      s.addText(
        lines.map((l) => ({ text: l, options: { breakLine: true, paraSpaceAfter: 8 } })),
        { x: 0.8, y: 3.1, w: 8.4, h: 2.0, fontSize: 15, color: DESIGN.textOnDark, valign: 'top', ...font },
      )
    } else {
      if (label) {
        s.addText(label, { x: CONTENT_X, y: 0.35, w: CONTENT_W, fontSize: 11, bold: true, color: DESIGN.accent, charSpacing: 2, ...font })
      }
      s.addText(slide.title, { x: CONTENT_X, y: 0.58, w: CONTENT_W, fontSize: 26, bold: true, color: titleColor, ...font })
      s.addShape('rect', { x: CONTENT_X, y: 1.08, w: 1.1, h: 0.04, fill: { color: DESIGN.accent } })

      if (layout === 'table') {
        const baseT = baseTitle(slide.title)
        const rows: PptxGenJS.TableRow[] = [
          [
            { text: 'Item', options: { bold: true, color: 'FFFFFF', fill: { color: DESIGN.navyDark } } },
            { text: 'Detail', options: { bold: true, color: 'FFFFFF', fill: { color: DESIGN.navyDark } } },
          ],
          ...lines.map((line) => {
            const [col1, col2] = parseTableRow(baseT, line)
            return [
              { text: col1, options: { color: DESIGN.textOnLight, bold: true, fill: { color: DESIGN.cardLight } } },
              { text: col2, options: { color: DESIGN.textMuted, fill: { color: DESIGN.cardLight } } },
            ]
          }),
        ]
        s.addTable(rows, {
          x: CONTENT_X,
          y: CONTENT_Y,
          w: CONTENT_W,
          colW: [2.8, CONTENT_W - 2.8],
          fontSize: 12,
          valign: 'top',
          border: { type: 'solid', color: DESIGN.cardBorder, pt: 0.5 },
          autoPage: false,
          ...font,
        })
      } else if (layout === 'profiles') {
        const cols = 2
        const gap = 0.25
        const rows = Math.ceil(lines.length / cols)
        const cardW = (CONTENT_W - gap * (cols - 1)) / cols
        const cardH = (CONTENT_BOTTOM - CONTENT_Y - gap * (rows - 1)) / rows
        lines.forEach((line, i) => {
          const { id, role, skills } = parseExpertLine(line)
          const col = i % cols
          const row = Math.floor(i / cols)
          const x = CONTENT_X + col * (cardW + gap)
          const y = CONTENT_Y + row * (cardH + gap)
          s.addShape('roundRect', { x, y, w: cardW, h: cardH, fill: { color: DESIGN.cardLight }, line: { color: DESIGN.cardBorder, width: 0.75 }, rectRadius: 0.08 })
          s.addText(id ?? 'EXPERT', { x: x + 0.25, y: y + 0.2, w: cardW - 0.5, fontSize: 10, bold: true, color: DESIGN.accent, charSpacing: 1, ...font })
          s.addText(role, { x: x + 0.25, y: y + 0.5, w: cardW - 0.5, h: cardH - 1.0, fontSize: 14, bold: true, color: DESIGN.textOnLight, valign: 'top', ...font })
          if (skills) {
            s.addText(skills, { x: x + 0.25, y: y + cardH - 0.55, w: cardW - 0.5, h: 0.5, fontSize: 10.5, color: DESIGN.textMuted, valign: 'top', ...font })
          }
        })
      } else if (layout === 'cards') {
        const cols = Math.min(3, lines.length) || 1
        const gap = 0.22
        const rows = Math.ceil(lines.length / cols)
        const cardW = (CONTENT_W - gap * (cols - 1)) / cols
        const cardH = (CONTENT_BOTTOM - CONTENT_Y - gap * (rows - 1)) / rows
        lines.forEach((line, i) => {
          const parsed = baseTitle(slide.title) === 'Proof: past work' ? parsePastWorkCard(line) : { ...parseTrailingCitation(line), header: null as string | null }
          const col = i % cols
          const row = Math.floor(i / cols)
          const x = CONTENT_X + col * (cardW + gap)
          const y = CONTENT_Y + row * (cardH + gap)
          s.addShape('roundRect', { x, y, w: cardW, h: cardH, fill: { color: DESIGN.cardLight }, line: { color: DESIGN.cardBorder, width: 0.75 }, rectRadius: 0.08 })
          s.addShape('rect', { x, y, w: cardW, h: 0.06, fill: { color: DESIGN.accent } })

          let bodyY = y + 0.22
          if (parsed.header) {
            s.addText(parsed.header, { x: x + 0.22, y: bodyY, w: cardW - 0.44, fontSize: 13, bold: true, color: DESIGN.textOnLight, ...font })
            bodyY += 0.42
          }
          const metric = splitLeadingMetric(parsed.body)
          if (metric) {
            s.addText(metric.metric, { x: x + 0.22, y: bodyY, w: cardW - 0.44, fontSize: 26, bold: true, color: DESIGN.navyDark, ...font })
            s.addText(metric.caption, { x: x + 0.22, y: bodyY + 0.55, w: cardW - 0.44, h: cardH - (bodyY - y) - 0.75, fontSize: 11.5, color: DESIGN.textMuted, valign: 'top', ...font })
          } else {
            s.addText(parsed.body, { x: x + 0.22, y: bodyY, w: cardW - 0.44, h: cardH - (bodyY - y) - 0.5, fontSize: 12.5, color: DESIGN.textOnLight, valign: 'top', ...font })
          }
          if (parsed.citation) {
            s.addText(`Source: ${parsed.citation}`, { x: x + 0.22, y: y + cardH - 0.32, w: cardW - 0.44, h: 0.26, fontSize: 9, italic: true, color: DESIGN.textMuted, ...font })
          }
        })
      } else {
        // 'bullets' — the story outline keeps its section/sub-bullet
        // hierarchy inside one rounded card rather than being forced into a
        // grid, since it's a nested narrative, not a set of discrete items.
        s.addShape('roundRect', { x: CONTENT_X, y: CONTENT_Y, w: CONTENT_W, h: CONTENT_BOTTOM - CONTENT_Y, fill: { color: DESIGN.cardLight }, line: { color: DESIGN.cardBorder, width: 0.75 }, rectRadius: 0.06 })
        s.addText(
          lines.map((l) => {
            const isSub = l.startsWith('  - ')
            return {
              text: isSub ? l.slice(4) : l,
              options: {
                bullet: isSub ? { code: '2022' } : false,
                indentLevel: isSub ? 1 : 0,
                bold: !isSub,
                color: isSub ? DESIGN.textMuted : DESIGN.textOnLight,
                breakLine: true,
                paraSpaceAfter: isSub ? 8 : 4,
                paraSpaceBefore: isSub ? 0 : 10,
              },
            }
          }),
          { x: CONTENT_X + 0.3, y: CONTENT_Y + 0.25, w: CONTENT_W - 0.6, h: CONTENT_BOTTOM - CONTENT_Y - 0.5, fontSize: 13.5, lineSpacingMultiple: 1.2, valign: 'top', ...font },
        )
      }
    }

    s.addText(`${idx + 1} / ${slides.length}`, {
      x: 9.0,
      y: 5.35,
      w: 0.9,
      h: 0.3,
      fontSize: 9,
      color: isCover ? DESIGN.textOnDark : DESIGN.textMuted,
      align: 'right',
      ...font,
    })
  })

  return (await pptx.write({ outputType: 'blob' })) as Blob
}

// --- PDF export: a flowing A4 document, not a slide deck squeezed onto a
// page. Sections run one after another (no forced one-section-per-page),
// every page gets the same running header/footer, and every layout
// (cards/profiles/table/bullets) measures its own wrapped text before
// drawing so nothing overflows the page — content that doesn't fit triggers
// a new page instead of clipping or shrinking.
const PDF_W = 595.28 // A4 at 72pt/in
const PDF_H = 841.89
const PDF_MARGIN = 50
const PDF_CONTENT_X = PDF_MARGIN
const PDF_CONTENT_W = PDF_W - PDF_MARGIN * 2
const PDF_HEADER_RULE_Y = 54
const PDF_CONTENT_TOP = 72
const PDF_FOOTER_RULE_Y = PDF_H - 46
const PDF_CONTENT_BOTTOM = PDF_H - 58

function hex(h: string): string {
  return `#${h}`
}

interface PdfCursor {
  y: number
  page: number
  sectionTitle: string
}

function drawPdfChrome(doc: jsPDF, sectionTitle: string): void {
  doc.setFillColor(hex(DESIGN.cardLight))
  doc.rect(0, 0, PDF_W, PDF_H, 'F')

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.5)
  doc.setTextColor(hex(DESIGN.accent))
  doc.text('PITCH PACK', PDF_MARGIN, 34)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(hex(DESIGN.textMuted))
  doc.text(sectionTitle, PDF_W - PDF_MARGIN, 34, { align: 'right' })
  doc.setDrawColor(hex(DESIGN.cardBorder))
  doc.setLineWidth(0.75)
  doc.line(PDF_MARGIN, PDF_HEADER_RULE_Y, PDF_W - PDF_MARGIN, PDF_HEADER_RULE_Y)

  doc.setDrawColor(hex(DESIGN.cardBorder))
  doc.line(PDF_MARGIN, PDF_FOOTER_RULE_Y, PDF_W - PDF_MARGIN, PDF_FOOTER_RULE_Y)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(hex(DESIGN.textMuted))
  doc.text('AI-assisted draft — every statement human-reviewed before export', PDF_MARGIN, PDF_FOOTER_RULE_Y + 14)
}

function pdfNewPage(doc: jsPDF, cursor: PdfCursor): void {
  doc.addPage([PDF_W, PDF_H])
  cursor.page += 1
  drawPdfChrome(doc, cursor.sectionTitle)
  cursor.y = PDF_CONTENT_TOP
}

function pdfEnsureSpace(doc: jsPDF, cursor: PdfCursor, neededHeight: number): void {
  if (cursor.y + neededHeight > PDF_CONTENT_BOTTOM) pdfNewPage(doc, cursor)
}

function pdfSectionHeading(doc: jsPDF, cursor: PdfCursor, slide: Slide): void {
  const label = sectionLabelFor(slide.title)
  pdfEnsureSpace(doc, cursor, 54)
  if (cursor.y > PDF_CONTENT_TOP) cursor.y += 22 // breathing room between sections, none before the first
  if (label) {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.5)
    doc.setTextColor(hex(DESIGN.accent))
    doc.text(label, PDF_CONTENT_X, cursor.y)
    cursor.y += 14
  }
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(16)
  doc.setTextColor(hex(DESIGN.textOnLight))
  doc.text(sanitizeForPdf(baseTitle(slide.title)), PDF_CONTENT_X, cursor.y)
  cursor.y += 6
  doc.setFillColor(hex(DESIGN.accent))
  doc.rect(PDF_CONTENT_X, cursor.y, 28, 2, 'F')
  cursor.y += 18
}

function pdfDrawBullets(doc: jsPDF, cursor: PdfCursor, lines: string[]): void {
  for (const rawLine of lines) {
    const isSub = rawLine.startsWith('  - ')
    const text = sanitizeForPdf(isSub ? rawLine.slice(4) : rawLine)
    const indent = isSub ? 14 : 0
    const availW = PDF_CONTENT_W - indent - 10

    doc.setFont('helvetica', isSub ? 'normal' : 'bold')
    doc.setFontSize(isSub ? 10.5 : 11.5)
    const prefix = isSub ? '•  ' : ''
    const wrapped = doc.splitTextToSize(`${prefix}${text}`, availW)
    const lineH = isSub ? 14 : 15.5
    const blockH = wrapped.length * lineH + (isSub ? 6 : 10)

    pdfEnsureSpace(doc, cursor, blockH)
    doc.setTextColor(hex(isSub ? DESIGN.textMuted : DESIGN.textOnLight))
    doc.text(wrapped, PDF_CONTENT_X + indent, cursor.y)
    cursor.y += blockH
  }
}

function pdfMeasureCard(
  doc: jsPDF,
  cardW: number,
  header: string | null,
  body: string,
  citation: string | null,
  metric: { metric: string; caption: string } | null,
): number {
  const pad = 10
  let h = pad
  const innerW = cardW - pad * 2
  if (header) {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    h += doc.splitTextToSize(header, innerW).length * 13 + 4
  }
  if (metric) {
    h += 24 // metric number
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9.5)
    h += doc.splitTextToSize(metric.caption, innerW).length * 12 + 6
  } else {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10)
    h += doc.splitTextToSize(body, innerW).length * 13
  }
  if (citation) h += 14
  return h + pad
}

function pdfDrawCardBody(
  doc: jsPDF,
  x: number,
  y: number,
  cardW: number,
  cardH: number,
  header: string | null,
  body: string,
  citation: string | null,
  metric: { metric: string; caption: string } | null,
): void {
  const pad = 10
  const innerW = cardW - pad * 2
  doc.setFillColor(hex(DESIGN.cardLight))
  doc.setDrawColor(hex(DESIGN.cardBorder))
  doc.setLineWidth(0.75)
  doc.roundedRect(x, y, cardW, cardH, 4, 4, 'FD')
  doc.setFillColor(hex(DESIGN.accent))
  doc.rect(x, y, cardW, 3, 'F')

  let by = y + pad + 9
  if (header) {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    doc.setTextColor(hex(DESIGN.textOnLight))
    const wrapped = doc.splitTextToSize(header, innerW)
    doc.text(wrapped, x + pad, by)
    by += wrapped.length * 13 + 4
  }
  if (metric) {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(18)
    doc.setTextColor(hex(DESIGN.navyDark))
    doc.text(metric.metric, x + pad, by + 2)
    by += 22
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9.5)
    doc.setTextColor(hex(DESIGN.textMuted))
    const wrapped = doc.splitTextToSize(metric.caption, innerW)
    doc.text(wrapped, x + pad, by)
  } else {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10)
    doc.setTextColor(hex(DESIGN.textOnLight))
    doc.text(doc.splitTextToSize(body, innerW), x + pad, by)
  }
  if (citation) {
    doc.setFont('helvetica', 'italic')
    doc.setFontSize(7.5)
    doc.setTextColor(hex(DESIGN.textMuted))
    doc.text(`Source: ${citation}`, x + pad, y + cardH - 8)
  }
}

// Shared by the "cards" (approach / past work) and "profiles" (experts)
// layouts: a 2-column grid where each row's height is measured from its
// own wrapped content, and a row only starts if it fits in what's left on
// the page — otherwise a new page starts first, never a clipped card.
function pdfDrawCardGrid(
  doc: jsPDF,
  cursor: PdfCursor,
  items: { header: string | null; body: string; citation: string | null; metric: { metric: string; caption: string } | null }[],
): void {
  const cols = 2
  const gap = 12
  const cardW = (PDF_CONTENT_W - gap) / cols
  for (let i = 0; i < items.length; i += cols) {
    const row = items.slice(i, i + cols)
    const rowH = Math.max(...row.map((it) => pdfMeasureCard(doc, cardW, it.header, it.body, it.citation, it.metric)))
    pdfEnsureSpace(doc, cursor, rowH)
    row.forEach((it, col) => {
      const x = PDF_CONTENT_X + col * (cardW + gap)
      pdfDrawCardBody(doc, x, cursor.y, cardW, rowH, it.header, it.body, it.citation, it.metric)
    })
    cursor.y += rowH + gap
  }
}

function pdfDrawTable(doc: jsPDF, cursor: PdfCursor, baseT: string, lines: string[]): void {
  const col1X = PDF_CONTENT_X
  const col1W = 150
  const col2X = PDF_CONTENT_X + col1W + 8
  const col2W = PDF_CONTENT_W - col1W - 8
  const pad = 8

  const drawHeaderRow = () => {
    doc.setFillColor(hex(DESIGN.navyDark))
    doc.rect(PDF_CONTENT_X, cursor.y, PDF_CONTENT_W, 22, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9.5)
    doc.setTextColor('#FFFFFF')
    doc.text('Item', col1X + pad, cursor.y + 15)
    doc.text('Detail', col2X + pad, cursor.y + 15)
    cursor.y += 22
  }

  pdfEnsureSpace(doc, cursor, 22 + 24)
  drawHeaderRow()

  for (const rawLine of lines) {
    const [col1, col2] = parseTableRow(baseT, rawLine).map(sanitizeForPdf)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9.5)
    const wrapped1 = doc.splitTextToSize(col1, col1W - pad * 2)
    const wrapped2 = doc.splitTextToSize(col2, col2W - pad * 2)
    const rowH = Math.max(wrapped1.length, wrapped2.length, 1) * 12.5 + pad * 1.5

    if (cursor.y + rowH > PDF_CONTENT_BOTTOM) {
      pdfNewPage(doc, cursor)
      drawHeaderRow()
    }
    doc.setFillColor(hex(DESIGN.offWhite))
    doc.rect(PDF_CONTENT_X, cursor.y, PDF_CONTENT_W, rowH, 'F')
    doc.setDrawColor(hex(DESIGN.cardBorder))
    doc.setLineWidth(0.5)
    doc.rect(PDF_CONTENT_X, cursor.y, PDF_CONTENT_W, rowH, 'S')
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(hex(DESIGN.textOnLight))
    doc.text(wrapped1, col1X + pad, cursor.y + pad + 4)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(hex(DESIGN.textMuted))
    doc.text(wrapped2, col2X + pad, cursor.y + pad + 4)
    cursor.y += rowH
  }
}

export function exportPdf(rawSlides: Slide[]): Blob {
  const slides = prepareSlidesForRender(rawSlides)
  const doc = new jsPDF({ unit: 'pt', format: [PDF_W, PDF_H] })
  const cursor: PdfCursor = { y: PDF_CONTENT_TOP, page: 1, sectionTitle: slides[0] ? baseTitle(slides[0].title) : '' }
  drawPdfChrome(doc, cursor.sectionTitle)

  for (const slide of slides) {
    cursor.sectionTitle = baseTitle(slide.title)
    const layout = layoutFor(slide.title)
    const lines = slide.lines.length ? slide.lines : ['Nothing to show.']

    pdfSectionHeading(doc, cursor, slide)

    if (layout === 'table') {
      pdfDrawTable(doc, cursor, baseTitle(slide.title), lines)
    } else if (layout === 'profiles') {
      const items = lines.map((line) => {
        const { id, role, skills } = parseExpertLine(line)
        return { header: id ?? 'EXPERT', body: `${role}${skills ? ` — ${skills}` : ''}`, citation: null, metric: null }
      })
      pdfDrawCardGrid(doc, cursor, items)
    } else if (layout === 'cards') {
      const isPastWork = baseTitle(slide.title) === 'Proof: past work'
      const items = lines.map((line) => {
        const parsed = isPastWork ? parsePastWorkCard(line) : { ...parseTrailingCitation(line), header: null as string | null }
        const bodyText = sanitizeForPdf(parsed.body)
        const metric = splitLeadingMetric(bodyText)
        return {
          header: parsed.header ? sanitizeForPdf(parsed.header) : null,
          body: metric ? metric.caption : bodyText,
          citation: parsed.citation ? sanitizeForPdf(parsed.citation) : null,
          metric: metric ? { metric: metric.metric, caption: metric.caption } : null,
        }
      })
      pdfDrawCardGrid(doc, cursor, items)
    } else {
      pdfDrawBullets(doc, cursor, lines.map(sanitizeForPdf))
    }
  }

  // Page numbers need the final page count, which isn't known until every
  // section above has been laid out — so stamp "Page X of N" in one last
  // pass over the already-drawn pages rather than guessing it up front.
  const totalPages = doc.getNumberOfPages()
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(hex(DESIGN.textMuted))
    doc.text(`Page ${p} of ${totalPages}`, PDF_W - PDF_MARGIN, PDF_FOOTER_RULE_Y + 14, { align: 'right' })
  }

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
