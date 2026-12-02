// Login con enlace mágico y sesiones.
import { env } from 'cloudflare:test'
import { describe, expect, it } from 'vitest'
import { sha256 } from '../../src/util'
import { ADMIN, cookieFrom, createOp, form, grant, lastMail, login, req, tokenFrom } from './helpers'

describe('login', () => {
  it('la portada sin sesión muestra el formulario de email', async () => {
    const r = await req('/', { headers: { 'Accept-Language': 'es' } })
    expect(r.status).toBe(200)
    const html = await r.text()
    expect(html).toContain('name="email"')
    expect(html).toContain('Acceso al data room')
  })

  it('el admin recibe un enlace desde el remitente configurado y entra', async () => {
    const cookie = await login(ADMIN)
    expect((await req('/admin', { cookie })).status).toBe(200)
    const mail = await lastMail(ADMIN)
    expect(mail?.from).toBe(env.MAIL_FROM)
  })

  it('un email sin acceso no recibe correo y ve la misma respuesta que uno con acceso', async () => {
    const admin = await login(ADMIN)
    const op = await createOp(admin, 'Op Enumeración')
    await grant(admin, op, 'con-acceso@example.com')
    const conAcceso = await (await req('/login', form({ email: 'con-acceso@example.com' }))).text()
    const sinAcceso = await (await req('/login', form({ email: 'nadie@example.com' }))).text()
    expect(sinAcceso).toBe(conAcceso)
    expect(await lastMail('nadie@example.com')).toBeNull()
    expect(await lastMail('con-acceso@example.com')).not.toBeNull()
    const denied = await env.DB.prepare("SELECT COUNT(*) n FROM events WHERE action = 'login_denied' AND email = 'nadie@example.com'").first<{ n: number }>()
    expect(denied?.n).toBe(1)
  })

  it('un email mal formado da 400', async () => {
    expect((await req('/login', form({ email: 'no-es-un-email' }))).status).toBe(400)
  })

  it('el email se normaliza (mayúsculas y espacios)', async () => {
    await req('/login', form({ email: '  ADMIN@Example.COM ' }))
    expect(await lastMail(ADMIN)).not.toBeNull()
  })

  it('el enlace sirve una sola vez', async () => {
    await req('/login', form({ email: ADMIN }))
    const t = tokenFrom((await lastMail(ADMIN))!.text)
    expect((await req('/auth', form({ t }))).status).toBe(302)
    expect((await req('/auth', form({ t }))).status).toBe(400)
  })

  it('abrir el enlace (GET) no lo gasta: solo muestra el botón Entrar', async () => {
    await req('/login', form({ email: ADMIN }))
    const t = tokenFrom((await lastMail(ADMIN))!.text)
    const page = await req(`/auth?t=${t}`)
    expect(page.status).toBe(200)
    expect(await page.text()).toContain('method="post" action="/auth"')
    expect((await req('/auth', form({ t }))).status).toBe(302)
  })

  it('un enlace caducado no sirve', async () => {
    const t = 'enlace-caducado'
    await env.DB.prepare('INSERT INTO login_tokens (token_hash, email, created_at, expires_at) VALUES (?,?,?,?)')
      .bind(await sha256(t), ADMIN, '2020-01-01T00:00:00.000Z', '2020-01-01T00:15:00.000Z')
      .run()
    expect((await req('/auth', form({ t }))).status).toBe(400)
  })

  it('un enlace inventado no sirve', async () => {
    expect((await req('/auth', form({ t: 'inventado' }))).status).toBe(400)
  })

  it('máximo 5 enlaces por hora y email', async () => {
    for (let i = 0; i < 5; i++) expect((await req('/login', form({ email: ADMIN }))).status).toBe(200)
    expect((await req('/login', form({ email: ADMIN }))).status).toBe(429)
  })

  it('la cookie de sesión es HttpOnly, Secure y SameSite=Lax y dura 30 días', async () => {
    await req('/login', form({ email: ADMIN }))
    const r = await req('/auth', form({ t: tokenFrom((await lastMail(ADMIN))!.text) }))
    const sc = r.headers.get('set-cookie') ?? ''
    expect(sc).toMatch(/HttpOnly/i)
    expect(sc).toMatch(/Secure/i)
    expect(sc).toMatch(/SameSite=Lax/i)
    expect(sc).toMatch(/Max-Age=2592000/)
    expect(cookieFrom(r)).toHaveLength(43)
  })

  it('el token y la sesión se guardan solo como hash', async () => {
    const cookie = await login(ADMIN)
    const raw = await env.DB.prepare('SELECT COUNT(*) n FROM sessions WHERE id_hash = ?').bind(cookie).first<{ n: number }>()
    const hashed = await env.DB.prepare('SELECT COUNT(*) n FROM sessions WHERE id_hash = ?').bind(await sha256(cookie)).first<{ n: number }>()
    expect(raw?.n).toBe(0)
    expect(hashed?.n).toBe(1)
  })

  it('una sesión caducada no vale', async () => {
    const cookie = 'sesion-caducada'
    await env.DB.prepare('INSERT INTO sessions (id_hash, email, created_at, expires_at) VALUES (?,?,?,?)')
      .bind(await sha256(cookie), ADMIN, '2020-01-01T00:00:00.000Z', '2020-01-31T00:00:00.000Z')
      .run()
    expect((await req('/admin', { cookie })).status).toBe(302)
  })

  it('Salir cierra la sesión', async () => {
    const cookie = await login(ADMIN)
    expect((await req('/logout', { method: 'POST', cookie })).status).toBe(302)
    expect((await req('/admin', { cookie })).status).toBe(302)
  })
})
