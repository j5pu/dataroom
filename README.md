# dataroom

Data room de mnopi para inversores: `https://dataroom.mnopi.com`.

Cloudflare Workers (plan gratuito) + [Hono](https://hono.dev) + D1 (fichas) + R2 (ficheros) + Resend (enlaces de acceso desde `dataroom@mnopi.com`). Estilo copiado de mnopi.com (repo `j5pu/fatilum`).

## Cómo funciona

- **Operaciones** (p. ej. `lanbu-seed`). Cada documento existe **una sola vez** en R2, bajo `{operación}/{id}`. Sustituirlo sobrescribe ese objeto: todos los inversores ven la versión nueva y no se guardan versiones.
- **Acceso por operación**: un inversor con acceso ve todo lo que haya en la operación, también lo que se suba después.
- **Login sin contraseña**: el inversor escribe su email; si tiene acceso, recibe un enlace de un solo uso (15 min) y la sesión dura 30 días. La respuesta es la misma tenga o no acceso. Máximo 5 enlaces por hora y email.
- **Marca de agua**: los PDF se marcan al servirlos con `email | fecha UTC | Confidencial` (diagonal y pie de página). Si no se puede marcar, no se sirve. Los demás formatos se descargan tal cual.
- **Registro**: login, vista, descarga, subida, sustitución, borrado, alta y revocación, con IP y país.
- **Admin**: los emails de `ADMIN_EMAILS` (`jose@mnopi.com`). Panel en `/admin`.

## Desarrollo

```sh
npm install
npm run db:migrate:local
echo 'RESEND_API_KEY=...' > .dev.vars
npm run dev            # http://localhost:8787 (D1 y R2 locales)
npm run typecheck
```

## Despliegue

```sh
npx wrangler r2 bucket create dataroom     # una vez (R2 debe estar activado en la cuenta)
npm run db:migrate                         # migraciones en D1 remoto
npx wrangler secret put RESEND_API_KEY     # una vez
npm run deploy
```

## Límites del plan gratuito

El Worker gratuito tiene 10 ms de CPU por petición. Marcar un PDF de ~26 páginas consume 80-230 ms de CPU medidos; hoy Cloudflare lo sirve, pero queda fuera del límite nominal. Si empezara a fallar (error 1102), la salida es Workers Paid (5 $/mes).
