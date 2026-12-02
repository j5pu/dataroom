#!/usr/bin/env node
// Prueba rápida de producción: solo lectura, no envía correos ni cambia datos.
// Uso: npm run smoke            (contra https://dataroom.mnopi.com)
//      SMOKE_URL=http://localhost:8787 npm run smoke
// La lanzan el despliegue (deploy.yml) y la comprobación diaria (smoke.yml).
const BASE = process.env.SMOKE_URL ?? 'https://dataroom.mnopi.com'
const fallos = []

async function check(nombre, fn) {
  try {
    await fn()
    console.log(`ok   ${nombre}`)
  } catch (e) {
    fallos.push(nombre)
    console.log(`FALLO ${nombre}: ${e.message}`)
  }
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}
const get = (path, init = {}) => fetch(BASE + path, { redirect: 'manual', ...init })

await check('la portada responde y pide el email', async () => {
  const r = await get('/', { headers: { 'Accept-Language': 'es' } })
  assert(r.status === 200, `status ${r.status}`)
  const html = await r.text()
  assert(html.includes('name="email"'), 'sin campo email')
  assert(html.includes('noindex, nofollow'), 'sin noindex')
  assert((r.headers.get('content-security-policy') ?? '').includes("frame-ancestors 'none'"), 'sin CSP')
})
for (const [path, type] of [['/app.css', 'text/css'], ['/mnopi.png', 'image/png'], ['/admin.js', 'javascript'], ['/favicon.ico', 'icon']]) {
  await check(`carga ${path}`, async () => {
    const r = await get(path)
    assert(r.status === 200, `status ${r.status}`)
    assert((r.headers.get('content-type') ?? '').includes(type), `content-type ${r.headers.get('content-type')}`)
  })
}
await check('robots.txt prohíbe indexar', async () => {
  assert((await (await get('/robots.txt')).text()).includes('Disallow: /'), 'robots.txt')
})
await check('/admin sin sesión redirige a la portada', async () => {
  const r = await get('/admin')
  assert(r.status === 302 && r.headers.get('location') === '/', `status ${r.status} ${r.headers.get('location')}`)
})
await check('el buzón de pruebas no existe en producción', async () => {
  assert((await get('/__test/outbox/admin@example.com')).status === 404, 'responde')
})
await check('rechaza peticiones desde otro origen', async () => {
  const r = await get('/login', { method: 'POST', headers: { Origin: 'https://evil.example', 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'email=x@example.com' })
  assert(r.status === 403, `status ${r.status}`)
})

if (fallos.length) {
  console.error(`\n${fallos.length} comprobación(es) fallida(s) en ${BASE}`)
  process.exit(1)
}
console.log(`\nTodo bien en ${BASE}`)
