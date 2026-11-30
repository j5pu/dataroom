import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib'

// Marca de agua por inversor, aplicada al servir el fichero. En R2 solo hay una copia, sin marcar.
export async function watermarkPdf(bytes: ArrayBuffer, text: string): Promise<Uint8Array> {
  const safe = text.replace(/[^\x20-\x7e]/g, '?') // Helvetica estándar: solo WinAnsi
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false })
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  for (const page of pdf.getPages()) {
    const { width, height } = page.getSize()
    const size = Math.min(width, height) / 24
    const tw = font.widthOfTextAtSize(safe, size)
    const a = Math.atan2(height, width)
    const x = width / 2 - (tw / 2) * Math.cos(a) + (size / 2) * Math.sin(a)
    const y = height / 2 - (tw / 2) * Math.sin(a) - (size / 2) * Math.cos(a)
    page.drawText(safe, { x, y, size, font, color: rgb(0.5, 0.5, 0.5), opacity: 0.2, rotate: degrees((a * 180) / Math.PI) })
    page.drawText(safe, { x: 12, y: 8, size: 7, font, color: rgb(0.45, 0.45, 0.45), opacity: 0.7 })
  }
  return pdf.save({ useObjectStreams: true })
}
