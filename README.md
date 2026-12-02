# dataroom

Data room de mnopi para que los inversores accedan a la documentación de las operaciones. En producción en **https://dataroom.mnopi.com**.

Este README es también el cuaderno del proyecto: quien lo retome (otra persona u otro chat) debe poder seguir solo con lo que hay aquí. Al cambiar algo, actualizar la sección que corresponda y el **Registro de trabajo** del final.

## Estado actual

- **Desplegado y funcionando** en el plan gratuito de Cloudflare.
- Operación **LANBU - Seed** (`lanbu-seed`) dada de alta y **vacía**: 0 documentos, 0 inversores con acceso. Los ficheros los sube José desde `/admin`.
- Probado en producción de principio a fin (ver Registro de trabajo, 2026-12-02).
- Pruebas automáticas, versionado y despliegue automático con GitHub Actions (ver «Pruebas» y «Publicar una versión»).

## Decisiones tomadas (José)

| Tema | Decisión |
| --- | --- |
| Hosting | Cloudflare Workers, **plan gratuito** (Vercel Hobby no admite uso comercial; Vercel Pro 20 $/mes descartado) |
| Framework | Hono con JSX renderizado en servidor (no Next.js: más ligero en Workers) |
| Repo | Público: `j5pu/dataroom`. Ningún secreto ni dato en el código |
| Ficheros | **Workers KV** (R2 pedía activarse en el panel). Un fichero por documento, máx. **25 MiB** |
| Fichas | **D1** (SQLite de Cloudflare), base `dataroom`, región Europa occidental |
| Versiones | **No se guardan**: sustituir un documento sobrescribe el fichero para todos |
| Acceso | **Por operación** (no por carpeta). El inversor ve todo lo que haya en la operación, también lo que se suba después |
| Descargas | Permitidas, con **marca de agua** en los PDF |
| Login | **Enlace mágico** desde `dataroom@mnopi.com` vía Resend. Sin contraseña y sin límite de usuarios (Cloudflare Access descartado: máx. 50) |
| Aspecto | El de mnopi.com (repo `j5pu/fatilum`): fondo negro, `#6de4e8` / `#00b2da`, logo `mnopi.png`. Solo modo oscuro, como mnopi.com |

## Cómo funciona

- **Documentos**: cada uno existe una sola vez en KV, con la clave `{operación}/{id}`. Sustituirlo escribe en la misma clave. En la prueba de producción el cambio se vio al instante; KV es de consistencia eventual, así que en otra región podría tardar algo más (sin cifra verificada).
- **Login**: el inversor escribe su email en la portada. Si es admin o tiene acceso a alguna operación, recibe un enlace de un solo uso que caduca en 15 minutos. La respuesta en pantalla es la misma tenga o no acceso (no revela quién está dado de alta). Máximo 5 enlaces por hora y email. El enlace abre una página con un botón **Entrar** (POST), para que los escáneres de enlaces del correo no lo gasten. La sesión dura **30 días** en ese navegador; luego, o al pulsar Salir o cambiar de dispositivo, se pide otro correo.
- **Marca de agua**: al servir un PDF se marca cada página con `email | fecha UTC | Confidencial` (en diagonal y en el pie). Si no se puede marcar (p. ej. PDF cifrado), no se sirve y queda `watermark_error` en el registro. Los demás formatos se sirven tal cual.
- **Registro** (tabla `events`): `login_request`, `login`, `login_denied`, `mail_error`, `view`, `download`, `upload`, `replace`, `delete`, `grant`, `revoke`, `watermark_error`, con IP y país. Se ve en `/admin/o/{operación}` (últimos 100).
- **Admin**: los emails de `ADMIN_EMAILS` (`jose@mnopi.com`). Panel en `/admin`: crear operación, subir, editar título y carpeta, sustituir y borrar documentos, dar y revocar acceso. Revocar cierra las sesiones del inversor si se queda sin ninguna operación.
- **Seguridad**: cookie `HttpOnly; Secure; SameSite=Lax`; tokens y sesiones guardados solo como hash SHA-256; peticiones de cambio desde otro origen dan 403; CSP estricta; `noindex`.

## Uso diario (José)

1. Entrar en https://dataroom.mnopi.com con `jose@mnopi.com` y pulsar el enlace del correo.
2. **Admin** → la operación → **Subir** (fichero, título opcional, carpeta). Para actualizar un documento: **Editar / sustituir** y elegir el fichero nuevo.
3. **Dar acceso**: email, nombre y firma del inversor. Luego decirle que entre en https://dataroom.mnopi.com con ese email.
4. **Revocar** quita el acceso al momento.

