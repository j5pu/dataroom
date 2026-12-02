// Abre una sesión de admin una sola vez por ejecución y la guarda para las pruebas que la necesitan.
import { request } from '@playwright/test'
import { ADMIN, ADMIN_STATE, outboxLink } from './helpers'

export default async function globalSetup() {
  const ctx = await request.newContext({ baseURL: 'http://localhost:8787' })
  await ctx.post('/login', { form: { email: ADMIN } })
  const path = await outboxLink(ctx, ADMIN)
  const t = new URLSearchParams(path.split('?')[1]).get('t')!
  const r = await ctx.post('/auth', { form: { t }, maxRedirects: 0 })
  if (r.status() !== 302) throw new Error(`No se pudo abrir la sesión de admin: ${r.status()}`)
  await ctx.storageState({ path: ADMIN_STATE })
  await ctx.dispose()
}
