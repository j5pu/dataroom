import { Hono, type Context } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { secureHeaders } from 'hono/secure-headers'
import { dicts, pickLang } from './i18n'
import { sendMail } from './mail'
import type { Doc, Env, EventRow, Investor, Operation, User } from './types'
import { contentDisposition, inDays, inMinutes, isEmail, isPdf, normEmail, now, randomToken, sha256, slugify } from './util'
import { AdminHome, AdminOperation, Confirm, Home, Login, Message, OperationView } from './views'
import { watermarkPdf } from './watermark'

const SESSION_COOKIE = 'dr_session'
const MAX_FILE = 25 * 1024 * 1024 // límite de un valor de Workers KV
const app = new Hono<Env>()

app.use(
  secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      imgSrc: ["'self'", 'data:'],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
      baseUri: ["'none'"],
    },
    referrerPolicy: 'same-origin',
  }),
)

// CSRF: toda petición que cambia algo debe venir de nuestro propio origen.
app.use(async (c, next) => {
  if (!['GET', 'HEAD'].includes(c.req.method)) {
    const origin = c.req.header('origin')
    if (origin && origin !== new URL(c.env.APP_URL).origin && origin !== new URL(c.req.url).origin) return c.text('Bad origin', 403)
  }
  await next()
})

// Idioma y sesión.
app.use(async (c, next) => {
  c.set('lang', pickLang(getCookie(c, 'lang'), c.req.header('accept-language')))
  let user: User | null = null
  const sid = getCookie(c, SESSION_COOKIE)
  if (sid) {
    const row = await c.env.DB.prepare('SELECT email FROM sessions WHERE id_hash = ? AND expires_at > ?')
      .bind(await sha256(sid), now())
      .first<{ email: string }>()
    if (row) user = { email: row.email, isAdmin: isAdminEmail(c, row.email) }
  }
  c.set('user', user)
  await next()
})

const ctx = (c: Context<Env>) => ({ t: dicts[c.get('lang')], lang: c.get('lang'), user: c.get('user') })
const isAdminEmail = (c: Context<Env>, email: string) => c.env.ADMIN_EMAILS.split(',').map(normEmail).includes(email)

async function logEvent(c: Context<Env>, action: string, e: { email?: string | null; op?: string | null; doc?: string | null; detail?: string | null } = {}) {
  const cf = (c.req.raw as unknown as { cf?: { country?: string } }).cf
  await c.env.DB.prepare('INSERT INTO events (at, email, operation_id, document_id, action, detail, ip, country) VALUES (?,?,?,?,?,?,?,?)')
    .bind(now(), e.email ?? c.get('user')?.email ?? null, e.op ?? null, e.doc ?? null, action, e.detail ?? null, c.req.header('cf-connecting-ip') ?? null, cf?.country ?? null)
    .run()
}

async function hasAnyGrant(c: Context<Env>, email: string): Promise<boolean> {
  const r = await c.env.DB.prepare('SELECT 1 FROM grants g JOIN investors i ON i.id = g.investor_id WHERE i.email = ? LIMIT 1').bind(email).first()
  return !!r
}

async function canAccess(c: Context<Env>, opId: string): Promise<boolean> {
  const user = c.get('user')
  if (!user) return false
  if (user.isAdmin) return true
  const r = await c.env.DB.prepare('SELECT 1 FROM grants g JOIN investors i ON i.id = g.investor_id WHERE i.email = ? AND g.operation_id = ?')
    .bind(user.email, opId)
    .first()
  return !!r
}

/* ---------- Idioma ---------- */

app.get('/lang/:l', (c) => {
  const l = c.req.param('l') === 'es' ? 'es' : 'en'
  setCookie(c, 'lang', l, { path: '/', maxAge: 31536000, sameSite: 'Lax', secure: true })
  const back = c.req.header('referer')
  return c.redirect(back && new URL(back).origin === new URL(c.req.url).origin ? back : '/')
})

/* ---------- Login con enlace mágico ---------- */