## Recursos y cuentas

| Recurso | Dónde | Identificador |
| --- | --- | --- |
| Código | GitHub `j5pu/dataroom` (público) | rama `main` |
| Copia local | Mac de José | `/Users/j5pu/Documents/Development/dataroom` |
| Worker | Cloudflare, cuenta `78115046e928313b3b5a9b7550afaf28`, plan gratuito | nombre `dataroom` |
| Dominio | Zona `mnopi.com` en la misma cuenta (DNS en Cloudflare) | `dataroom.mnopi.com` (custom domain del Worker) |
| D1 | Cloudflare | `dataroom`, id `ac2df4e4-d412-41ee-80fb-22d17324841a` (WEUR) |
| KV | Cloudflare | `dataroom-files`, id `35ab1b1f586144af85d71ea5c7ec6c35` |
| Correo | Resend, dominio `mnopi.com` (región eu-west-1), id `04636c82-3399-4bf4-89fe-ea40e77158f4` | remitente `mnopi dataroom <dataroom@mnopi.com>` |
| Secreto | Worker `dataroom` | `RESEND_API_KEY` (y en `.dev.vars` local, que git ignora) |

DNS de `mnopi.com` añadidos para Resend (el MX, SPF y DMARC raíz, con el correo en iCloud, no se tocaron):

| Tipo | Nombre | Valor |
| --- | --- | --- |
| TXT | `resend._domainkey` | clave DKIM de Resend (`p=MIGf...`) |
| MX 10 | `send` | `feedback-smtp.eu-west-1.amazonses.com` |
| TXT | `send` | `v=spf1 include:amazonses.com ~all` |
| CNAME | `rsend` | `send.forge.rmta.net` (sin proxy) |

Comprobado: un correo de `dataroom@mnopi.com` llega a la bandeja de entrada de iCloud con DKIM, SPF y DMARC en `pass` (el DMARC de mnopi.com es estricto, `p=reject`).

## Límites del plan gratuito

| Servicio | Límite | Notas |
| --- | --- | --- |
| Workers | 100.000 peticiones/día, **10 ms de CPU** por petición | Marcar un PDF de 26 páginas gastó **80-230 ms** medidos y Cloudflare lo sirvió igual. Si algún día da error 1102, pasar a Workers Paid (5 $/mes) sin cambiar código |
| KV | 1 GB, **25 MiB por fichero**, 1.000 escrituras/día, 100.000 lecturas/día | La subida rechaza ficheros de más de 25 MiB con un mensaje |
| D1 | Límites gratuitos de D1 | Solo fichas: pocos MB |
| Resend | 3.000 correos/mes, **100/día** | Un correo por cada entrada |

## Estructura del código

```
src/index.tsx      rutas: login, sesión, vista del inversor, descargas, admin
src/views.tsx      páginas (JSX de Hono) con el aspecto de mnopi.com
src/watermark.ts   marca de agua en PDF (pdf-lib)
src/mail.ts        envío por la API de Resend
src/i18n.ts        textos es/en (idioma por cookie o Accept-Language)
src/util.ts        hash, tokens, fechas, slugs
src/types.ts       tipos y bindings (DB = D1, FILES = KV)
src/styles.css     Tailwind 4 con los tokens de mnopi.com -> public/app.css
public/            logo, favicon, admin.js (subida por PUT en streaming), robots.txt
migrations/        esquema de D1
wrangler.jsonc     configuración del Worker (ids de D1 y KV, dominio, variables) y entorno "test"
test/worker/       pruebas de lógica y seguridad (Vitest en el motor de Workers)
test/unit/         pruebas de funciones puras (marca de agua leída con pdfjs)
e2e/               pruebas de UI con Playwright, accesibilidad y capturas de referencia (e2e/__screenshots__)
scripts/smoke.mjs  prueba rápida de producción, solo lectura
.github/workflows/ ci.yml (pruebas), deploy.yml (despliegue por etiqueta), smoke.yml (comprobación diaria)
CHANGELOG.md       cambios por versión
```

## Desarrollo

Requisitos: Node 24+, y para desplegar a mano, `wrangler` autenticado en la cuenta de Cloudflare (en el Mac de José ya lo está, con la Global API Key del entorno).

