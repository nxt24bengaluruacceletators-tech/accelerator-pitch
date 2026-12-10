import JSZip from 'jszip'

/** Minimal client-side .docx text extraction (paragraph text only, no table
 * structure) — good enough for a browser upload; the backend's own ingestion
 * does the careful structural extraction for the evidence library itself. */
async function extractDocx(file: File): Promise<string> {
  const zip = await JSZip.loadAsync(file)
  const xmlFile = zip.file('word/document.xml')
  if (!xmlFile) throw new Error('Not a valid .docx file')
  const xml = await xmlFile.async('string')
  return xml
    .replace(/<w:p[ >]/g, '\n<w:p>')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n')
}

export async function extractTextFromFile(file: File): Promise<string> {
  if (file.name.toLowerCase().endsWith('.docx')) {
    return extractDocx(file)
  }
  return file.text()
}