app.post('/login', async (c) => {
  const t = dicts[c.get('lang')]
  const body = await c.req.parseBody()
  const email = normEmail(String(body.email ?? ''))
  if (!isEmail(email)) return c.html(<Login ctx={ctx(c)} />, 400)

  const allowed = isAdminEmail(c, email) || (await hasAnyGrant(c, email))
  if (allowed) {
    const recent = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM login_tokens WHERE email = ? AND created_at > ?')
      .bind(email, inMinutes(-60))
      .first<{ n: number }>()
    if ((recent?.n ?? 0) >= 5) return c.html(<Message ctx={ctx(c)} title={t.checkEmail} text={t.tooMany} />, 429)

    const token = randomToken()
    await c.env.DB.prepare('INSERT INTO login_tokens (token_hash, email, created_at, expires_at) VALUES (?,?,?,?)')
      .bind(await sha256(token), email, now(), inMinutes(15))
      .run()
    const link = `${c.env.APP_URL}/auth?t=${token}`
    try {
      await sendMail(c.env, email, t.mailSubject, t.mailBody.replace('{link}', link))
      await logEvent(c, 'login_request', { email })
    } catch (err) {
      await logEvent(c, 'mail_error', { email, detail: String(err).slice(0, 200) })
    }
  } else {
    await logEvent(c, 'login_denied', { email })
  }
  // Misma respuesta tenga o no acceso: no revela qué emails están dados de alta.
  return c.html(<Message ctx={ctx(c)} title={t.checkEmail} text={t.checkEmailText} />)
})

// GET solo muestra un botón: los escáneres de enlaces del correo no consumen el token.
app.get('/auth', (c) => {
  const token = c.req.query('t') ?? ''
  return c.html(<Confirm ctx={ctx(c)} token={token} />)
})

app.post('/auth', async (c) => {
  const t = dicts[c.get('lang')]
  const token = String((await c.req.parseBody()).t ?? '')
  const hash = await sha256(token)
  const row = await c.env.DB.prepare('UPDATE login_tokens SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND expires_at > ? RETURNING email')
    .bind(now(), hash, now())
    .first<{ email: string }>()
  if (!row) return c.html(<Message ctx={ctx(c)} title={t.confirmTitle} text={t.invalidLink} link={['/', t.requestNew]} />, 400)

  const sid = randomToken()
  await c.env.DB.prepare('INSERT INTO sessions (id_hash, email, created_at, expires_at) VALUES (?,?,?,?)')
    .bind(await sha256(sid), row.email, now(), inDays(30))
    .run()
  setCookie(c, SESSION_COOKIE, sid, { path: '/', httpOnly: true, secure: true, sameSite: 'Lax', maxAge: 30 * 86400 })
  await logEvent(c, 'login', { email: row.email })
  return c.redirect('/')
})

app.post('/logout', async (c) => {
  const sid = getCookie(c, SESSION_COOKIE)
  if (sid) await c.env.DB.prepare('DELETE FROM sessions WHERE id_hash = ?').bind(await sha256(sid)).run()
  deleteCookie(c, SESSION_COOKIE, { path: '/', secure: true })
  return c.redirect('/')
})

/* ---------- Vista del inversor ---------- */

app.get('/', async (c) => {
  const user = c.get('user')
  if (!user) return c.html(<Login ctx={ctx(c)} />)
  const ops = user.isAdmin
    ? (await c.env.DB.prepare('SELECT * FROM operations ORDER BY created_at DESC').all<Operation>()).results
    : (
        await c.env.DB.prepare(
          'SELECT o.* FROM operations o JOIN grants g ON g.operation_id = o.id JOIN investors i ON i.id = g.investor_id WHERE i.email = ? ORDER BY o.created_at DESC',
        )
          .bind(user.email)
          .all<Operation>()
      ).results
  if (!user.isAdmin && ops.length === 1) return c.redirect(`/o/${ops[0].id}`)
  return c.html(<Home ctx={ctx(c)} ops={ops} />)
})

