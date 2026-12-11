import PptxGenJS from 'pptxgenjs'
import { jsPDF } from 'jspdf'
import type { PackRecord, ReviewDecision } from '../types'
import { MERKLE_LOGO_WHITE_SVG_BASE64, svgDataUri } from './brandAssets'

export type TemplateId = 'standard' | 'merkle' | 'dentsu'

export const TEMPLATES: { id: TemplateId; label: string; caption: string }[] = [
  { id: 'standard', label: 'Standard pitch starter', caption: 'Headstart default — cover, evidence cards, and a navy/indigo accent.' },
  { id: 'merkle', label: 'Merkle', caption: 'Navy title band with the Merkle wordmark, brand blue/red accents.' },
  { id: 'dentsu', label: 'Dentsu', caption: 'Dark title band in Dentsu brand orange.' },
]

// pptxgenjs can't import an arbitrary .pptx as a master, so instead of
// re-drawing a mock of the brand, we pulled the real theme colors and the
// wordmark straight out of the client's own uploaded template files
// (theme1.xml / media/*.svg) and apply them here. Colors: Merkle from
// Merkle_PPT_Template.pptx.pptx theme1.xml; Dentsu from
// "Dentsu's presentation template.pptx" theme1.xml.
interface TemplateStyle {
  titleColor: string
  titleBg: string | null
  accentColor: string
  fontFace: string | null
  bullet: boolean
  logoSvgBase64: string | null
}

export const TEMPLATE_STYLE: Record<TemplateId, TemplateStyle> = {
  standard: { titleColor: '19181A', titleBg: null, accentColor: '3D5AFE', fontFace: null, bullet: true, logoSvgBase64: null },
  merkle: {
    titleColor: 'FFFFFF',
    titleBg: '040E4B',
    accentColor: '0391F2',
    fontFace: 'Arial',
    bullet: true,
    logoSvgBase64: MERKLE_LOGO_WHITE_SVG_BASE64,
  },
  dentsu: {
    titleColor: 'FFFFFF',
    titleBg: '313131',
    accentColor: 'FF5023',
    fontFace: 'Halcom ExtraBold',
    bullet: true,
    logoSvgBase64: null,
  },
}

export interface ExportOptions {
  format: 'pptx' | 'pdf'
  template: TemplateId
  includeEvidenceAppendix: boolean
  includeGapsPage: boolean
  includeReviewerLog: boolean
}

export interface Slide {
  title: string
  lines: string[]
}

// Safety net independent of the agent's own formatting pass — if the agent
// call was skipped or failed, or simply handed back a slide with more than
// this many lines, split it rather than let pptxgenjs/jsPDF cram it in and
// either overflow the slide or shrink the font to fit.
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

// The formatting agent sometimes labels a slide " (1/2)" without ever
// producing the matching "(2/2)" — more confusing than no label at all.
// Re-derive the label from what's actually present instead of trusting the
// model's own count: group consecutive same-base-title slides and only keep
// a suffix when there's a real sibling to pair it with.
function fixSplitLabels(slides: Slide[]): Slide[] {
  const groups: { base: string; items: Slide[] }[] = []
  for (const slide of slides) {
    const m = slide.title.match(SPLIT_SUFFIX_RE)
    const base = m ? slide.title.slice(0, slide.title.length - m[0].length) : slide.title
    const last = groups[groups.length - 1]
    if (last && last.base === base) {
      last.items.push(slide)
    } else {
      groups.push({ base, items: [slide] })
    }
  }
  return groups.flatMap(({ base, items }) =>
    items.length === 1
      ? [{ ...items[0], title: base }]
      : items.map((item, i) => ({ ...item, title: `${base} (${i + 1}/${items.length})` })),
  )
}

function prepareSlidesForRender(rawSlides: Slide[]): Slide[] {
  return splitOvercrowdedSlides(fixSplitLabels(rawSlides))
}

// jsPDF's built-in standard fonts render via the WinAnsi (CP1252) encoding.
// jsPDF already has its own internal Unicode->CP1252 mapping that handles
// common punctuation fine (em/en dash, smart quotes, bullet, ellipsis —
// all render correctly despite being outside \x00-\xFF in a JS string). What
// it can't handle is anything truly outside CP1252 — arrows, checkmarks,
// stars — which doesn't just fail to render, it corrupts that whole line's
// width calculation and wrapping. Only replace those specific offenders;
// don't blanket-strip, or bullets/dashes/quotes break too.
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

