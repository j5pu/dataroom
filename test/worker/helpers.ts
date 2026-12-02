import { SELF, env } from 'cloudflare:test'
import { PDFDocument, StandardFonts } from 'pdf-lib'

export const BASE = 'http://localhost:8787'
export const ADMIN = 'admin@example.com'

type Init = RequestInit & { cookie?: string }

export function req(path: string, init: Init = {}): Promise<Response> {
  const { cookie, headers, ...rest } = init
  const h = new Headers(headers)
  if (cookie) h.set('Cookie', `dr_session=${cookie}`)
  return SELF.fetch(BASE + path, { redirect: 'manual', ...rest, headers: h })
}

export function form(data: Record<string, string>, cookie?: string, extra: Record<string, string> = {}): Init {
  return {
    method: 'POST',
    body: new URLSearchParams(data).toString(),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...extra },
    cookie,
  }
}

export async function lastMail(email: string): Promise<{ to: string; from: string; subject: string; text: string } | null> {
  const raw = await env.TEST_OUTBOX.get(`mail:${email}`)
  return raw ? JSON.parse(raw) : null
}

export function tokenFrom(text: string): string {
  const m = text.match(/\/auth\?t=([\w-]+)/)
  if (!m) throw new Error('El correo no trae enlace')
  return m[1]
}

export function cookieFrom(res: Response): string {
  const m = (res.headers.get('set-cookie') ?? '').match(/dr_session=([^;]+)/)
  if (!m) throw new Error('No hay cookie de sesión')
  return m[1]
}

/** Entra por el flujo real: pide el enlace, lo lee del buzón falso y lo usa. Devuelve la cookie de sesión. */
export async function login(email: string): Promise<string> {
  await env.TEST_OUTBOX.delete(`mail:${email}`)
  const r1 = await req('/login', form({ email }))
  if (r1.status !== 200) throw new Error(`login ${r1.status}`)
  const mail = await lastMail(email)
  if (!mail) throw new Error(`No llegó correo a ${email}`)
  const r2 = await req('/auth', form({ t: tokenFrom(mail.text) }))
  if (r2.status !== 302) throw new Error(`auth ${r2.status}`)
  return cookieFrom(r2)
}

export async function createOp(admin: string, name: string): Promise<string> {
  const r = await req('/admin/ops', form({ name }, admin))
  const loc = r.headers.get('location') ?? ''
  return loc.split('/admin/o/')[1]
}

export async function grant(admin: string, op: string, email: string, name = '', firm = ''): Promise<void> {
  await req(`/admin/o/${op}/grants`, form({ email, name, firm }, admin))
}

export async function investorId(email: string): Promise<string> {
  const r = await env.DB.prepare('SELECT id FROM investors WHERE email = ?').bind(email).first<{ id: string }>()
  return r!.id
}

export function upload(admin: string, path: string, bytes: Uint8Array, params: Record<string, string>, type = 'application/pdf') {
  return req(`${path}?${new URLSearchParams(params)}`, {
    method: 'PUT',
    body: bytes,
    headers: { 'Content-Type': type, 'Content-Length': String(bytes.byteLength) },
    cookie: admin,
  })
}

export async function docIdByFilename(filename: string): Promise<string> {
  const r = await env.DB.prepare('SELECT id FROM documents WHERE filename = ?').bind(filename).first<{ id: string }>()
  return r!.id
}

/** PDF de prueba generado al vuelo (sin contenido real). */
export async function makePdf(pages = 3, label = 'PDF de prueba'): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  for (let i = 0; i < pages; i++) pdf.addPage([960, 540]).drawText(`${label} ${i + 1}`, { x: 40, y: 480, size: 24, font })
  return pdf.save()
}

export async function pageCount(bytes: ArrayBuffer | Uint8Array): Promise<number> {
  return (await PDFDocument.load(bytes)).getPageCount()
}