```sh
npm install
npx playwright install chromium            # una vez, para las pruebas de UI
echo 'RESEND_API_KEY=...' > .dev.vars      # solo para `npm run dev` con correo real
npm run db:migrate:local
npm run dev                                 # http://localhost:8787 con datos locales y correo real por Resend
npm run check                               # tipos + Vitest + Playwright (lo mismo que la CI)
```

### Entorno de pruebas

`wrangler.jsonc` tiene un entorno `test` (`--env test`) que usan Vitest y Playwright:

- D1 y KV locales con **ids ficticios**: `wrangler deploy --env test` falla, así que nunca puede tocar producción.
- `ADMIN_EMAILS=admin@example.com` y emails ficticios `@example.com` en todas las pruebas y capturas. Ningún dato real.
- `E2E=1` y el KV `TEST_OUTBOX`: el correo no se envía, se guarda en ese buzón falso, y la ruta `/__test/outbox/{email}` devuelve el último. En producción no existen ni `E2E` ni `TEST_OUTBOX`, la ruta da 404 y la prueba rápida de producción lo comprueba.

## Pruebas

| Comando | Qué prueba | Dónde |
| --- | --- | --- |
| `npm run typecheck` | Tipos del código y de las pruebas | `src/`, `test/` |
| `npm test` | **Lógica y seguridad** (Vitest dentro de workerd, con D1 y KV vacíos en cada prueba): enlace de un solo uso, GET no gasta el enlace, caducidad, máx. 5 enlaces/hora, misma respuesta con o sin acceso, cookie segura, sesiones y tokens solo como hash, sesión caducada, salir; acceso por operación, otra operación da 403, inversor fuera de `/admin`, revocar (y que no quite otras operaciones), alta sin duplicados; CSRF, cabeceras de seguridad, noindex, 404; subir, descargar marcado y sin caché, ver inline, no-PDF idéntico, nombres con acentos, sustituir sin copias, editar, borrar, más de 25 MiB, PDF que no se puede marcar no se sirve, registro; idioma. Marca de agua leída con pdfjs en todas las páginas | `test/worker`, `test/unit` |
| `npm run e2e` | **UI de principio a fin** con Playwright, en escritorio y móvil (Pixel 7), contra `wrangler dev --env test` con datos vacíos: login real con el enlace del buzón falso, crear operación, subir con el selector de ficheros, editar, sustituir, borrar con confirmación, fichero de más de 25 MiB con mensaje, dar y revocar acceso, validación del email, el inversor ve, abre y descarga el PDF con su email en todas las páginas, el CSV idéntico, sin acceso a `/admin`, revocación, enlace usado, idioma y salir. **Accesibilidad** con axe-core en cada pantalla (falla con problemas graves o críticos). **Regresión visual**: captura de cada pantalla comparada con la referencia | `e2e/` |
| `npm run smoke` | **Producción** (solo lectura): portada, CSS, logo, scripts, robots, `/admin` sin sesión, buzón de pruebas desactivado, CSRF | `scripts/smoke.mjs` |

Regresión visual: las capturas se comparan **solo en CI** (Linux), porque las fuentes del Mac dan píxeles distintos. Las referencias están en `e2e/__screenshots__/{escritorio,movil}/`. Si falta una, la CI la crea y la guarda en el repo con un commit automático. Para aceptar un cambio visual a propósito: borrar la captura afectada, hacer push a `main` y la CI genera la nueva. Las fechas se tapan en las capturas y el registro se oculta.

Antes de cambiar algo, comprobar que hay una prueba que lo cubre; si un cambio rompe el acceso o la marca de agua, tiene que fallar una prueba.

## GitHub Actions

| Workflow | Cuándo | Qué hace |
| --- | --- | --- |
| `ci.yml` | push a `main`, pull requests | typecheck, Vitest, Playwright (UI, accesibilidad, capturas). Guarda capturas nuevas en `main`. Si falla, sube el informe de Playwright como artefacto |
| `deploy.yml` | etiqueta `v*` | `ci.yml` completo; comprueba que la etiqueta es la versión de `package.json`; migraciones de D1; `wrangler deploy`; `npm run smoke` |
| `smoke.yml` | cada día 05:17 UTC y a mano | `npm run smoke` contra producción. Si falla, GitHub avisa por correo |

