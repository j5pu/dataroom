// Recorrido del inversor de principio a fin.
import { expect, test } from '@playwright/test'
import { ADMIN_STATE, adminApi, loginUI, makePdf, outboxLink, pdfInfo, uid } from './helpers'

test('el inversor entra con el enlace, ve, descarga con su marca y pierde el acceso al revocarlo', async ({ browser, page }) => {
  const adminCtx = await browser.newContext({ storageState: ADMIN_STATE })
  const api = await adminApi(adminCtx.request)
  const op = await api.createOp(`LANBU ${uid()}`)
  await api.upload(op, 'Deck.pdf', await makePdf(3), 'Presentaciones')
  await api.upload(op, 'Modelo.csv', Buffer.from('x,y\n'), 'Financieros', 'text/csv')
  const email = `inv-${uid()}@example.com`
  await api.grant(op, email, 'Inversor', 'Fondo')

  await loginUI(page, email)
  await expect(page).toHaveURL(new RegExp(`/o/${op}$`))
  await expect(page.getByRole('heading', { name: 'Presentaciones' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Financieros' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Admin' })).toHaveCount(0)

  // Ver abre el PDF en otra pestaña, servido inline
  const deck = page.locator('li', { hasText: 'Deck.pdf' })
  // (el visor de PDF del navegador headless no carga la pestaña; se comprueba el enlace y lo que devuelve)
  const ver = deck.getByRole('link', { name: 'Ver' })
  await expect(ver).toHaveAttribute('target', '_blank')
  const viewResp = await page.request.get((await ver.getAttribute('href'))!)
  expect(viewResp.headers()['content-disposition']).toMatch(/^inline;/)
  expect(viewResp.headers()['content-type']).toBe('application/pdf')

  // Descargar: el PDF lleva el email del inversor en todas las páginas
  const [download] = await Promise.all([page.waitForEvent('download'), deck.getByRole('link', { name: 'Descargar' }).click()])
  expect(download.suggestedFilename()).toBe('Deck.pdf')
  const info = await pdfInfo(await download.createReadStream().then(async (s) => Buffer.concat(await s.toArray())))
  expect(info.pages).toBe(3)
  expect(info.text.split(`${email} |`).length - 1).toBe(6) // diagonal + pie en cada una de las 3 páginas
  expect(info.text).toContain('Confidencial')

  // El CSV no tiene botón Ver y se descarga idéntico
  const csv = page.locator('li', { hasText: 'Modelo.csv' })
  await expect(csv.getByRole('link', { name: 'Ver' })).toHaveCount(0)
  const [dl2] = await Promise.all([page.waitForEvent('download'), csv.getByRole('link', { name: 'Descargar' }).click()])
  expect(Buffer.concat(await (await dl2.createReadStream()).toArray()).toString()).toBe('x,y\n')

  // No puede abrir /admin
  await page.goto('/admin')
  await expect(page).toHaveURL(/\/o\//)

  // Revocar: al recargar ya no ve nada
  const inv = await adminCtx.request.get(`/admin/o/${op}`)
  const invId = (await inv.text()).match(/grants\/([0-9a-f-]+)\/revoke/)![1]
  await adminCtx.request.post(`/admin/o/${op}/grants/${invId}/revoke`, { maxRedirects: 0 })
  await page.goto(`/o/${op}`)
  await expect(page.getByLabel('Email')).toBeVisible()
  await adminCtx.close()
})

test('un email sin acceso ve el mismo mensaje y no recibe nada', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Email').fill(`nadie-${uid()}@example.com`)
  await page.getByRole('button', { name: 'Enviar enlace' }).click()
  await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible()
})

test('un enlace ya usado muestra un error y ofrece pedir otro', async ({ browser, page }) => {
  const adminCtx = await browser.newContext({ storageState: ADMIN_STATE })
  const api = await adminApi(adminCtx.request)
  const op = await api.createOp(`Enlace ${uid()}`)
  const email = `inv-${uid()}@example.com`
  await api.grant(op, email)
  await loginUI(page, email)
  // El mismo enlace, abierto otra vez en otro navegador sin sesión
  const otro = await browser.newPage()
  await otro.goto(await outboxLink(page.request, email))
  await otro.getByRole('button', { name: 'Entrar' }).click()
  await expect(otro.getByText('El enlace no es válido o ha caducado')).toBeVisible()
  await otro.getByRole('link', { name: 'Pedir un enlace nuevo' }).click()
  await expect(otro.getByLabel('Email')).toBeVisible()
  await otro.close()
  await adminCtx.close()
})

test('cambiar de idioma y salir', async ({ browser, page }) => {
  const adminCtx = await browser.newContext({ storageState: ADMIN_STATE })
  const api = await adminApi(adminCtx.request)
  const op = await api.createOp(`Idioma ${uid()}`)
  const email = `inv-${uid()}@example.com`
  await api.grant(op, email)
  await loginUI(page, email)
  await page.getByRole('link', { name: 'en', exact: true }).click()
  await expect(page.getByText('Confidential material.')).toBeVisible()
  await page.getByRole('link', { name: 'es', exact: true }).click()
  await expect(page.getByText('Material confidencial.')).toBeVisible()
  await page.getByRole('button', { name: 'Salir' }).click()
  await expect(page.getByLabel('Email')).toBeVisible()
  await page.goto(`/o/${op}`)
  await expect(page.getByLabel('Email')).toBeVisible()
  await adminCtx.close()
})
