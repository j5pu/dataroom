// Subir, ver, descargar, sustituir y borrar documentos.
import { env } from 'cloudflare:test'
import { describe, expect, it } from 'vitest'
import { ADMIN, createOp, docIdByFilename, form, grant, login, makePdf, pageCount, req, upload } from './helpers'

async function base() {
  const admin = await login(ADMIN)
  const op = await createOp(admin, 'Ficheros')
  await grant(admin, op, 'inv@example.com')
  return { admin, op, inv: await login('inv@example.com') }
}

describe('documentos', () => {
  it('subir un PDF lo guarda una vez en KV y aparece para el inversor', async () => {
    const { admin, op, inv } = await base()
    const r = await upload(admin, `/admin/o/${op}/docs`, await makePdf(4), { filename: 'Presentación.pdf', folder: 'Presentaciones' })
    expect(r.status).toBe(200)
    const id = await docIdByFilename('Presentación.pdf')
    expect((await env.FILES.list({ prefix: `${op}/` })).keys.map((k) => k.name)).toEqual([`${op}/${id}`])
    const html = await (await req(`/o/${op}`, { cookie: inv })).text()
    expect(html).toContain('Presentaciones')
    expect(html).toContain('Presentación') // título por defecto: nombre sin extensión
  })

  it('descargar un PDF lo devuelve marcado, con las mismas páginas y sin caché', async () => {
    const { admin, op, inv } = await base()
    const original = await makePdf(5)
    await upload(admin, `/admin/o/${op}/docs`, original, { filename: 'd.pdf' })
    const r = await req(`/f/${await docIdByFilename('d.pdf')}`, { cookie: inv })
    expect(r.status).toBe(200)
    expect(r.headers.get('content-type')).toBe('application/pdf')
    expect(r.headers.get('content-disposition')).toMatch(/^attachment; filename="d.pdf"/)
    expect(r.headers.get('cache-control')).toBe('private, no-store')
    const bytes = new Uint8Array(await r.arrayBuffer())
    expect(await pageCount(bytes)).toBe(5)
    expect(bytes.byteLength).not.toBe(original.byteLength)
  })

  it('Ver abre el PDF en el navegador (inline)', async () => {
    const { admin, op, inv } = await base()
    await upload(admin, `/admin/o/${op}/docs`, await makePdf(), { filename: 'v.pdf' })
    const r = await req(`/f/${await docIdByFilename('v.pdf')}?inline=1`, { cookie: inv })
    expect(r.headers.get('content-disposition')).toMatch(/^inline;/)
  })

  it('un fichero que no es PDF se descarga idéntico y nunca inline', async () => {
    const { admin, op, inv } = await base()
    const bytes = new TextEncoder().encode('col1,col2\n1,2\n')
    await upload(admin, `/admin/o/${op}/docs`, bytes, { filename: 'datos.csv' }, 'text/csv')
    const r = await req(`/f/${await docIdByFilename('datos.csv')}?inline=1`, { cookie: inv })
    expect(r.headers.get('content-type')).toBe('text/csv')
    expect(r.headers.get('content-disposition')).toMatch(/^attachment;/)
    expect(new Uint8Array(await r.arrayBuffer())).toEqual(bytes)
  })

  it('el nombre con acentos se descarga bien (filename*)', async () => {
    const { admin, op, inv } = await base()
    await upload(admin, `/admin/o/${op}/docs`, await makePdf(), { filename: 'Ronda señal €.pdf' })
    const r = await req(`/f/${await docIdByFilename('Ronda señal €.pdf')}`, { cookie: inv })
    expect(r.headers.get('content-disposition')).toContain("filename*=UTF-8''Ronda%20se%C3%B1al%20%E2%82%AC.pdf")
  })

  it('sustituir escribe en la misma clave: todos ven el nuevo y no quedan copias', async () => {
    const { admin, op, inv } = await base()
    await upload(admin, `/admin/o/${op}/docs`, await makePdf(2), { filename: 'v1.pdf' })
    const id = await docIdByFilename('v1.pdf')
    const r = await upload(admin, `/admin/docs/${id}/content`, await makePdf(7), { filename: 'v2.pdf', title: 'Doc', folder: 'F' })
    expect(r.status).toBe(200)
    expect((await env.FILES.list({ prefix: `${op}/` })).keys).toHaveLength(1)
    expect(await pageCount(await (await req(`/f/${id}`, { cookie: inv })).arrayBuffer())).toBe(7)
    const doc = await env.DB.prepare('SELECT title, folder, filename FROM documents WHERE id = ?').bind(id).first()
    expect(doc).toEqual({ title: 'Doc', folder: 'F', filename: 'v2.pdf' })
  })

  it('editar título y carpeta sin cambiar el fichero', async () => {
    const { admin, op } = await base()
    await upload(admin, `/admin/o/${op}/docs`, await makePdf(), { filename: 'e.pdf' })
    const id = await docIdByFilename('e.pdf')
    await req(`/admin/docs/${id}`, form({ title: 'Nuevo título', folder: 'Legal' }, admin))
    const doc = await env.DB.prepare('SELECT title, folder FROM documents WHERE id = ?').bind(id).first()
    expect(doc).toEqual({ title: 'Nuevo título', folder: 'Legal' })
  })

  it('borrar quita la ficha y el fichero de KV', async () => {
    const { admin, op, inv } = await base()
    await upload(admin, `/admin/o/${op}/docs`, await makePdf(), { filename: 'b.pdf' })
    const id = await docIdByFilename('b.pdf')
    await req(`/admin/docs/${id}/delete`, { method: 'POST', cookie: admin })
    expect((await env.FILES.list({ prefix: `${op}/` })).keys).toHaveLength(0)
    expect((await req(`/f/${id}`, { cookie: inv })).status).toBe(404)
  })

  it('rechaza ficheros de más de 25 MiB', async () => {
    const { admin, op } = await base()
    const r = await upload(admin, `/admin/o/${op}/docs`, new Uint8Array(25 * 1024 * 1024 + 1), { filename: 'grande.bin' }, 'application/octet-stream')
    expect(r.status).toBe(413)
    expect((await env.FILES.list()).keys).toHaveLength(0)
  })

  it('rechaza subidas sin nombre o a una operación que no existe', async () => {
    const { admin, op } = await base()
    expect((await upload(admin, `/admin/o/${op}/docs`, await makePdf(), {})).status).toBe(400)
    expect((await upload(admin, '/admin/o/no-existe/docs', await makePdf(), { filename: 'x.pdf' })).status).toBe(404)
  })

  it('un PDF que no se puede marcar no se sirve nunca sin marca', async () => {
    const { admin, op, inv } = await base()
    await upload(admin, `/admin/o/${op}/docs`, new TextEncoder().encode('esto no es un pdf'), { filename: 'roto.pdf' })
    const id = await docIdByFilename('roto.pdf')
    const r = await req(`/f/${id}`, { cookie: inv })
    expect(r.status).toBe(500)
    expect(r.headers.get('content-type')).toContain('text/html')
    const e = await env.DB.prepare("SELECT COUNT(*) n FROM events WHERE action = 'watermark_error' AND document_id = ?").bind(id).first<{ n: number }>()
    expect(e?.n).toBe(1)
  })

  it('cada vista y descarga queda en el registro con el email', async () => {
    const { admin, op, inv } = await base()
    await upload(admin, `/admin/o/${op}/docs`, await makePdf(), { filename: 'r.pdf' })
    const id = await docIdByFilename('r.pdf')
    await req(`/f/${id}`, { cookie: inv })
    await req(`/f/${id}?inline=1`, { cookie: inv })
    const rows = (await env.DB.prepare("SELECT action FROM events WHERE email = 'inv@example.com' AND document_id = ? ORDER BY id").bind(id).all<{ action: string }>()).results
    expect(rows.map((r) => r.action)).toEqual(['download', 'view'])
  })
})