Secretos del repo (Settings → Secrets → Actions): `CLOUDFLARE_API_TOKEN` (token de Cloudflare «github-actions dataroom (deploy)», id `c5317ca6b8914e8200bce996bd36d8b5`, con permisos solo de Workers Scripts, D1, Workers KV, Account Settings y Workers Tail en la cuenta; Workers Routes, Zone y DNS en la zona `mnopi.com`; y User Details y Memberships) y `CLOUDFLARE_ACCOUNT_ID`. La clave de Resend no está en GitHub: vive como secreto del Worker y el despliegue la conserva.

## Publicar una versión

```sh
# 1. Añadir la entrada en CHANGELOG.md
# 2. Subir la versión, crear la etiqueta y empujar: el despliegue es automático
npm version patch -m "v%s"      # o minor / major
git push --follow-tags
# 3. Seguirlo en GitHub → Actions → Deploy
```

Desplegar a mano (si GitHub Actions no está disponible): `npm run deploy && npm run smoke`.

## Consultas útiles en producción

```sh
npx wrangler d1 execute dataroom --remote --command "SELECT * FROM operations"
npx wrangler d1 execute dataroom --remote --command "SELECT at,email,action,detail FROM events ORDER BY id DESC LIMIT 50"
npx wrangler kv key list --namespace-id 35ab1b1f586144af85d71ea5c7ec6c35 --remote
```

## Pendiente / ideas

- La clave de Resend se pasó por un chat: conviene crear otra en Resend, `wrangler secret put RESEND_API_KEY` y actualizar `.dev.vars`.
- Si se quiere caducidad de accesos, NDA aceptado en el primer acceso o permisos por carpeta: no están (no se pidieron).
- En Resend existe también el dominio `fatilum.com` sin verificar, de antes; no lo usa el dataroom.

## Registro de trabajo

- **2026-11-30**
  - Diseño acordado con José (decisiones de arriba).
  - Código con Hono, D1 y R2; probado en local (subir, acceso, descarga con marca, sustituir, revocar, origen ajeno 403, enlace mágico real).
  - Creada la D1 `dataroom` (la primera, en ENAM, se borró vacía y se rehízo en WEUR).
  - Resend: dominio `mnopi.com` creado y verificado; 4 registros DNS añadidos; correo de prueba con DKIM/SPF/DMARC `pass`.
  - Medida la CPU de la marca de agua en un Worker gratuito temporal (`dataroom-cputest`, ya borrado) con PDF de prueba sin contenido real: 81-230 ms, todas las peticiones OK.
  - R2 no se pudo crear: pide activarse en el panel (error 10042). José eligió Workers KV. Creado el espacio KV `dataroom-files`.
- **2026-12-02**
  - Cambiado R2 por KV (límite de 25 MiB por fichero) y probado en local.
  - Desplegado en `dataroom.mnopi.com`; secreto `RESEND_API_KEY` guardado en el Worker.
  - Prueba en producción: login admin por enlace, creada la operación LANBU - Seed, acceso a un inversor de prueba, subida de un PDF de prueba, login del inversor por enlace, descarga con marca `{email} | {fecha} UTC | Confidencial`, sustitución (el inversor vio el nuevo al momento), revocación (pierde el acceso), origen ajeno 403. Borrados después el PDF y el acceso de prueba.
  - Los dos primeros enlaces de admin los usó José al pulsarlos (cada enlace vale una sola vez), lo que confirma el uso único.
  - Limpieza de producción: borrados la ficha del inversor de prueba, los eventos y los enlaces usados de las pruebas. Quedan la operación LANBU - Seed vacía y las sesiones de José.
  - Pruebas automáticas (46 de Vitest y 20 de Playwright, en verde en local), entorno `test` con buzón falso, prueba de producción, versión 0.2.0 con CHANGELOG y GitHub Actions (CI, despliegue por etiqueta y comprobación diaria). Creado el token de Cloudflare para GitHub y guardados los secretos del repo.
  - Comprobado que las pruebas detectan fallos: rompiendo a propósito el control de acceso y el uso único del enlace, fallan 3 pruebas.
  - Publicada la **v0.2.0** con `git tag v0.2.0`: GitHub Actions pasó todas las pruebas, desplegó en Cloudflare con el token (sin migraciones pendientes) y la prueba de producción salió bien. El secreto `RESEND_API_KEY` se conservó y la producción sigue limpia. Las capturas de referencia (7 pantallas en escritorio y móvil) las generó y guardó la CI.