export function buildSlides(record: PackRecord, opts: ExportOptions): Slide[] {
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

// --- Premium consulting-style visual design system, shared by every
// template — only the title/accent/logo colors below (TEMPLATE_STYLE) vary
// per brand; the slide layouts themselves (cover, evidence cards, expert
// profiles, tables) are the one rendering standard applied regardless of
// template choice. Presentation only — never touches the agent's content,
// grounding, or business logic upstream of this function.
const NEUTRAL = {
  offWhite: 'F4F1EA',
  cardLight: 'FFFFFF',
  cardBorder: 'E5E0D5',
  textOnLight: '19181A',
  textMuted: '6B7280',
  textOnDark: 'F4F1EA',
}

type SlideLayout = 'cover' | 'cards' | 'profiles' | 'table'

// Keyed by buildSlides()'s fixed titles (stripped of any " (n/m)" split
// suffix) — resolved by title text rather than threaded through the
// format_pitch_pack_for_export round-trip, since that agent call may reorder
// or split slides and isn't guaranteed to preserve an extra metadata field.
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

function baseTitle(title: string): string {
  return title.replace(SPLIT_SUFFIX_RE, '')
}

function layoutFor(title: string): SlideLayout | 'bullets' {
  return SLIDE_LAYOUT_BY_TITLE[baseTitle(title)] ?? 'bullets'
}

function sectionLabelFor(title: string): string {
  return SECTION_LABEL_BY_TITLE[baseTitle(title)] ?? ''
}

// Visual "card" capacity differs from the format tool's generic 6-bullet cap
// — a 2x2 profile grid or 3-wide card grid needs its own ceiling so the grid
// stays readable, independent of what the agent's own bullet limit allowed.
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

// --- Line parsers — each buildSlides() layout has a known plain-text shape,
// but the format_pitch_pack_for_export agent pass may reword punctuation
// while preserving the facts, so every parser falls back to showing the
// raw line untouched rather than throwing or dropping content.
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

// "Use large numerical highlights for existing metrics" — detect a leading
// number/percentage/dollar token without inventing or reformatting the
// underlying fact, so a line like "60+ AWS application migrations..." splits
// into a big "60+" highlight with the rest as caption text.
function splitLeadingMetric(text: string): { metric: string; caption: string } | null {
  const m = text.match(/^(\$?\d[\d,.]*\+?%?)\s+(.+)$/)
  if (!m || m[1].length > 7) return null
  return { metric: m[1], caption: m[2] }
}

// Dentsu's brand guide uses a dark cover/divider slide against clean
// white/off-white content slides, rather than repeating the dark band on
// every slide. Merkle keeps its navy title band on every slide. Standard has
// no brand navy of its own, so it falls back to a neutral dark cover too —
// every template gets a dark opening slide, just with its own accent color.
function coverBgFor(style: TemplateStyle): string {
  return style.titleBg ?? '19181A'
}

export async function exportPpt(rawSlides: Slide[], opts: ExportOptions): Promise<Blob> {
  const style = TEMPLATE_STYLE[opts.template]
  const slides = splitByLayoutCapacity(prepareSlidesForRender(rawSlides))
  const pptx = new PptxGenJS()
  pptx.layout = 'LAYOUT_16x9'
  const font = style.fontFace ? { fontFace: style.fontFace } : { fontFace: 'Arial' }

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

    s.addShape('rect', { x: 0, y: 0, w: '100%', h: '100%', fill: { color: isCover ? coverBgFor(style) : NEUTRAL.offWhite } })

    const titleColor = isCover ? NEUTRAL.textOnDark : style.titleColor

    if (isCover) {
      if (label) {
        s.addText(label, { x: 0.8, y: 1.9, w: 8.4, fontSize: 12, bold: true, color: style.accentColor, charSpacing: 2, ...font })
      }
      s.addText(slide.title, { x: 0.8, y: 2.2, w: 8.4, fontSize: 34, bold: true, color: titleColor, ...font })
      s.addText(
        lines.map((l) => ({ text: l, options: { breakLine: true, paraSpaceAfter: 8 } })),
        { x: 0.8, y: 3.1, w: 8.4, h: 2.0, fontSize: 15, color: NEUTRAL.textOnDark, valign: 'top', ...font },
      )
    } else {
      if (label) {
        s.addText(label, { x: CONTENT_X, y: 0.35, w: CONTENT_W, fontSize: 11, bold: true, color: style.accentColor, charSpacing: 2, ...font })
      }
      s.addText(slide.title, { x: CONTENT_X, y: 0.58, w: CONTENT_W, fontSize: 26, bold: true, color: titleColor, ...font })
      s.addShape('rect', { x: CONTENT_X, y: 1.08, w: 1.1, h: 0.04, fill: { color: style.accentColor } })

      if (style.logoSvgBase64) {
        s.addImage({ data: svgDataUri(style.logoSvgBase64), x: 8.1, y: 0.4, w: 1.3, h: 0.17 })
      }

      if (layout === 'table') {
        const baseT = baseTitle(slide.title)
        const rows: PptxGenJS.TableRow[] = [
          [
            { text: 'Item', options: { bold: true, color: 'FFFFFF', fill: { color: coverBgFor(style) } } },
            { text: 'Detail', options: { bold: true, color: 'FFFFFF', fill: { color: coverBgFor(style) } } },
          ],
          ...lines.map((line) => {
            const [col1, col2] = parseTableRow(baseT, line)
            return [
              { text: col1, options: { color: NEUTRAL.textOnLight, bold: true, fill: { color: NEUTRAL.cardLight } } },
              { text: col2, options: { color: NEUTRAL.textMuted, fill: { color: NEUTRAL.cardLight } } },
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
          border: { type: 'solid', color: NEUTRAL.cardBorder, pt: 0.5 },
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
          s.addShape('roundRect', { x, y, w: cardW, h: cardH, fill: { color: NEUTRAL.cardLight }, line: { color: NEUTRAL.cardBorder, width: 0.75 }, rectRadius: 0.08 })
          s.addText(id ?? 'EXPERT', { x: x + 0.25, y: y + 0.2, w: cardW - 0.5, fontSize: 10, bold: true, color: style.accentColor, charSpacing: 1, ...font })
          s.addText(role, { x: x + 0.25, y: y + 0.5, w: cardW - 0.5, h: cardH - 1.0, fontSize: 14, bold: true, color: NEUTRAL.textOnLight, valign: 'top', ...font })
          if (skills) {
            s.addText(skills, { x: x + 0.25, y: y + cardH - 0.55, w: cardW - 0.5, h: 0.5, fontSize: 10.5, color: NEUTRAL.textMuted, valign: 'top', ...font })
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
          s.addShape('roundRect', { x, y, w: cardW, h: cardH, fill: { color: NEUTRAL.cardLight }, line: { color: NEUTRAL.cardBorder, width: 0.75 }, rectRadius: 0.08 })
          s.addShape('rect', { x, y, w: cardW, h: 0.06, fill: { color: style.accentColor } })

          let bodyY = y + 0.22
          if (parsed.header) {
            s.addText(parsed.header, { x: x + 0.22, y: bodyY, w: cardW - 0.44, fontSize: 13, bold: true, color: NEUTRAL.textOnLight, ...font })
            bodyY += 0.42
          }
          const metric = splitLeadingMetric(parsed.body)
          if (metric) {
            s.addText(metric.metric, { x: x + 0.22, y: bodyY, w: cardW - 0.44, fontSize: 26, bold: true, color: NEUTRAL.textOnLight, ...font })
            s.addText(metric.caption, { x: x + 0.22, y: bodyY + 0.55, w: cardW - 0.44, h: cardH - (bodyY - y) - 0.75, fontSize: 11.5, color: NEUTRAL.textMuted, valign: 'top', ...font })
          } else {
            s.addText(parsed.body, { x: x + 0.22, y: bodyY, w: cardW - 0.44, h: cardH - (bodyY - y) - 0.5, fontSize: 12.5, color: NEUTRAL.textOnLight, valign: 'top', ...font })
          }
          if (parsed.citation) {
            s.addText(`Source: ${parsed.citation}`, { x: x + 0.22, y: y + cardH - 0.32, w: cardW - 0.44, h: 0.26, fontSize: 9, italic: true, color: NEUTRAL.textMuted, ...font })
          }
        })
      } else {
        // 'bullets' — the story outline keeps its section/sub-bullet
        // hierarchy inside one rounded card rather than being forced into a
        // grid, since it's a nested narrative, not a set of discrete items.
        s.addShape('roundRect', { x: CONTENT_X, y: CONTENT_Y, w: CONTENT_W, h: CONTENT_BOTTOM - CONTENT_Y, fill: { color: NEUTRAL.cardLight }, line: { color: NEUTRAL.cardBorder, width: 0.75 }, rectRadius: 0.06 })
        s.addText(
          lines.map((l) => {
            const isSub = l.startsWith('  - ')
            return {
              text: isSub ? l.slice(4) : l,
              options: {
                bullet: isSub ? { code: '2022' } : false,
                indentLevel: isSub ? 1 : 0,
                bold: !isSub,
                color: isSub ? NEUTRAL.textMuted : NEUTRAL.textOnLight,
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
      color: isCover ? NEUTRAL.textOnDark : NEUTRAL.textMuted,
      align: 'right',
      ...font,
    })
  })

  return (await pptx.write({ outputType: 'blob' })) as Blob
}

// Same widescreen canvas (inches) as exportPpt's LAYOUT_16x9, so the PDF is a
// page-for-page visual match of the PowerPoint rather than a differently
// shaped document with the same words.
const PDF_PAGE_W = 10
const PDF_PAGE_H = 5.625
const PDF_CONTENT_X = 0.6
const PDF_CONTENT_W = 8.8
const PDF_CONTENT_Y = 1.3
const PDF_CONTENT_BOTTOM = 5.15

function hex(h: string): string {
  return `#${h}`
}

export function exportPdf(rawSlides: Slide[], opts: ExportOptions): Blob {
  const style = TEMPLATE_STYLE[opts.template]
  const slides = splitByLayoutCapacity(prepareSlidesForRender(rawSlides))
  const doc = new jsPDF({ unit: 'in', format: [PDF_PAGE_W, PDF_PAGE_H] })

  slides.forEach((slide, idx) => {
    if (idx > 0) doc.addPage([PDF_PAGE_W, PDF_PAGE_H])
    const layout = layoutFor(slide.title)
    const isCover = layout === 'cover'
    const label = sectionLabelFor(slide.title)
    const lines = (slide.lines.length ? slide.lines : ['Nothing to show.']).map(sanitizeForPdf)

    doc.setFillColor(hex(isCover ? coverBgFor(style) : NEUTRAL.offWhite))
    doc.rect(0, 0, PDF_PAGE_W, PDF_PAGE_H, 'F')

    const titleColor = isCover ? hex(NEUTRAL.textOnDark) : hex(style.titleColor)

    if (isCover) {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(10)
      doc.setTextColor(hex(style.accentColor))
      if (label) doc.text(label, PDF_CONTENT_X + 0.2, 2.0)
      doc.setFontSize(28)
      doc.setTextColor(titleColor)
      doc.text(doc.splitTextToSize(sanitizeForPdf(slide.title), PDF_CONTENT_W - 0.4), PDF_CONTENT_X + 0.2, 2.35)
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(12)
      doc.setTextColor(hex(NEUTRAL.textOnDark))
      let y = 3.2
      for (const line of lines) {
        doc.text(line, PDF_CONTENT_X + 0.2, y)
        y += 0.3
      }
    } else {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(9)
      doc.setTextColor(hex(style.accentColor))
      if (label) doc.text(label, PDF_CONTENT_X, 0.4)
      doc.setFontSize(20)
      doc.setTextColor(titleColor)
      doc.text(slide.title, PDF_CONTENT_X, 0.65)
      doc.setFillColor(hex(style.accentColor))
      doc.rect(PDF_CONTENT_X, 1.05, 1.1, 0.03, 'F')

      if (layout === 'table') {
        drawPdfTable(doc, slide, lines, style)
      } else if (layout === 'profiles') {
        drawPdfProfileCards(doc, lines, style)
      } else if (layout === 'cards') {
        drawPdfCardGrid(doc, slide, lines, style)
      } else {
        drawPdfBulletsCard(doc, lines)
      }
    }

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(isCover ? hex(NEUTRAL.textOnDark) : hex(NEUTRAL.textMuted))
    doc.text(`${idx + 1} / ${slides.length}`, PDF_PAGE_W - 0.6, PDF_PAGE_H - 0.3, { align: 'right' })
  })

  return doc.output('blob')
}

function drawPdfTable(doc: jsPDF, slide: Slide, lines: string[], style: TemplateStyle): void {
  const baseT = baseTitle(slide.title)
  const col1X = PDF_CONTENT_X
  const col1W = 2.8
  const col2X = PDF_CONTENT_X + col1W + 0.1
  const col2W = PDF_CONTENT_W - col1W - 0.1
  let y = PDF_CONTENT_Y

  doc.setFillColor(hex(coverBgFor(style)))
  doc.rect(PDF_CONTENT_X, y, PDF_CONTENT_W, 0.3, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.setTextColor('#FFFFFF')
  doc.text('Item', col1X + 0.08, y + 0.21)
  doc.text('Detail', col2X + 0.08, y + 0.21)
  y += 0.3

  for (const rawLine of lines) {
    const [col1, col2] = parseTableRow(baseT, rawLine).map(sanitizeForPdf)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10)
    const wrapped1 = doc.splitTextToSize(col1, col1W - 0.16)
    const wrapped2 = doc.splitTextToSize(col2, col2W - 0.16)
    const rowH = Math.max(wrapped1.length, wrapped2.length, 1) * 0.16 + 0.1
    if (y + rowH > PDF_CONTENT_BOTTOM) {
      doc.addPage([PDF_PAGE_W, PDF_PAGE_H])
      doc.setFillColor(hex(NEUTRAL.offWhite))
      doc.rect(0, 0, PDF_PAGE_W, PDF_PAGE_H, 'F')
      y = PDF_CONTENT_Y
    }
    doc.setFillColor(hex(NEUTRAL.cardLight))
    doc.rect(PDF_CONTENT_X, y, PDF_CONTENT_W, rowH, 'F')
    doc.setDrawColor(hex(NEUTRAL.cardBorder))
    doc.setLineWidth(0.005)
    doc.rect(PDF_CONTENT_X, y, PDF_CONTENT_W, rowH, 'S')
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(hex(NEUTRAL.textOnLight))
    doc.text(wrapped1, col1X + 0.08, y + 0.14)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(hex(NEUTRAL.textMuted))
    doc.text(wrapped2, col2X + 0.08, y + 0.14)
    y += rowH
  }
}

function drawPdfProfileCards(doc: jsPDF, lines: string[], style: TemplateStyle): void {
  const cols = 2
  const gap = 0.25
  const rows = Math.ceil(lines.length / cols)
  const cardW = (PDF_CONTENT_W - gap * (cols - 1)) / cols
  const cardH = (PDF_CONTENT_BOTTOM - PDF_CONTENT_Y - gap * (rows - 1)) / rows

  lines.forEach((line, i) => {
    const { id, role, skills } = parseExpertLine(line)
    const col = i % cols
    const row = Math.floor(i / cols)
    const x = PDF_CONTENT_X + col * (cardW + gap)
    const y = PDF_CONTENT_Y + row * (cardH + gap)
    doc.setFillColor(hex(NEUTRAL.cardLight))
    doc.setDrawColor(hex(NEUTRAL.cardBorder))
    doc.setLineWidth(0.01)
    doc.roundedRect(x, y, cardW, cardH, 0.08, 0.08, 'FD')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.setTextColor(hex(style.accentColor))
    doc.text(id ?? 'EXPERT', x + 0.22, y + 0.3)
    doc.setFontSize(12)
    doc.setTextColor(hex(NEUTRAL.textOnLight))
    doc.text(doc.splitTextToSize(sanitizeForPdf(role), cardW - 0.44), x + 0.22, y + 0.55)
    if (skills) {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(9)
      doc.setTextColor(hex(NEUTRAL.textMuted))
      doc.text(doc.splitTextToSize(sanitizeForPdf(skills), cardW - 0.44), x + 0.22, y + cardH - 0.35)
    }
  })
}

function drawPdfCardGrid(doc: jsPDF, slide: Slide, lines: string[], style: TemplateStyle): void {
  const cols = Math.min(3, lines.length) || 1
  const gap = 0.22
  const rows = Math.ceil(lines.length / cols)
  const cardW = (PDF_CONTENT_W - gap * (cols - 1)) / cols
  const cardH = (PDF_CONTENT_BOTTOM - PDF_CONTENT_Y - gap * (rows - 1)) / rows
  const isPastWork = baseTitle(slide.title) === 'Proof: past work'

  lines.forEach((line, i) => {
    const parsed = isPastWork ? parsePastWorkCard(line) : { ...parseTrailingCitation(line), header: null as string | null }
    const col = i % cols
    const row = Math.floor(i / cols)
    const x = PDF_CONTENT_X + col * (cardW + gap)
    const y = PDF_CONTENT_Y + row * (cardH + gap)

    doc.setFillColor(hex(NEUTRAL.cardLight))
    doc.setDrawColor(hex(NEUTRAL.cardBorder))
    doc.setLineWidth(0.01)
    doc.roundedRect(x, y, cardW, cardH, 0.08, 0.08, 'FD')
    doc.setFillColor(hex(style.accentColor))
    doc.rect(x, y, cardW, 0.05, 'F')

    let bodyY = y + 0.35
    if (parsed.header) {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(10.5)
      doc.setTextColor(hex(NEUTRAL.textOnLight))
      doc.text(doc.splitTextToSize(sanitizeForPdf(parsed.header), cardW - 0.44), x + 0.22, bodyY)
      bodyY += 0.3
    }
    const bodyText = sanitizeForPdf(parsed.body)
    const metric = splitLeadingMetric(bodyText)
    if (metric) {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(20)
      doc.setTextColor(hex(NEUTRAL.textOnLight))
      doc.text(metric.metric, x + 0.22, bodyY + 0.1)
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(9)
      doc.setTextColor(hex(NEUTRAL.textMuted))
      doc.text(doc.splitTextToSize(metric.caption, cardW - 0.44), x + 0.22, bodyY + 0.4)
    } else {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(10)
      doc.setTextColor(hex(NEUTRAL.textOnLight))
      doc.text(doc.splitTextToSize(bodyText, cardW - 0.44), x + 0.22, bodyY)
    }
    if (parsed.citation) {
      doc.setFont('helvetica', 'italic')
      doc.setFontSize(7.5)
      doc.setTextColor(hex(NEUTRAL.textMuted))
      doc.text(`Source: ${sanitizeForPdf(parsed.citation)}`, x + 0.22, y + cardH - 0.16)
    }
  })
}

function drawPdfBulletsCard(doc: jsPDF, lines: string[]): void {
  doc.setFillColor(hex(NEUTRAL.cardLight))
  doc.setDrawColor(hex(NEUTRAL.cardBorder))
  doc.setLineWidth(0.01)
  doc.roundedRect(PDF_CONTENT_X, PDF_CONTENT_Y, PDF_CONTENT_W, PDF_CONTENT_BOTTOM - PDF_CONTENT_Y, 0.06, 0.06, 'FD')

  let y = PDF_CONTENT_Y + 0.3
  const innerX = PDF_CONTENT_X + 0.3
  const innerW = PDF_CONTENT_W - 0.6
  for (const rawLine of lines) {
    const isSub = rawLine.startsWith('  - ')
    const text = isSub ? rawLine.slice(4) : rawLine
    doc.setFont('helvetica', isSub ? 'normal' : 'bold')
    doc.setFontSize(isSub ? 10.5 : 12)
    doc.setTextColor(hex(isSub ? NEUTRAL.textMuted : NEUTRAL.textOnLight))
    const prefix = isSub ? '•  ' : ''
    const wrapped = doc.splitTextToSize(`${prefix}${text}`, innerW - (isSub ? 0.2 : 0))
    if (y + wrapped.length * 0.17 > PDF_CONTENT_BOTTOM - 0.15) break
    doc.text(wrapped, innerX + (isSub ? 0.2 : 0), y)
    y += wrapped.length * 0.17 + (isSub ? 0.08 : 0.12)
  }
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
