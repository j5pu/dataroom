// Idioma.
import { describe, expect, it } from 'vitest'
import { req } from './helpers'

describe('idioma', () => {
  it('elige español o inglés según el navegador', async () => {
    expect(await (await req('/', { headers: { 'Accept-Language': 'es-ES,es;q=0.9' } })).text()).toContain('Acceso al data room')
    expect(await (await req('/', { headers: { 'Accept-Language': 'en-GB' } })).text()).toContain('Data room access')
    expect(await (await req('/', { headers: { 'Accept-Language': 'de' } })).text()).toContain('Data room access')
  })

  it('el enlace de idioma guarda la elección en una cookie y vuelve atrás', async () => {
    const r = await req('/lang/en', { headers: { Referer: 'http://localhost:8787/o/x' } })
    expect(r.status).toBe(302)
    expect(r.headers.get('location')).toBe('http://localhost:8787/o/x')
    expect(r.headers.get('set-cookie')).toMatch(/lang=en/)
    const page = await req('/', { headers: { Cookie: 'lang=en', 'Accept-Language': 'es' } })
    expect(await page.text()).toContain('Data room access')
  })

  it('no redirige a otra web con el Referer', async () => {
    const r = await req('/lang/es', { headers: { Referer: 'https://evil.example/' } })
    expect(r.headers.get('location')).toBe('/')
  })
})
