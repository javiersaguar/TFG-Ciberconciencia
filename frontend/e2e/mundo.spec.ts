/** El mundo: el flujo de alertas y el ataque visto desde fuera, en el globo y en el mapa. */
import { expect, test, type Page } from '@playwright/test'

// Sin API, para que no dependa de que haya bases de datos: se responde lo mismo que el portal compilado.
test.beforeEach(({ page }) => page.route('**/api/**', (ruta) => ruta.fulfill({ contentType: 'text/html', body: '<!doctype html>' })))

const vigilar = (page: Page) => {
  const errores: string[] = []
  page.on('pageerror', (e) => errores.push(e.message))
  return errores
}
const panel = (page: Page) => page.getByRole('complementary', { name: 'Alertas del flujo' })
const lista = (page: Page) => panel(page).getByRole('list', { name: 'Últimas alertas' })
const mundo = (page: Page) => page.getByRole('region', { name: 'El mundo' })

test('el flujo se mueve, se para de verdad y sigue donde estaba', async ({ page }) => {
  const errores = vigilar(page)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/mapa?vista=plano')
  const traza = page.locator('.mundo-traza').first().locator('.mundo-cabeza')
  const antes = await traza.getAttribute('transform')
  await expect.poll(() => traza.getAttribute('transform')).not.toBe(antes)

  await page.getByRole('button', { name: 'Pausar' }).click()
  const reloj = page.getByTitle('Hora del flujo')
  const [hora, sitio] = [await reloj.textContent(), await traza.getAttribute('transform')]
  await page.waitForTimeout(1200)
  expect(await reloj.textContent()).toBe(hora)
  expect(await traza.getAttribute('transform')).toBe(sitio)

  await page.getByRole('button', { name: 'Reanudar' }).click()
  await expect.poll(() => reloj.textContent()).not.toBe(hora)
  await page.getByRole('button', { name: /^Velocidad ×1/ }).click()
  await expect(page.getByRole('button', { name: /^Velocidad ×2/ })).toBeVisible()
  expect(errores).toEqual([])
})

test('una alerta elegida se queda fija, y los filtros llegan hasta el vacío', async ({ page }) => {
  const externas: string[] = []
  page.on('request', (r) => /^https?:/.test(r.url()) && !r.url().startsWith('http://127.0.0.1:4173') && externas.push(r.url()))
  await page.goto('/mapa?vista=plano')
  await page.getByRole('button', { name: 'Pausar' }).click()
  await lista(page).getByRole('button').first().click()
  await expect(panel(page).getByText('Sensor')).toBeVisible()
  const ficha = await panel(page).textContent()
  await page.getByRole('button', { name: 'Reanudar' }).click()
  await page.waitForTimeout(1600)
  expect(await panel(page).textContent()).toBe(ficha)
  await expect(page.locator('.mundo-traza[aria-pressed="true"]')).toHaveCount(1)
  await page.keyboard.press('Escape')

  await panel(page).getByRole('combobox', { name: 'Gravedad' }).selectOption('critical')
  await expect(page).toHaveURL(/nivel=critical/)
  await panel(page).getByRole('combobox', { name: 'País' }).selectOption('CAN')
  await expect(panel(page).getByText('En el último minuto ninguna alerta coincide con los filtros.')).toBeVisible()
  await panel(page).getByRole('button', { name: 'Quitar filtros' }).click()
  await expect(lista(page).getByRole('button').first()).toBeVisible()
  expect(externas).toEqual([])
})

test('con movimiento reducido no vuela nada, y una traza se elige con el teclado', async ({ page }) => {
  await page.goto('/mapa?vista=plano')
  await page.getByRole('button', { name: 'Pausar' }).click()
  const trazas = page.locator('.mundo-traza')
  for (const cabeza of await trazas.locator('.mundo-cabeza').all()) await expect(cabeza).toHaveCSS('opacity', '0')
  await trazas.first().focus()
  await page.keyboard.press('Enter')
  await expect(panel(page).getByRole('button', { name: 'Volver' })).toBeVisible()
  await page.getByRole('button', { name: 'Reiniciar' }).click()
  await expect(lista(page).getByRole('button')).toHaveCount(1)
})

test('el resumen no descarga el código del mundo ni su cartografía', async ({ page }) => {
  const recursos: string[] = []
  page.on('request', (r) => recursos.push(r.url()))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Resumen', level: 1 })).toBeAttached()
  expect(recursos.filter((url) => /PaginaMundo|Globo-|tierra/i.test(url))).toEqual([])
})

test('el globo enseña lo mismo que el mapa, se maneja con los botones y se recuerda', async ({ page }) => {
  // Sin gráfica (el Chromium de las pruebas), el globo tarda unos segundos en pintar la primera vez.
  test.setTimeout(90_000)
  const errores = vigilar(page)
  await page.goto('/mapa?vista=plano')
  await page.getByRole('radiogroup', { name: 'Cómo se ve el mundo' }).getByRole('radio', { name: 'Globo' }).click()
  await expect(mundo(page).locator('canvas')).toBeVisible({ timeout: 20_000 })
  await page.getByRole('button', { name: 'Pausar' }).click()
  await expect(mundo(page).getByRole('img', { name: /^El flujo de alertas, con \d+ trazas?: de / })).toBeAttached()
  await lista(page).getByRole('button').first().click()
  await expect(panel(page).getByRole('button', { name: 'Volver' })).toBeVisible()
  const camara = mundo(page).getByRole('group', { name: 'Cámara' })
  for (const mando of ['Acercar', 'Alejar', 'Mover hacia el norte', 'Mover hacia el oeste']) await camara.getByRole('button', { name: mando }).click()
  await camara.getByRole('button', { name: 'Ver todo el mundo' }).click()
  await expect(lista(page)).toBeVisible()

  await page.goto('/mapa')
  await expect(mundo(page).locator('canvas')).toBeVisible({ timeout: 20_000 })
  expect(errores).toEqual([])
})

test('el ataque se cuenta por lo que cruza la frontera, y lleva a la red por dentro', async ({ page }) => {
  await page.goto('/mapa?ver=ataque&t=90&vista=plano')
  await expect(mundo(page).getByRole('status')).toContainText('Propiedad intelectual de I+D robada')
  const conexiones = page.getByRole('list', { name: 'Conexiones con el exterior' })
  await expect(conexiones.getByRole('button')).toHaveCount(3)
  await conexiones.getByRole('button', { name: /Fráncfort/ }).click()
  await page.getByRole('link', { name: 'Ver este paso en la red' }).click()
  await expect(page).toHaveURL(/\/conciencia\?/)
  await expect(page.getByRole('region', { name: 'La red de Helios Farmacéutica' })).toBeVisible()
})
