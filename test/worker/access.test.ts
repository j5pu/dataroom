// Permisos: quién ve qué.
import { env } from 'cloudflare:test'
import { describe, expect, it } from 'vitest'
import { ADMIN, createOp, docIdByFilename, form, grant, investorId, login, makePdf, req, upload } from './helpers'

async function escenario() {
  const admin = await login(ADMIN)
  const opA = await createOp(admin, 'Operación A')
  const opB = await createOp(admin, 'Operación B')
  await upload(admin, `/admin/o/${opA}/docs`, await makePdf(), { filename: 'a.pdf' })
  await upload(admin, `/admin/o/${opB}/docs`, await makePdf(), { filename: 'b.pdf' })
  return { admin, opA, opB, docA: await docIdByFilename('a.pdf'), docB: await docIdByFilename('b.pdf') }
}

describe('acceso por operación', () => {
  it('crear operación genera un id legible a partir del nombre', async () => {
    const admin = await login(ADMIN)
    expect(await createOp(admin, 'LANBU - Seed ñ')).toBe('lanbu-seed-n')
  })

  it('un inversor con acceso a una operación va directo a ella', async () => {
    const { admin, opA } = await escenario()
    await grant(admin, opA, 'inv@example.com')
    const inv = await login('inv@example.com')
    const r = await req('/', { cookie: inv })
    expect(r.status).toBe(302)
    expect(r.headers.get('location')).toBe(`/o/${opA}`)
    expect((await req(`/o/${opA}`, { cookie: inv })).status).toBe(200)
  })

  it('con dos operaciones ve la lista de ambas', async () => {
    const { admin, opA, opB } = await escenario()
    await grant(admin, opA, 'inv@example.com')
    await grant(admin, opB, 'inv@example.com')
    const html = await (await req('/', { cookie: await login('inv@example.com') })).text()
    expect(html).toContain(`/o/${opA}`)
    expect(html).toContain(`/o/${opB}`)
  })

  it('no ve ni descarga nada de otra operación', async () => {
    const { admin, opA, opB, docB } = await escenario()
    await grant(admin, opA, 'inv@example.com')
    const inv = await login('inv@example.com')
    expect((await req(`/o/${opB}`, { cookie: inv })).status).toBe(403)
    expect((await req(`/f/${docB}`, { cookie: inv })).status).toBe(403)
  })

  it('un inversor nunca entra en /admin ni puede subir ni dar accesos', async () => {
    const { admin, opA, docA } = await escenario()
    await grant(admin, opA, 'inv@example.com')
    const inv = await login('inv@example.com')
    expect((await req('/admin', { cookie: inv })).status).toBe(302)
    expect((await upload(inv, `/admin/o/${opA}/docs`, await makePdf(), { filename: 'x.pdf' })).status).toBe(302)
    expect((await req(`/admin/o/${opA}/grants`, form({ email: 'otro@example.com' }, inv))).status).toBe(302)
    expect((await req(`/admin/docs/${docA}/delete`, { method: 'POST', cookie: inv })).status).toBe(302)
    const n = await env.DB.prepare('SELECT COUNT(*) n FROM documents').first<{ n: number }>()
    expect(n?.n).toBe(2)
  })

  it('sin sesión no se ve nada', async () => {
    const { opA, docA } = await escenario()
    expect((await req(`/o/${opA}`)).status).toBe(302)
    expect((await req(`/f/${docA}`)).status).toBe(302)
    expect((await req('/admin')).status).toBe(302)
  })

  it('revocar quita el acceso al momento y cierra la sesión si no le queda ninguna operación', async () => {
    const { admin, opA, docA } = await escenario()
    await grant(admin, opA, 'inv@example.com')
    const inv = await login('inv@example.com')
    expect((await req(`/f/${docA}`, { cookie: inv })).status).toBe(200)
    await req(`/admin/o/${opA}/grants/${await investorId('inv@example.com')}/revoke`, { method: 'POST', cookie: admin })
    expect((await req(`/f/${docA}`, { cookie: inv })).status).toBe(302)
    const s = await env.DB.prepare("SELECT COUNT(*) n FROM sessions WHERE email = 'inv@example.com'").first<{ n: number }>()
    expect(s?.n).toBe(0)
  })

  it('revocar una operación no le quita las demás', async () => {
    const { admin, opA, opB, docB } = await escenario()
    await grant(admin, opA, 'inv@example.com')
    await grant(admin, opB, 'inv@example.com')
    const inv = await login('inv@example.com')
    await req(`/admin/o/${opA}/grants/${await investorId('inv@example.com')}/revoke`, { method: 'POST', cookie: admin })
    expect((await req(`/o/${opA}`, { cookie: inv })).status).toBe(403)
    expect((await req(`/f/${docB}`, { cookie: inv })).status).toBe(200)
  })

  it('dar acceso dos veces no duplica y actualiza nombre y firma', async () => {
    const { admin, opA } = await escenario()
    await grant(admin, opA, 'Inv@Example.com', 'Ana', '')
    await grant(admin, opA, 'inv@example.com', '', 'Fondo X')
    const inv = await env.DB.prepare('SELECT name, firm FROM investors WHERE email = ?').bind('inv@example.com').first<{ name: string; firm: string }>()
    expect(inv).toEqual({ name: 'Ana', firm: 'Fondo X' })
    const g = await env.DB.prepare('SELECT COUNT(*) n FROM grants').first<{ n: number }>()
    expect(g?.n).toBe(1)
  })

  it('el admin ve todas las operaciones y todo su registro', async () => {
    const { admin, opA, opB } = await escenario()
    const html = await (await req('/', { cookie: admin })).text()
    expect(html).toContain(`/o/${opA}`)
    expect(html).toContain(`/o/${opB}`)
    const panel = await (await req(`/admin/o/${opA}`, { cookie: admin })).text()
    expect(panel).toContain('upload (a.pdf)')
  })
})

describe('seguridad', () => {
  it('rechaza peticiones que cambian algo desde otro origen (CSRF)', async () => {
    const admin = await login(ADMIN)
    const r = await req('/admin/ops', form({ name: 'Ataque' }, admin, { Origin: 'https://evil.example' }))
    expect(r.status).toBe(403)
    const ok = await req('/admin/ops', form({ name: 'Legítima' }, admin, { Origin: 'http://localhost:8787' }))
    expect(ok.status).toBe(302)
  })

  it('envía cabeceras de seguridad', async () => {
    const r = await req('/')
    const csp = r.headers.get('content-security-policy') ?? ''
    expect(csp).toContain("default-src 'self'")
    expect(csp).toContain("frame-ancestors 'none'")
    expect(r.headers.get('x-content-type-options')).toBe('nosniff')
    expect(r.headers.get('referrer-policy')).toBe('same-origin')
  })

  it('las páginas llevan noindex y robots.txt lo prohíbe todo', async () => {
    expect(await (await req('/')).text()).toContain('noindex, nofollow')
    // robots.txt es un fichero estático: lo sirve el binding de assets, no el código del Worker
    expect(await (await env.ASSETS.fetch('http://localhost/robots.txt')).text()).toContain('Disallow: /')
  })

  it('una ruta desconocida da 404', async () => {
    expect((await req('/no-existe')).status).toBe(404)
  })
})
