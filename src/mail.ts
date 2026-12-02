import type { Bindings } from './types'

// Envío por la API de Resend (dominio mnopi.com verificado con DKIM en Resend).
export async function sendMail(env: Bindings, to: string, subject: string, text: string): Promise<void> {
  // Solo en pruebas (entorno "test" de wrangler.jsonc): el correo se guarda en el KV TEST_OUTBOX en vez de enviarse.
  // En producción no existen ni E2E ni TEST_OUTBOX, así que esta rama no se ejecuta nunca.
  if (env.E2E === '1' && env.TEST_OUTBOX) {
    await env.TEST_OUTBOX.put(`mail:${to}`, JSON.stringify({ to, from: env.MAIL_FROM, subject, text, at: new Date().toISOString() }))
    return
  }
  const html = text
    .split('\n\n')
    .map((p) => `<p>${p.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/(https:\/\/\S+)/g, '<a href="$1">$1</a>').replace(/\n/g, '<br>')}</p>`)
    .join('')
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.MAIL_FROM, to: [to], subject, text, html }),
  })
  if (!r.ok) throw new Error(`Resend ${r.status}: ${(await r.text()).slice(0, 300)}`)
}
