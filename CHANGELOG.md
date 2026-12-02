# Cambios

Formato: una entrada por versión publicada (`vX.Y.Z`), la más reciente arriba. Cada etiqueta despliega sola en producción (ver README, «Publicar una versión»).

## 0.2.1 (2026-12-02)

- README: registro de la publicación de la v0.2.0. Sin cambios en la aplicación.

## 0.2.0 (2026-12-02)

- Ficheros en Workers KV en lugar de R2 (máx. 25 MiB por fichero; más grande se rechaza con un mensaje).
- Pruebas automáticas: lógica y seguridad con Vitest en el motor de Workers, UI de principio a fin con Playwright en escritorio y móvil, accesibilidad con axe-core y regresión visual por capturas.
- GitHub Actions: pruebas en cada push, despliegue automático al etiquetar una versión y comprobación diaria de producción.
- Entorno `test` en `wrangler.jsonc` con buzón de correo falso, para probar el login sin enviar correos.
- Formularios del panel con etiquetas asociadas a cada campo (accesibilidad).

## 0.1.0 (2026-11-30)

- Primera versión: operaciones, documentos únicos, acceso por operación, login con enlace mágico desde `dataroom@mnopi.com`, marca de agua en PDF, registro de accesos y panel admin, con el aspecto de mnopi.com.
