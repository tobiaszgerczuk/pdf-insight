import type { PDFDocumentProxy } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

export const MAX_FILE_BYTES = 10 * 1024 * 1024
/** A document with fewer characters than this is treated as a scan without a text layer. */
export const MIN_TEXT_CHARS = 50

export class PdfError extends Error {}

export function validateFile(file: File): void {
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
  if (!isPdf) throw new PdfError('Dozwolone są tylko pliki PDF.')
  if (file.size === 0) throw new PdfError('Plik jest pusty.')
  if (file.size > MAX_FILE_BYTES)
    throw new PdfError('Plik jest za duży. Maksymalny rozmiar to 10 MB.')
}

interface TextPiece {
  str: string
  hasEOL: boolean
  width: number
  height: number
  transform: number[]
}

/**
 * Joins pdf.js text items. Fonts with diacritics are often split into several items inside one
 * word, so a space is added only when there is a real horizontal gap or a new line.
 */
export function joinItems(items: readonly unknown[]): string {
  let out = ''
  let prev: TextPiece | null = null
  for (const raw of items) {
    if (typeof raw !== 'object' || raw === null || !('str' in raw)) continue
    const item = raw as TextPiece
    const x = item.transform[4] ?? 0
    const y = item.transform[5] ?? 0
    if (prev && item.str !== '') {
      const prevEnd = (prev.transform[4] ?? 0) + prev.width
      const sameLine = Math.abs(y - (prev.transform[5] ?? 0)) < Math.max(prev.height, 1) * 0.5
      const gap = x - prevEnd
      if (!sameLine) out += out.endsWith('\n') ? '' : '\n'
      else if (gap > Math.max(item.height, 1) * 0.15 && !out.endsWith(' ')) out += ' '
    }
    out += item.str
    if (item.hasEOL && !out.endsWith('\n')) out += '\n'
    if (item.str !== '') prev = item
  }
  return out
    .replace(/[ \t]+\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
}

export interface ExtractedPdf {
  pages: number
  text: string
}

export async function extractText(
  file: File,
  onProgress?: (page: number, total: number) => void,
): Promise<ExtractedPdf> {
  validateFile(file)
  // pdf.js is large, so it is loaded only when a file is actually analysed.
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
  const data = new Uint8Array(await file.arrayBuffer())
  if (String.fromCharCode(...data.slice(0, 5)) !== '%PDF-') {
    throw new PdfError('Ten plik nie wygląda na prawidłowy dokument PDF.')
  }

  const task = pdfjs.getDocument({ data })
  let doc: PDFDocumentProxy
  try {
    doc = await task.promise
  } catch (error) {
    if (error instanceof Error && error.name === 'PasswordException') {
      throw new PdfError('Plik jest zabezpieczony hasłem.')
    }
    throw new PdfError('Nie udało się otworzyć pliku PDF. Może być uszkodzony.')
  }

  try {
    const pages: string[] = []
    for (let number = 1; number <= doc.numPages; number++) {
      onProgress?.(number, doc.numPages)
      const page = await doc.getPage(number)
      const content = await page.getTextContent()
      pages.push(joinItems(content.items))
    }
    const text = pages.filter(Boolean).join('\n\n')
    if (text.replace(/\s/g, '').length < MIN_TEXT_CHARS) {
      throw new PdfError(
        'W tym PDF nie znaleziono warstwy tekstowej (to prawdopodobnie skan). Obsługa OCR nie jest dostępna.',
      )
    }
    return { pages: doc.numPages, text }
  } finally {
    await task.destroy()
  }
}
