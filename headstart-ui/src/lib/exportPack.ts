import PptxGenJS from 'pptxgenjs'
import { jsPDF } from 'jspdf'
import type { PackRecord, ReviewDecision } from '../types'
import { MERKLE_LOGO_WHITE_SVG_BASE64, svgDataUri } from './brandAssets'

export type TemplateId = 'standard' | 'merkle' | 'dentsu'

export const TEMPLATES: { id: TemplateId; label: string; caption: string }[] = [
  { id: 'standard', label: 'Standard pitch starter', caption: 'Headstart default — title + bulleted detail on every slide.' },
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

// Dentsu's brand guide uses a dark cover/divider slide against clean
// white/off-white content slides, rather than repeating the dark band on
// every slide — so only the first ("cover") slide gets the full-dark
// treatment for Dentsu. Merkle keeps its navy title band on every slide.
function slideIsDarkCover(opts: ExportOptions, slideIdx: number): boolean {
  return opts.template === 'dentsu' && slideIdx === 0
}

export async function exportPpt(rawSlides: Slide[], opts: ExportOptions): Promise<Blob> {
  const style = TEMPLATE_STYLE[opts.template]
  const slides = prepareSlidesForRender(rawSlides)
  const pptx = new PptxGenJS()
  const brandFont = style.fontFace ? { fontFace: style.fontFace } : {}

  slides.forEach((slide, idx) => {
    const s = pptx.addSlide()
    const darkCover = slideIsDarkCover(opts, idx)
    const hasBand = Boolean(style.titleBg) && !darkCover
    const titleColor = darkCover || hasBand ? 'FFFFFF' : style.titleColor

    if (darkCover) {
      s.addShape('rect', { x: 0, y: 0, w: '100%', h: '100%', fill: { color: style.titleBg ?? '313131' } })
    } else if (hasBand) {
      s.addShape('rect', { x: 0, y: 0, w: '100%', h: 1.0, fill: { color: style.titleBg! } })
    }

    s.addText(slide.title, {
      x: 0.6,
      y: darkCover ? 2.4 : 0.35,
      w: 8.8,
      fontSize: darkCover ? 34 : 26,
      bold: true,
      color: titleColor,
      ...brandFont,
    })

    if (style.logoSvgBase64 && !darkCover) {
      // SVG rasterization for the pptx preview image only runs in the
      // browser (pptxgenjs explicitly disables it under Node), so this only
      // renders correctly when exported from the running app, not from a
      // Node-based test harness.
      s.addImage({ data: svgDataUri(style.logoSvgBase64), x: 8.3, y: 0.38, w: 1.4, h: 0.18 })
    }

    if (!darkCover) {
      s.addShape('rect', { x: 0.6, y: hasBand ? 1.12 : 1.0, w: 1.2, h: 0.045, fill: { color: style.accentColor } })
    }

    const lines = slide.lines.length ? slide.lines : ['Nothing to show.']
    if (!darkCover) {
      s.addText(
        lines.map((l) => ({
          text: l,
          options: { bullet: style.bullet, breakLine: true, paraSpaceAfter: 10 },
        })),
        {
          x: 0.6,
          y: hasBand ? 1.45 : 1.35,
          w: 8.8,
          h: 4.8,
          fontSize: 16,
          lineSpacingMultiple: 1.25,
          color: '19181A',
          valign: 'top',
          ...brandFont,
        },
      )
    }

    // Footer: page number, consistent across templates.
    s.addText(`${idx + 1} / ${slides.length}`, {
      x: 9.0,
      y: 5.35,
      w: 0.9,
      h: 0.3,
      fontSize: 9,
      color: darkCover ? 'FFFFFF' : '8888A1',
      align: 'right',
      ...brandFont,
    })
  })

  return (await pptx.write({ outputType: 'blob' })) as Blob
}

export function exportPdf(rawSlides: Slide[], opts: ExportOptions): Blob {
  const style = TEMPLATE_STYLE[opts.template]
  const slides = prepareSlidesForRender(rawSlides)
  const doc = new jsPDF()
  const pageW = 210
  const pageH = 297
  const marginX = 18

  slides.forEach((slide, idx) => {
    if (idx > 0) doc.addPage()
    const darkCover = slideIsDarkCover(opts, idx)
    const hasBand = Boolean(style.titleBg) && !darkCover

    if (darkCover) {
      doc.setFillColor(`#${style.titleBg ?? '313131'}`)
      doc.rect(0, 0, pageW, pageH, 'F')
    } else if (hasBand) {
      doc.setFillColor(`#${style.titleBg}`)
      doc.rect(0, 0, pageW, 26, 'F')
    }

    doc.setFont('helvetica', 'bold')
    doc.setTextColor(darkCover || hasBand ? '#FFFFFF' : '#19181A')
    doc.setFontSize(darkCover ? 28 : 20)
    const titleY = darkCover ? pageH / 2 : 17
    doc.text(doc.splitTextToSize(sanitizeForPdf(slide.title), pageW - marginX * 2), marginX, titleY)

    if (!darkCover) {
      doc.setFillColor(`#${style.accentColor}`)
      doc.rect(marginX, hasBand ? 30 : 24, 22, 1.2, 'F')

      doc.setFont('helvetica', 'normal')
      doc.setTextColor('#19181A')
      doc.setFontSize(12)
      let y = hasBand ? 40 : 34
      const lines = slide.lines.length ? slide.lines : ['Nothing to show.']
      for (const rawLine of lines) {
        const line = sanitizeForPdf(rawLine)
        const prefix = style.bullet ? '•  ' : ''
        const wrapped = doc.splitTextToSize(`${prefix}${line}`, pageW - marginX * 2 - 4)
        doc.text(wrapped, marginX + 2, y)
        y += wrapped.length * 6.5 + 4
        if (y > pageH - 20) {
          doc.addPage()
          y = 24
        }
      }
    }

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.setTextColor(darkCover ? '#FFFFFF' : '#8888A1')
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
