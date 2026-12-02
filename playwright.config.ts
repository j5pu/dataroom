// Pruebas de UI de principio a fin contra `wrangler dev --env test` (D1 y KV locales, buzón de correo falso).
// Cada ejecución arranca con datos vacíos (.wrangler/e2e se borra en e2e:server).
// Las capturas de regresión visual solo se comparan en Linux (CI), donde están las referencias.
import { defineConfig, devices } from '@playwright/test'

const CI = !!process.env.CI

export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  retries: CI ? 1 : 0,
  reporter: CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  globalSetup: './e2e/global-setup.ts',
  use: { baseURL: 'http://localhost:8787', locale: 'es-ES', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  snapshotPathTemplate: '{testDir}/__screenshots__/{projectName}/{arg}{ext}',
  updateSnapshots: CI ? 'missing' : 'none',
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: 'disabled' } },
  projects: [
    { name: 'escritorio', use: { ...devices['Desktop Chrome'] } },
    { name: 'movil', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'npm run e2e:server',
    url: 'http://localhost:8787',
    reuseExistingServer: false,
    timeout: 180_000,
  },
})
