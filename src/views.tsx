import type { Child } from 'hono/jsx'
import type { Dict, Lang } from './i18n'
import type { Doc, EventRow, Investor, Operation, User } from './types'
import { fmtDate, fmtSize, isPdf } from './util'

type Ctx = { t: Dict; lang: Lang; user: User | null }

export function Layout({ ctx, title, children }: { ctx: Ctx; title?: string; children: Child }) {
  const { t, lang, user } = ctx
  const other = lang === 'es' ? 'en' : 'es'
  return (
    <html lang={lang}>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="robots" content="noindex, nofollow" />
        <title>{title ? `${title} · mnopi ${t.title}` : `mnopi ${t.title}`}</title>
        <link rel="icon" href="/favicon.ico" />
        <link rel="stylesheet" href="/app.css" />
      </head>
      <body class="min-h-screen flex flex-col">
        <nav class="flex flex-wrap items-center justify-between w-full max-w-5xl p-4 mx-auto md:py-8">
          <a href="/" class="flex items-center gap-3">
            <img src="/mnopi.png" width="150" height="52" alt="mnopi logo" />
            <span class="text-lg text-primaryDark">{t.title}</span>
          </a>
          <div class="flex items-center gap-6 text-lg">
            {user && <a href="/" class="hover:text-secondary">{t.operations}</a>}
            {user?.isAdmin && <a href="/admin" class="hover:text-secondary">{t.admin}</a>}
            <a href={`/lang/${other}`} class="text-sm uppercase hover:text-secondary">{other}</a>
            {user && (
              <form method="post" action="/logout">
                <button class="hover:text-secondary cursor-pointer">{t.logout}</button>
              </form>
            )}
          </div>
        </nav>
        <main class="w-full max-w-5xl px-4 mx-auto flex-1">{children}</main>
        <footer class="w-full max-w-5xl p-6 mx-auto mt-16">
          <div class="border-line border my-8" />
          <div class="flex flex-col md:flex-row items-center justify-between gap-4 text-sm">
            <span>© <time>{new Date().getFullYear()}</time> fatilum OÜ</span>
            <div class="flex gap-6">
              <a href={`https://mnopi.com/${lang}/privacy`} class="hover:text-gray-300">{t.privacy}</a>
              <a href={`https://mnopi.com/${lang}/legal`} class="hover:text-gray-300">{t.legal}</a>
            </div>
          </div>
        </footer>
      </body>
    </html>
  )
}

export const H1 = ({ children }: { children: Child }) => (
  <h1 class="text-4xl md:text-5xl font-semibold mb-8">
    <span class="block degradedBlue bg-blueLight">{children}</span>
  </h1>
)

export function Message({ ctx, title, text, link }: { ctx: Ctx; title: string; text: string; link?: [string, string] }) {
  return (
    <Layout ctx={ctx} title={title}>
      <div class="card max-w-md mx-auto mt-8">
        <h2 class="text-2xl font-bold mb-4">{title}</h2>
        <p class="text-primaryDark">{text}</p>
        {link && <a class="btn mt-6" href={link[0]}>{link[1]}</a>}
      </div>
    </Layout>
  )
}

export function Login({ ctx, error }: { ctx: Ctx; error?: string }) {
  const { t } = ctx
  return (
    <Layout ctx={ctx} title={t.loginTitle}>
      <div class="card max-w-md mx-auto mt-8">
        <h2 class="text-2xl font-bold mb-2">{t.loginTitle}</h2>
        <p class="text-primaryDark mb-6">{t.loginIntro}</p>
        {error && <p class="text-red-300 mb-4">{error}</p>}
        <form method="post" action="/login" class="flex flex-col gap-4">
          <label class="label" for="email">{t.email}</label>
          <input class="input" id="email" name="email" type="email" required autocomplete="email" />
          <button class="btn">{t.sendLink}</button>
        </form>
      </div>
    </Layout>
  )
}

export function Confirm({ ctx, token }: { ctx: Ctx; token: string }) {
  const { t } = ctx
  return (
    <Layout ctx={ctx} title={t.confirmTitle}>
      <div class="card max-w-md mx-auto mt-8">
        <h2 class="text-2xl font-bold mb-2">{t.confirmTitle}</h2>
        <p class="text-primaryDark mb-6">{t.confirmText}</p>
        <form method="post" action="/auth">
          <input type="hidden" name="t" value={token} />
          <button class="btn">{t.enter}</button>
        </form>
      </div>
    </Layout>
  )
}

