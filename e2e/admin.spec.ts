// Panel de admin usado con ratón y teclado, como lo usaría José.
import { expect, test } from '@playwright/test'
import { ADMIN_STATE, makePdf, uid } from './helpers'

test.use({ storageState: ADMIN_STATE })

test('crear operación, subir, editar, sustituir y borrar documentos', async ({ page }) => {
  const name = `Operación ${uid()}`
  await page.goto('/admin')
  await page.getByLabel('Nombre').fill(name)
  await page.getByRole('button', { name: 'Crear' }).click()
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()

  // Subir un PDF con el selector de ficheros
  const upload = page.locator('form[data-upload$="/docs"]')
  await upload.getByLabel('Fichero').setInputFiles({ name: 'Presentación inversores.pdf', mimeType: 'application/pdf', buffer: await makePdf(4) })
  await upload.getByLabel('Carpeta').fill('Presentaciones')
  await upload.getByRole('button', { name: 'Subir' }).click()
  const fila = page.locator('li', { hasText: 'Presentaciones / Presentación inversores' })
  await expect(fila).toBeVisible()
  await expect(fila).toContainText('Presentación inversores.pdf')

  // Subir un fichero que no es PDF
  await upload.getByLabel('Fichero').setInputFiles({ name: 'datos.csv', mimeType: 'text/csv', buffer: Buffer.from('a,b\n1,2\n') })
  await upload.getByRole('button', { name: 'Subir' }).click()
  await expect(page.locator('li', { hasText: 'datos.csv' })).toBeVisible()

  // Editar título y carpeta
  await fila.getByText('Editar / sustituir').click()
  const edit = fila.locator('form[data-optional]')
  await edit.getByLabel('Título').fill('Deck inversores')
  await edit.getByLabel('Carpeta').fill('Decks')
  await edit.getByRole('button', { name: 'Guardar' }).click()
  const fila2 = page.locator('li', { hasText: 'Decks / Deck inversores' })
  await expect(fila2).toBeVisible()

  // Sustituir el fichero
  await fila2.getByText('Editar / sustituir').click()
  await fila2.locator('form[data-optional]').getByLabel('Nuevo fichero (sustituye al actual para todos)').setInputFiles({ name: 'Deck v2.pdf', mimeType: 'application/pdf', buffer: await makePdf(2) })
  await fila2.locator('form[data-optional]').getByRole('button', { name: 'Guardar' }).click()
  await expect(page.locator('li', { hasText: 'Deck v2.pdf' })).toBeVisible()
  await expect(page.locator('li', { hasText: 'Presentación inversores.pdf' })).toHaveCount(0)

  // Borrar con confirmación
  const csv = page.locator('li', { hasText: 'datos.csv' })
  await csv.getByText('Borrar').click()
  await csv.getByRole('button', { name: 'Confirmar borrado' }).click()
  await expect(page.locator('li', { hasText: 'datos.csv' })).toHaveCount(0)

  // El registro lo refleja
  const registro = page.locator('table')
  for (const a of ['upload (Presentación inversores.pdf)', 'replace (Deck v2.pdf)', 'delete (datos.csv)']) await expect(registro).toContainText(a)
})

test('un fichero de más de 25 MiB se rechaza con un mensaje visible', async ({ page, request }) => {
  const r = await request.post('/admin/ops', { form: { name: `Grande ${uid()}` }, maxRedirects: 0 })
  await page.goto(r.headers()['location'])
  const upload = page.locator('form[data-upload$="/docs"]')
  await upload.getByLabel('Fichero').setInputFiles({ name: 'grande.bin', mimeType: 'application/octet-stream', buffer: Buffer.alloc(25 * 1024 * 1024 + 1) })
  await upload.getByRole('button', { name: 'Subir' }).click()
  await expect(upload.locator('.upload-msg')).toContainText('25 MiB')
  await expect(upload.getByRole('button', { name: 'Subir' })).toBeEnabled()
})

test('dar y revocar acceso a un inversor', async ({ page, request }) => {
  const r = await request.post('/admin/ops', { form: { name: `Accesos ${uid()}` }, maxRedirects: 0 })
  await page.goto(r.headers()['location'])
  const email = `inv-${uid()}@example.com`
  const dar = page.locator('form[action$="/grants"]')
  await dar.getByLabel('Email').fill(email)
  await dar.getByLabel('Nombre').fill('Ana Prueba')
  await dar.getByLabel('Firma').fill('Fondo Ficticio')
  await dar.getByRole('button', { name: 'Dar acceso' }).click()
  const fila = page.locator('li', { hasText: email })
  await expect(fila).toContainText('Ana Prueba · Fondo Ficticio')
  await expect(fila).toContainText('última actividad nunca')
  await fila.getByRole('button', { name: 'Revocar' }).click()
  await expect(page.locator('li', { hasText: email })).toHaveCount(0)
  await expect(page.locator('table')).toContainText(`revoke (${email})`)
})

test('un email mal escrito no se envía (validación del navegador)', async ({ page, request }) => {
  const r = await request.post('/admin/ops', { form: { name: `Validación ${uid()}` }, maxRedirects: 0 })
  await page.goto(r.headers()['location'])
  const dar = page.locator('form[action$="/grants"]')
  await dar.getByLabel('Email').fill('esto-no-es-email')
  await dar.getByRole('button', { name: 'Dar acceso' }).click()
  expect(await dar.getByLabel('Email').evaluate((el: HTMLInputElement) => el.validity.valid)).toBe(false)
})
