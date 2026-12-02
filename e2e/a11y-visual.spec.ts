// Accesibilidad (axe-core) y regresión visual de cada pantalla.
// Las capturas solo se comparan en CI (Linux); en local se comprueba la accesibilidad.
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ADMIN_STATE, adminApi, loginUI, makePdf } from './helpers'

const CI = !!process.env.CI

async function check(page: Page, name: string) {
  const axe = await new AxeBuilder({ page }).analyze()
  const graves = axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  expect(graves.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([])
  if (CI) await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: true, mask: [page.locator('time')] })
}

test('pantallas públicas', async ({ page }) => {
  await page.goto('/')
  await check(page, 'login')
  await page.getByLabel('Email').fill('visual-nadie@example.com')
  await page.getByRole('button', { name: 'Enviar enlace' }).click()
  await check(page, 'revisa-tu-correo')
  await page.goto('/auth?t=inventado')
  await check(page, 'confirmar-entrada')
  await page.getByRole('button', { name: 'Entrar' }).click()
  await check(page, 'enlace-no-valido')
  await page.goto('/no-existe')
  await check(page, 'no-encontrado')
})

test('pantallas del inversor y del admin', async ({ browser, page }) => {
  const adminCtx = await browser.newContext({ storageState: ADMIN_STATE })
  const api = await adminApi(adminCtx.request)
  const proyecto = test.info().project.name
  const op = await api.createOp(`Operación visual ${proyecto}`)
  await api.upload(op, 'Presentación.pdf', await makePdf(1), 'Presentaciones')
  await api.upload(op, 'Modelo financiero.csv', Buffer.from('x\n'), 'Financieros', 'text/csv')
  const email = `inversor.visual.${proyecto}@example.com`
  await api.grant(op, email, 'Ana Visual', 'Fondo Ficticio')

  await loginUI(page, email)
  await expect(page).toHaveURL(new RegExp(`/o/${op}$`))
  await check(page, 'inversor-operacion')

  const admin = await adminCtx.newPage()
  await admin.goto(`/admin/o/${op}`)
  // el registro cambia en cada ejecución (fechas, número de eventos): se oculta en la captura
  await admin.locator('section', { hasText: 'Registro' }).evaluate((el) => (el.style.visibility = 'hidden'))
  await check(admin, 'admin-operacion')
  await adminCtx.close()
})
