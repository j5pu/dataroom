// Pruebas con Vitest en dos proyectos:
// - worker: la app entera dentro del motor real de Workers (workerd/Miniflare), con D1 y KV locales
//   del entorno "test" de wrangler.jsonc. Cada prueba tiene su propio almacenamiento aislado.
// - unit: funciones puras en Node (marca de agua leída con pdfjs).
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'

export default defineConfig(async () => {
  const migrations = await readD1Migrations('./migrations')
  return {
    test: {
      projects: [
        {
          plugins: [
            cloudflareTest({
              wrangler: { configPath: './wrangler.jsonc', environment: 'test' },
              miniflare: { bindings: { TEST_MIGRATIONS: migrations } },
            }),
          ],
          test: { name: 'worker', include: ['test/worker/**/*.test.ts'], setupFiles: ['test/worker/setup.ts'] },
        },
        { test: { name: 'unit', include: ['test/unit/**/*.test.ts'], environment: 'node' } },
      ],
    },
  }
})
