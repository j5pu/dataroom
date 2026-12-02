import { expect, type APIRequestContext, type Page } from '@playwright/test'
import { PDFDocument, StandardFonts } from 'pdf-lib'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'

export const ADMIN = 'admin@example.com'
export const ADMIN_STATE = 'e2e/.auth/admin.json'
export const uid = () => Math.random().toString(36).slice(2, 8)

/** Enlace del último correo enviado a ese email (buzón falso del entorno de pruebas). */
export async function outboxLink(request: APIRequestContext, email: string): Promise<string> {
  let body = ''
  await expect
    .poll(async () => {
      const r = await request.get(`/__test/outbox/${encodeURIComponent(email)}`)
      body = r.ok() ? await r.text() : ''
      return body
    })
    .not.toBe('')
  const m = JSON.parse(body).text.match(/https?:\/\/\S+\/auth\?t=[\w-]+/)
  return new URL(m[0]).pathname + new URL(m[0]).search
}

/** Entra como lo haría una persona: escribe el email, abre el enlace del correo y pulsa Entrar. */
export async function loginUI(page: Page, email: string): Promise<void> {
  await page.goto('/')
  await page.getByLabel('Email').fill(email)
  await page.getByRole('button', { name: 'Enviar enlace' }).click()
  await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible()
  await page.goto(await outboxLink(page.request, email))
  await page.getByRole('button', { name: 'Entrar' }).click()
}

export async function makePdf(pages = 3, label = 'PDF de prueba'): Promise<Buffer> {
  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  for (let i = 0; i < pages; i++) pdf.addPage([960, 540]).drawText(`${label} ${i + 1}`, { x: 40, y: 480, size: 24, font })
  return Buffer.from(await pdf.save())
}

export async function pdfInfo(bytes: Buffer): Promise<{ pages: number; text: string }> {
  const doc = await getDocument({ data: new Uint8Array(bytes), standardFontDataUrl: 'node_modules/pdfjs-dist/standard_fonts/' }).promise
  let text = ''
  for (let i = 1; i <= doc.numPages; i++) {
    const c = await (await doc.getPage(i)).getTextContent()
    text += c.items.map((it) => ('str' in it ? it.str : '')).join(' ') + '\n'
  }
  return { pages: doc.numPages, text }
}

/** Prepara datos por la API con la sesión de admin (más rápido que por la UI cuando no es lo que se prueba). */
export async function adminApi(request: APIRequestContext) {
  return {
    async createOp(name: string): Promise<string> {
      const r = await request.post('/admin/ops', { form: { name }, maxRedirects: 0 })
      return (r.headers()['location'] ?? '').split('/admin/o/')[1]
    },
    async upload(op: string, filename: string, data: Buffer, folder = '', type = 'application/pdf') {
      const r = await request.put(`/admin/o/${op}/docs?${new URLSearchParams({ filename, folder })}`, { data, headers: { 'Content-Type': type } })
      expect(r.ok()).toBeTruthy()
    },
    async grant(op: string, email: string, name = '', firm = '') {
      await request.post(`/admin/o/${op}/grants`, { form: { email, name, firm }, maxRedirects: 0 })
    },
  }
}