app.get('/o/:id', async (c) => {
  const t = dicts[c.get('lang')]
  if (!c.get('user')) return c.redirect('/')
  const id = c.req.param('id')
  if (!(await canAccess(c, id))) return c.html(<Message ctx={ctx(c)} title="403" text={t.forbidden} />, 403)
  const op = await c.env.DB.prepare('SELECT * FROM operations WHERE id = ?').bind(id).first<Operation>()
  if (!op) return c.html(<Message ctx={ctx(c)} title="404" text={t.notFound} />, 404)
  const docs = (await c.env.DB.prepare('SELECT * FROM documents WHERE operation_id = ? ORDER BY folder, title').bind(id).all<Doc>()).results
  return c.html(<OperationView ctx={ctx(c)} op={op} docs={docs} />)
})

app.get('/f/:id', async (c) => {
  const t = dicts[c.get('lang')]
  const user = c.get('user')
  if (!user) return c.redirect('/')
  const doc = await c.env.DB.prepare('SELECT * FROM documents WHERE id = ?').bind(c.req.param('id')).first<Doc>()
  if (!doc) return c.html(<Message ctx={ctx(c)} title="404" text={t.notFound} />, 404)
  if (!(await canAccess(c, doc.operation_id))) return c.html(<Message ctx={ctx(c)} title="403" text={t.forbidden} />, 403)
  const key = `${doc.operation_id}/${doc.id}`
  const pdf = isPdf(doc.content_type, doc.filename)

  const inline = c.req.query('inline') === '1' && isPdf(doc.content_type, doc.filename)
  const headers: Record<string, string> = {
    'Content-Type': doc.content_type,
    'Content-Disposition': contentDisposition(inline ? 'inline' : 'attachment', doc.filename),
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  }
  const action = inline ? 'view' : 'download'

  if (pdf) {
    const bytes = await c.env.FILES.get(key, 'arrayBuffer')
    if (!bytes) return c.html(<Message ctx={ctx(c)} title="404" text={t.notFound} />, 404)
    const stamp = `${user.email} | ${now().slice(0, 16).replace('T', ' ')} UTC | Confidencial`
    try {
      const marked = await watermarkPdf(bytes, stamp)
      await logEvent(c, action, { op: doc.operation_id, doc: doc.id })
      return new Response(marked, { headers: { ...headers, 'Content-Type': 'application/pdf' } })
    } catch (err) {
      // Nunca se sirve un PDF sin marca.
      await logEvent(c, 'watermark_error', { op: doc.operation_id, doc: doc.id, detail: String(err).slice(0, 200) })
      return c.html(<Message ctx={ctx(c)} title="Error" text={t.watermarkError} />, 500)
    }
  }
  const stream = await c.env.FILES.get(key, 'stream')
  if (!stream) return c.html(<Message ctx={ctx(c)} title="404" text={t.notFound} />, 404)
  await logEvent(c, action, { op: doc.operation_id, doc: doc.id })
  return new Response(stream, { headers })
})

/* ---------- Admin ---------- */

const admin = new Hono<Env>()
admin.use(async (c, next) => {
  if (!c.get('user')?.isAdmin) return c.redirect('/')
  await next()
})

admin.get('/', async (c) => {
  const ops = (
    await c.env.DB.prepare(
      `SELECT o.*, (SELECT COUNT(*) FROM documents d WHERE d.operation_id = o.id) AS docs,
              (SELECT COUNT(*) FROM grants g WHERE g.operation_id = o.id) AS investors
       FROM operations o ORDER BY o.created_at DESC`,
    ).all<Operation & { docs: number; investors: number }>()
  ).results
  return c.html(<AdminHome ctx={ctx(c)} ops={ops} />)
})

admin.post('/ops', async (c) => {
  const name = String((await c.req.parseBody()).name ?? '').trim()
  const id = slugify(name)
  if (!name || !id) return c.redirect('/admin')
  await c.env.DB.prepare('INSERT OR IGNORE INTO operations (id, name, created_at) VALUES (?,?,?)').bind(id, name, now()).run()
  return c.redirect(`/admin/o/${id}`)
})

