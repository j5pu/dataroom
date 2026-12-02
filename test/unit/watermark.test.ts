// Marca de agua: se lee el texto del PDF resultante con pdfjs, como lo vería un lector de PDF.
import { PDFDocument, StandardFonts } from 'pdf-lib'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { describe, expect, it } from 'vitest'
import { watermarkPdf } from '../../src/watermark'

async function makePdf(sizes: [number, number][]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  for (const s of sizes) pdf.addPage(s).drawText('Contenido', { x: 20, y: 20, size: 12, font })
  return pdf.save()
}

async function pageTexts(bytes: Uint8Array): Promise<string[]> {
  const doc = await getDocument({ data: bytes.slice(), useSystemFonts: false, standardFontDataUrl: 'node_modules/pdfjs-dist/standard_fonts/' }).promise
  const out: string[] = []
  for (let i = 1; i <= doc.numPages; i++) {
    const c = await (await doc.getPage(i)).getTextContent()
    out.push(c.items.map((it) => ('str' in it ? it.str : '')).join(' '))
  }
  return out
}

describe('watermarkPdf', () => {
  const stamp = 'inversor@example.com | 2026-12-02 10:00 UTC | Confidencial'

  it('marca todas las páginas (diagonal y pie) y conserva el número de páginas', async () => {
    const out = await watermarkPdf((await makePdf([[960, 540], [595, 842], [842, 595]])).buffer as ArrayBuffer, stamp)
    const texts = await pageTexts(out)
    expect(texts).toHaveLength(3)
    for (const t of texts) {
      expect(t.split(stamp).length - 1).toBe(2)
      expect(t).toContain('Contenido')
    }
  })

  it('sustituye los caracteres que la fuente estándar no admite', async () => {
    const out = await watermarkPdf((await makePdf([[600, 400]])).buffer as ArrayBuffer, 'josé@ejemplo.com')
    expect((await pageTexts(out))[0]).toContain('jos?@ejemplo.com')
  })

  it('falla con algo que no es un PDF (y la app entonces no lo sirve)', async () => {
    await expect(watermarkPdf(new TextEncoder().encode('no es pdf').buffer as ArrayBuffer, stamp)).rejects.toThrow()
  })
})