export function Home({ ctx, ops }: { ctx: Ctx; ops: Operation[] }) {
  const { t } = ctx
  return (
    <Layout ctx={ctx} title={t.operations}>
      <H1>{t.operations}</H1>
      {ops.length === 0 && <p class="text-primaryDark">{t.noOperations}</p>}
      <div class="grid gap-4 md:grid-cols-2">
        {ops.map((o) => (
          <a href={`/o/${o.id}`} class="card hover:border-secondary transition-colors">
            <span class="text-2xl font-semibold">{o.name}</span>
          </a>
        ))}
      </div>
    </Layout>
  )
}

function groupByFolder(docs: Doc[], general: string): [string, Doc[]][] {
  const m = new Map<string, Doc[]>()
  for (const d of docs) {
    const k = d.folder || general
    m.set(k, [...(m.get(k) ?? []), d])
  }
  return [...m.entries()]
}

export function OperationView({ ctx, op, docs }: { ctx: Ctx; op: Operation; docs: Doc[] }) {
  const { t } = ctx
  return (
    <Layout ctx={ctx} title={op.name}>
      <H1>{op.name}</H1>
      <p class="text-primaryDark mb-8">{t.confidential}</p>
      {docs.length === 0 && <p class="text-primaryDark">{t.noDocuments}</p>}
      {groupByFolder(docs, t.general).map(([folder, list]) => (
        <section class="mb-10">
          <h2 class="text-xl font-semibold text-secondary mb-3">{folder}</h2>
          <ul class="divide-y divide-line border border-line rounded-2xl">
            {list.map((d) => (
              <li class="flex flex-col md:flex-row md:items-center justify-between gap-3 p-4">
                <div>
                  <div class="font-semibold">{d.title}</div>
                  <div class="text-sm text-primaryDark">
                    {d.filename} · {fmtSize(d.size)} · {t.updated} <time>{fmtDate(d.updated_at)} UTC</time>
                  </div>
                </div>
                <div class="flex gap-3 shrink-0">
                  {isPdf(d.content_type, d.filename) && (
                    <a class="btn-ghost" href={`/f/${d.id}?inline=1`} target="_blank" rel="noopener">{t.view}</a>
                  )}
                  <a class="btn" href={`/f/${d.id}`}>{t.download}</a>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Layout>
  )
}

/* ---------- Admin ---------- */

export function AdminHome({ ctx, ops }: { ctx: Ctx; ops: (Operation & { docs: number; investors: number })[] }) {
  return (
    <Layout ctx={ctx} title="Admin">
      <H1>Admin</H1>
      <div class="grid gap-4 md:grid-cols-2 mb-10">
        {ops.map((o) => (
          <a href={`/admin/o/${o.id}`} class="card hover:border-secondary transition-colors">
            <div class="text-2xl font-semibold">{o.name}</div>
            <div class="text-sm text-primaryDark mt-2">{o.docs} documentos · {o.investors} inversores · id {o.id}</div>
          </a>
        ))}
      </div>
      <form method="post" action="/admin/ops" class="card max-w-md flex flex-col gap-3">
        <h2 class="text-xl font-semibold">Nueva operación</h2>
        <label class="label" for="name">Nombre</label>
        <input class="input" id="name" name="name" required placeholder="LANBU - Seed" />
        <button class="btn">Crear</button>
      </form>
    </Layout>
  )
}

type InvRow = Investor & { granted_at: string; last_at: string | null }

export function AdminOperation({
  ctx, op, docs, investors, events, notice,
}: { ctx: Ctx; op: Operation; docs: Doc[]; investors: InvRow[]; events: EventRow[]; notice?: string }) {
  const folders = [...new Set(docs.map((d) => d.folder).filter(Boolean))]
  return (
    <Layout ctx={ctx} title={`Admin · ${op.name}`}>
      <H1>{op.name}</H1>
      {notice && <p class="card mb-6 border-secondary text-secondary">{notice}</p>}
      <datalist id="folders">{folders.map((f) => <option value={f} />)}</datalist>

      <section class="mb-12">
        <h2 class="text-2xl font-semibold mb-4">Documentos</h2>
        <form class="card flex flex-col md:flex-row md:items-end gap-3 mb-6" data-upload={`/admin/o/${op.id}/docs`} data-busy="Subiendo…">
          <div class="flex-1"><label class="block"><span class="label">Fichero</span><input class="input" type="file" name="file" required /></label></div>
          <div class="flex-1"><label class="block"><span class="label">Título (opcional)</span><input class="input" name="title" /></label></div>
          <div class="flex-1"><label class="block"><span class="label">Carpeta</span><input class="input" name="folder" list="folders" placeholder="Presentaciones" /></label></div>
          <button class="btn">Subir</button>
          <p class="upload-msg text-sm text-red-300 hidden" />
        </form>
        <ul class="divide-y divide-line border border-line rounded-2xl">
          {docs.map((d) => (
            <li class="p-4">
              <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <div class="font-semibold">{d.folder ? `${d.folder} / ` : ''}{d.title}</div>
                  <div class="text-sm text-primaryDark">{d.filename} · {fmtSize(d.size)} · <time>{fmtDate(d.updated_at)} UTC</time></div>
                </div>
                <div class="flex gap-3 shrink-0">
                  <a class="btn-ghost" href={`/f/${d.id}`}>Descargar (con tu marca)</a>
                  <details>
                    <summary class="btn-ghost list-none">Editar / sustituir</summary>
                    <form class="card mt-2 flex flex-col gap-3 w-80" method="post" action={`/admin/docs/${d.id}`} data-upload={`/admin/docs/${d.id}/content`} data-optional="1" data-busy="Subiendo…">
                      <label class="block"><span class="label">Título</span><input class="input" name="title" value={d.title} required /></label>
                      <label class="block"><span class="label">Carpeta</span><input class="input" name="folder" value={d.folder} list="folders" /></label>
                      <label class="block"><span class="label">Nuevo fichero (sustituye al actual para todos)</span><input class="input" type="file" name="file" /></label>
                      <button class="btn">Guardar</button>
                      <p class="upload-msg text-sm text-red-300 hidden" />
                    </form>
                  </details>
                  <details>
                    <summary class="btn-danger list-none">Borrar</summary>
                    <form method="post" action={`/admin/docs/${d.id}/delete`} class="mt-2">
                      <button class="btn-danger">Confirmar borrado</button>
                    </form>
                  </details>
                </div>
              </div>
            </li>
          ))}
          {docs.length === 0 && <li class="p-4 text-primaryDark">Sin documentos.</li>}
        </ul>
      </section>

      <section class="mb-12">
        <h2 class="text-2xl font-semibold mb-4">Inversores con acceso</h2>
        <form method="post" action={`/admin/o/${op.id}/grants`} class="card flex flex-col md:flex-row md:items-end gap-3 mb-6">
          <div class="flex-1"><label class="block"><span class="label">Email</span><input class="input" name="email" type="email" required /></label></div>
          <div class="flex-1"><label class="block"><span class="label">Nombre</span><input class="input" name="name" /></label></div>
          <div class="flex-1"><label class="block"><span class="label">Firma</span><input class="input" name="firm" /></label></div>
          <button class="btn">Dar acceso</button>
        </form>
        <ul class="divide-y divide-line border border-line rounded-2xl">
          {investors.map((i) => (
            <li class="flex flex-col md:flex-row md:items-center justify-between gap-3 p-4">
              <div>
                <div class="font-semibold">{i.email}</div>
                <div class="text-sm text-primaryDark">
                  {[i.name, i.firm].filter(Boolean).join(' · ') || 'Sin nombre'} · acceso desde <time>{fmtDate(i.granted_at)}</time> · última actividad <time>{i.last_at ? fmtDate(i.last_at) : 'nunca'}</time>
                </div>
              </div>
              <form method="post" action={`/admin/o/${op.id}/grants/${i.id}/revoke`}>
                <button class="btn-danger">Revocar</button>
              </form>
            </li>
          ))}
          {investors.length === 0 && <li class="p-4 text-primaryDark">Nadie tiene acceso todavía.</li>}
        </ul>
      </section>

      <section>
        <h2 class="text-2xl font-semibold mb-4">Registro (últimos 100)</h2>
        <div class="overflow-x-auto border border-line rounded-2xl">
          <table class="w-full text-sm">
            <thead class="text-left text-primaryDark">
              <tr><th class="p-3">Fecha UTC</th><th class="p-3">Email</th><th class="p-3">Acción</th><th class="p-3">Documento</th><th class="p-3">País</th></tr>
            </thead>
            <tbody class="divide-y divide-line">
              {events.map((e) => (
                <tr>
                  <td class="p-3 whitespace-nowrap"><time>{fmtDate(e.at)}</time></td>
                  <td class="p-3">{e.email}</td>
                  <td class="p-3">{e.action}{e.detail ? ` (${e.detail})` : ''}</td>
                  <td class="p-3">{docs.find((d) => d.id === e.document_id)?.title ?? e.document_id ?? ''}</td>
                  <td class="p-3">{e.country}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <script src="/admin.js" defer />
    </Layout>
  )
}