admin.get('/o/:id', async (c) => {
  const id = c.req.param('id')
  const op = await c.env.DB.prepare('SELECT * FROM operations WHERE id = ?').bind(id).first<Operation>()
  if (!op) return c.redirect('/admin')
  const [docs, investors, events] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM documents WHERE operation_id = ? ORDER BY folder, title').bind(id).all<Doc>(),
    c.env.DB.prepare(
      `SELECT i.*, g.created_at AS granted_at,
              (SELECT MAX(e.at) FROM events e WHERE e.email = i.email AND (e.operation_id = ? OR e.action = 'login')) AS last_at
       FROM grants g JOIN investors i ON i.id = g.investor_id WHERE g.operation_id = ? ORDER BY i.email`,
    ).bind(id, id).all<Investor & { granted_at: string; last_at: string | null }>(),
    c.env.DB.prepare('SELECT * FROM events WHERE operation_id = ? ORDER BY id DESC LIMIT 100').bind(id).all<EventRow>(),
  ])
  return c.html(<AdminOperation ctx={ctx(c)} op={op} docs={docs.results} investors={investors.results} events={events.results} notice={c.req.query('ok')} />)
})

// Subida nueva: el cuerpo del PUT es el fichero, en streaming directo a KV.
admin.put('/o/:id/docs', async (c) => {
  const opId = c.req.param('id')
  const op = await c.env.DB.prepare('SELECT id FROM operations WHERE id = ?').bind(opId).first()
  if (!op) return c.text('Operación no encontrada', 404)
  const q = c.req.query()
  const filename = (q.filename ?? '').trim()
  const size = Number(c.req.header('content-length') ?? 0)
  if (!filename || !size || !c.req.raw.body) return c.text('Falta el fichero', 400)
  if (size > MAX_FILE) return c.text('El fichero pasa de 25 MiB, el máximo de Workers KV', 413)
  const contentType = c.req.header('content-type') || 'application/octet-stream'
  const id = crypto.randomUUID()
  await c.env.FILES.put(`${opId}/${id}`, c.req.raw.body)
  const title = (q.title ?? '').trim() || filename.replace(/\.[^.]+$/, '')
  await c.env.DB.prepare('INSERT INTO documents (id, operation_id, folder, title, filename, content_type, size, updated_at) VALUES (?,?,?,?,?,?,?,?)')
    .bind(id, opId, (q.folder ?? '').trim(), title, filename, contentType, size, now())
    .run()
  await logEvent(c, 'upload', { op: opId, doc: id, detail: filename })
  return c.text('ok')
})

// Sustituir el fichero de un documento: misma clave en KV, todos los inversores ven el nuevo.
admin.put('/docs/:id/content', async (c) => {
  const doc = await c.env.DB.prepare('SELECT * FROM documents WHERE id = ?').bind(c.req.param('id')).first<Doc>()
  if (!doc) return c.text('Documento no encontrado', 404)
  const q = c.req.query()
  const filename = (q.filename ?? '').trim()
  const size = Number(c.req.header('content-length') ?? 0)
  if (!filename || !size || !c.req.raw.body) return c.text('Falta el fichero', 400)
  if (size > MAX_FILE) return c.text('El fichero pasa de 25 MiB, el máximo de Workers KV', 413)
  const contentType = c.req.header('content-type') || 'application/octet-stream'
  await c.env.FILES.put(`${doc.operation_id}/${doc.id}`, c.req.raw.body)
  await c.env.DB.prepare('UPDATE documents SET title = ?, folder = ?, filename = ?, content_type = ?, size = ?, updated_at = ? WHERE id = ?')
    .bind((q.title ?? doc.title).trim() || doc.title, (q.folder ?? doc.folder).trim(), filename, contentType, size, now(), doc.id)
    .run()
  await logEvent(c, 'replace', { op: doc.operation_id, doc: doc.id, detail: filename })
  return c.text('ok')
})

