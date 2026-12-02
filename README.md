# dataroom

Data room de mnopi para que los inversores accedan a la documentación de las operaciones. En producción en **https://dataroom.mnopi.com**.

Este README es también el cuaderno del proyecto: quien lo retome (otra persona u otro chat) debe poder seguir solo con lo que hay aquí. Al cambiar algo, actualizar la sección que corresponda y el **Registro de trabajo** del final.

## Estado actual

- **Desplegado y funcionando** en el plan gratuito de Cloudflare.
- Operación **LANBU - Seed** (`lanbu-seed`) dada de alta y **vacía**: 0 documentos, 0 inversores con acceso. Los ficheros los sube José desde `/admin`.
- Probado en producción de principio a fin (ver Registro de trabajo, 2026-12-02).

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
| Worker | Cloudflare, cuenta `78115046e928313b3b5a9b7550afaf28` (j5pu@icloud.com), plan gratuito | nombre `dataroom` |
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
wrangler.jsonc     configuración del Worker (ids de D1 y KV, dominio, variables)
```

## Desarrollo y despliegue

Requisitos: Node 24+, `wrangler` autenticado en la cuenta de Cloudflare (en el Mac de José ya lo está, con la Global API Key del entorno).

```sh
npm install
npm run db:migrate:local
echo 'RESEND_API_KEY=...' > .dev.vars      # clave de Resend
npm run dev                                 # http://localhost:8787, D1 y KV locales
npm run typecheck
npm run deploy                              # compila el CSS y despliega
npm run db:migrate                          # solo si hay migraciones nuevas
npx wrangler secret put RESEND_API_KEY      # solo si cambia la clave
```

Para probar en local sin correo se puede insertar una sesión en la D1 local (`sessions.id_hash` = SHA-256 del valor de la cookie `dr_session`).

Consultas útiles en producción:

```sh
npx wrangler d1 execute dataroom --remote --command "SELECT * FROM operations"
npx wrangler d1 execute dataroom --remote --command "SELECT at,email,action,detail FROM events ORDER BY id DESC LIMIT 50"
npx wrangler kv key list --namespace-id 35ab1b1f586144af85d71ea5c7ec6c35 --remote
```

## Pendiente / ideas

- La clave de Resend se pasó por un chat: conviene crear otra en Resend, `wrangler secret put RESEND_API_KEY` y actualizar `.dev.vars`.
- En la tabla `investors` queda la ficha de prueba `j5pu@icloud.com` sin ningún acceso; no ve nada. El registro conserva los eventos de las pruebas del 2026-12-02.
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
  - Prueba en producción: login admin por enlace, creada la operación LANBU - Seed, acceso a un inversor de prueba, subida de un PDF de prueba, login del inversor por enlace, descarga con marca `j5pu@icloud.com | 2026-12-02 15:53 UTC | Confidencial`, sustitución (el inversor vio el nuevo al momento), revocación (pierde el acceso), origen ajeno 403. Borrados después el PDF y el acceso de prueba.
  - Los dos primeros enlaces de admin los usó José al pulsarlos (cada enlace vale una sola vez), lo que confirma el uso único.