admin.post('/docs/:id', async (c) => {
  const doc = await c.env.DB.prepare('SELECT * FROM documents WHERE id = ?').bind(c.req.param('id')).first<Doc>()
  if (!doc) return c.redirect('/admin')
  const b = await c.req.parseBody()
  await c.env.DB.prepare('UPDATE documents SET title = ?, folder = ? WHERE id = ?')
    .bind(String(b.title ?? doc.title).trim() || doc.title, String(b.folder ?? '').trim(), doc.id)
    .run()
  return c.redirect(`/admin/o/${doc.operation_id}`)
})

admin.post('/docs/:id/delete', async (c) => {
  const doc = await c.env.DB.prepare('SELECT * FROM documents WHERE id = ?').bind(c.req.param('id')).first<Doc>()
  if (!doc) return c.redirect('/admin')
  await c.env.FILES.delete(`${doc.operation_id}/${doc.id}`)
  await c.env.DB.prepare('DELETE FROM documents WHERE id = ?').bind(doc.id).run()
  await logEvent(c, 'delete', { op: doc.operation_id, doc: doc.id, detail: doc.filename })
  return c.redirect(`/admin/o/${doc.operation_id}`)
})

admin.post('/o/:id/grants', async (c) => {
  const opId = c.req.param('id')
  const b = await c.req.parseBody()
  const email = normEmail(String(b.email ?? ''))
  if (!isEmail(email)) return c.redirect(`/admin/o/${opId}`)
  const name = String(b.name ?? '').trim()
  const firm = String(b.firm ?? '').trim()
  await c.env.DB.prepare(
    `INSERT INTO investors (id, email, name, firm, created_at) VALUES (?,?,?,?,?)
     ON CONFLICT(email) DO UPDATE SET name = CASE WHEN excluded.name <> '' THEN excluded.name ELSE name END,
                                      firm = CASE WHEN excluded.firm <> '' THEN excluded.firm ELSE firm END`,
  )
    .bind(crypto.randomUUID(), email, name, firm, now())
    .run()
  const inv = await c.env.DB.prepare('SELECT id FROM investors WHERE email = ?').bind(email).first<{ id: string }>()
  await c.env.DB.prepare('INSERT OR IGNORE INTO grants (investor_id, operation_id, created_at) VALUES (?,?,?)').bind(inv!.id, opId, now()).run()
  await logEvent(c, 'grant', { op: opId, detail: email })
  return c.redirect(`/admin/o/${opId}`)
})

admin.post('/o/:id/grants/:inv/revoke', async (c) => {
  const opId = c.req.param('id')
  const invId = c.req.param('inv')
  const inv = await c.env.DB.prepare('SELECT email FROM investors WHERE id = ?').bind(invId).first<{ email: string }>()
  await c.env.DB.prepare('DELETE FROM grants WHERE investor_id = ? AND operation_id = ?').bind(invId, opId).run()
  if (inv && !(await hasAnyGrant(c, inv.email)) && !isAdminEmail(c, inv.email)) {
    await c.env.DB.prepare('DELETE FROM sessions WHERE email = ?').bind(inv.email).run()
  }
  await logEvent(c, 'revoke', { op: opId, detail: inv?.email ?? invId })
  return c.redirect(`/admin/o/${opId}`)
})

app.route('/admin', admin)

// Solo en pruebas: último correo enviado a un email (buzón falso). En producción responde 404.
app.get('/__test/outbox/:email', async (c) => {
  if (c.env.E2E !== '1' || !c.env.TEST_OUTBOX) return c.notFound()
  const mail = await c.env.TEST_OUTBOX.get(`mail:${normEmail(c.req.param('email'))}`)
  return mail ? c.body(mail, 200, { 'Content-Type': 'application/json' }) : c.notFound()
})

app.notFound((c) => c.html(<Message ctx={ctx(c)} title="404" text={dicts[c.get('lang')].notFound} />, 404))

export default app
