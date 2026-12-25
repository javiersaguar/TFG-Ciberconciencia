/**
 * Recorrido del portal en un navegador de verdad: el menú y los submenús, el tema (recordado y sin parpadeo), la red en
 * 3D y en plano, la simulación, el grafo de ataque, la cronología, los incidentes, las alertas, el plan, la matriz, los
 * actores, los indicadores, la búsqueda, el Copiloto, la presentación, capturas de cada pantalla en los dos temas y el
 * peso de la primera carga. El mundo tiene su propio fichero (`mundo.spec.ts`).
 *
 * Corre en los tres anchos de `playwright.config.ts`. Va sin API, para no depender de que haya bases de datos; con
 * `E2E_API=1` se comprueba además que las pantallas leen la API que haya detrás de `TFG_API`.
 */
import { expect, test, type Page } from '@playwright/test'

const SECCIONES = [
  ['Situación', [['Resumen', '/'], ['Red', '/conciencia'], ['Mundo', '/mapa']]],
  ['Investigación', [['Incidentes', '/incidentes'], ['Alertas', '/alertas'], ['Grafo', '/ataque'], ['Cronología', '/cronologia']]],
  ['Respuesta', [['Plan', '/respuesta'], ['Copiloto', '/copiloto']]],
  ['Amenazas', [['Matriz ATT&CK', '/attack'], ['Actores', '/inteligencia'], ['Informes', '/informes'], ['Indicadores', '/indicadores']]],
  ['Plataforma', [['Flujo de datos', '/grafo'], ['Observabilidad', '/observabilidad'], ['Evaluación', '/evaluacion'], ['Proyecto', '/proyecto']]],
] as const
const RUTAS = SECCIONES.flatMap(([, apartados]) => apartados.map(([titulo, ruta]) => ({ titulo, ruta })))

const NEWYORK = 'e29e7a29b586626ae6b4680ad11a5651'

const conApi = process.env.E2E_API === '1'
test.beforeEach(async ({ page }) => {
  // Se responde lo mismo que el portal compilado cuando no hay nada detrás.
  if (!conApi) await page.route('**/api/**', (ruta) => ruta.fulfill({ contentType: 'text/html', body: '<!doctype html>' }))
})

/** Lo que la página escribe en la consola como error y las excepciones que lanza. */
function vigilarErrores(page: Page): string[] {
  const errores: string[] = []
  page.on('console', (m) => m.type() === 'error' && errores.push(m.text()))
  page.on('pageerror', (e) => errores.push(e.message))
  return errores
}

const menu = (page: Page) => page.getByRole('navigation', { name: 'Secciones' })
const pagina = (page: Page, titulo: string) => expect(page.getByRole('heading', { level: 1, name: titulo, exact: true })).toBeAttached()
/** Los datos ya están: no queda ningún hueco de carga. */
const cargada = (page: Page) => expect(page.locator('.hueco')).toHaveCount(0, { timeout: 20_000 })
const sinWebGL = (page: Page) =>
  page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, tipo: string, ...resto: unknown[]) {
      return /webgl/.test(tipo) ? null : (original as (...a: unknown[]) => RenderingContext | null).call(this, tipo, ...resto)
    } as typeof original
  })

/* --- Moverse por el portal ------------------------------------------------------------------------------------ */

test('el menú lleva a las cinco secciones y el submenú a sus apartados, sin errores', async ({ page }) => {
  test.setTimeout(90_000)
  const errores = vigilarErrores(page)
  await sinWebGL(page)
  await page.goto('/')
  for (const [seccion, apartados] of SECCIONES) {
    await menu(page).getByRole('link', { name: seccion }).click()
    await expect(menu(page).getByRole('link', { name: seccion })).toHaveAttribute('aria-current', 'true')
    for (const [titulo, ruta] of apartados) {
      await page.getByRole('navigation', { name: `Apartados de ${seccion}` }).getByRole('link', { name: titulo, exact: true }).click()
      await expect(page).toHaveURL((u) => u.pathname === ruta)
      await pagina(page, titulo)
    }
  }
  expect(errores).toEqual([])
})

test('el ataque elegido se conserva al cambiar de apartado', async ({ page }) => {
  await page.goto('/cronologia?caso=dia1')
  await cargada(page)
  await page.getByRole('navigation', { name: 'Apartados de Investigación' }).getByRole('link', { name: 'Alertas' }).click()
  await expect(page).toHaveURL(/\/alertas\?caso=dia1/)
  await expect(page.getByRole('radio', { name: /^Todas\s*67/ })).toBeVisible()
})

test('el tema cambia, se recuerda al recargar y se aplica antes del primer pintado', async ({ page }) => {
  // Antes de cualquier script de la página: anota la clase de <html> en cuanto aparece <body> (el primer pintado).
  await page.addInitScript(() => {
    new MutationObserver((_c, observador) => {
      if (document.body) {
        ;(window as unknown as { claseAlPintar: string }).claseAlPintar = document.documentElement.className
        observador.disconnect()
      }
    }).observe(document, { childList: true, subtree: true })
  })
  await page.goto('/proyecto')
  const html = page.locator('html')
  await expect(html).not.toHaveClass(/dark/)
  await page.getByRole('button', { name: 'Cambiar a modo oscuro' }).click()
  await expect(html).toHaveClass(/dark/)

  await page.reload()
  await expect(html).toHaveClass(/dark/)
  expect(await page.evaluate(() => (window as unknown as { claseAlPintar: string }).claseAlPintar)).toContain('dark')
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#0e131a')

  // También con el menú plegado, y vuelta al claro.
  await page.getByRole('button', { name: 'Plegar el menú' }).click()
  await page.getByRole('button', { name: 'Cambiar a modo claro' }).click()
  await expect(html).not.toHaveClass(/dark/)
  await page.reload()
  await expect(html).not.toHaveClass(/dark/)
})

test('Ctrl+K busca una técnica por su nombre y salta a la matriz', async ({ page }) => {
  await page.goto('/')
  await cargada(page)
  await page.keyboard.press('Control+k')
  await page.getByRole('combobox', { name: 'Buscar en el portal' }).fill('lsass memory')
  await expect(page.getByRole('option').first()).toContainText('T1003.001')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/attack\?.*tecnica=T1003\.001/)
  await expect(page.getByRole('complementary', { name: 'Ficha de la técnica' })).toContainText('LSASS Memory')
})

/* --- La red --------------------------------------------------------------------------------------------------- */

test('la red en 3D: se elige un equipo, se retrocede en el tiempo y el plano dice lo mismo', async ({ page }) => {
  // Sin gráfica (el Chromium de las pruebas), la maqueta tarda unos segundos en pintar la primera vez.
  test.setTimeout(90_000)
  const errores = vigilarErrores(page)
  await page.goto('/conciencia')
  const red = page.getByRole('region', { name: /^La red de/ })
  const panel = page.getByRole('complementary', { name: 'Qué pasa en la red' })
  await expect(red.locator('canvas')).toBeVisible({ timeout: 30_000 })
  await expect(red.getByRole('img', { name: /^Maqueta de la red\./ })).toBeAttached()
  await expect(red.getByRole('status')).toContainText('El atacante ha tomado el controlador de dominio y 2 equipos más')

  await red.getByRole('button', { name: /^UTICA/ }).click()
  await expect(page).toHaveURL(/equipo=/)
  await expect(panel.getByRole('heading', { name: 'UTICA' })).toBeVisible()

  await page.goto('/conciencia?t=07:57:00&vista=plano')
  await expect(red.getByRole('button', { name: /^NEWYORK/ })).toBeVisible()
  await expect(red.getByRole('button', { name: /^NEWYORK.*tomado/i })).toHaveCount(0)
  expect(errores).toEqual([])
})

test('la red: sin WebGL no se ofrece el 3D y se ve en plano', async ({ page }) => {
  await sinWebGL(page)
  await page.goto('/conciencia?vista=3d')
  const red = page.getByRole('region', { name: /^La red de/ })
  await expect(red.getByRole('button', { name: /^UTICA/ })).toBeVisible()
  await expect(red.locator('canvas')).toHaveCount(0)
})

test('la red: aislar los equipos tomados corta los caminos', async ({ page }) => {
  await sinWebGL(page)
  const red = page.getByRole('region', { name: /^La red de/ })
  await page.goto('/conciencia?t=08:04:25&ver=medidas&medidas=ninguna')
  await expect(red.getByRole('status')).not.toBeEmpty()
  await expect(red.getByRole('status')).not.toContainText('no puede avanzar más')
  await page.goto('/conciencia?t=08:04:25&ver=medidas&medidas=aislar:UTICA')
  await expect(red.getByRole('status')).toContainText('no puede avanzar más')
})

test('la simulación avanza, se acelera y una medida aplicada cuenta', async ({ page }) => {
  await sinWebGL(page)
  await page.goto('/conciencia?caso=helios')
  const barra = page.getByRole('group', { name: 'Momento de la simulación' })
  await barra.getByRole('button', { name: /^Simular/ }).click()
  await barra.getByRole('button', { name: /^Velocidad ×1/ }).click()
  await barra.getByRole('button', { name: /^Velocidad ×2/ }).click()
  const panel = page.getByRole('complementary', { name: 'Qué pasa en la red' })
  await panel.getByRole('radio', { name: 'Medidas' }).click()
  await panel.getByRole('button', { name: 'Aplicar' }).first().click({ timeout: 20_000 })
  await expect(panel.getByRole('heading', { name: /^Aplicadas/ })).toBeVisible()
})

/* --- Investigar ------------------------------------------------------------------------------------------------ */

test('grafo de ataque: filtros, selección con ratón y con teclado, y pasos', async ({ page }) => {
  const errores = vigilarErrores(page)
  await page.goto('/ataque?caso=dia1')
  const incidentes = page.locator('.react-flow__node[data-id^="camp-"]')
  await expect(incidentes).toHaveCount(4)
  const leyenda = page.getByRole('group', { name: 'En qué se basa cada relación' })
  await leyenda.getByRole('button', { name: 'Deducido' }).click()
  await expect(incidentes).toHaveCount(0)
  await leyenda.getByRole('button', { name: 'Deducido' }).click()
  await expect(incidentes).toHaveCount(4)

  await page.locator('.react-flow__node[data-id="host-nashua"]').focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('region', { name: 'Detalle' }).getByRole('heading', { name: 'NASHUA' })).toBeVisible()
  await expect(page).toHaveURL(/sel=host-nashua/)
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'Paso siguiente' }).click()
  await expect(page.getByRole('group', { name: 'Secuencia del ataque' }).locator('[aria-current]')).toHaveCount(1)
  expect(errores).toEqual([])
})

test('grafo de ataque: se reproduce y se puede pausar', async ({ page }) => {
  await page.goto('/ataque')
  await expect(page.locator('.react-flow__node').first()).toBeVisible()
  const secuencia = page.getByRole('group', { name: 'Secuencia del ataque' })
  await secuencia.getByRole('button', { name: 'Reproducir' }).click()
  const actual = secuencia.locator('[aria-current]')
  const primero = await actual.textContent()
  await expect(actual).not.toHaveText(primero!, { timeout: 8000 })
  await secuencia.getByRole('button', { name: 'Pausar' }).click()
  await expect(secuencia.getByRole('button', { name: /^(Reproducir|Seguir|Reanudar)$/ })).toBeVisible()
})

/** Lo que se sale del lienzo del grafo o queda debajo de sus botones. */
const fueraDelLienzo = (page: Page) =>
  page.evaluate(() => {
    const lienzo = document.querySelector('.react-flow')!.getBoundingClientRect()
    const botones = [...document.querySelectorAll('[aria-label="Zoom del grafo"], [aria-label="En qué se basa cada relación"]')].map((g) => g.getBoundingClientRect())
    const fallos: string[] = []
    for (const n of document.querySelectorAll<HTMLElement>('.react-flow__node')) {
      const r = n.getBoundingClientRect()
      const id = n.dataset.id ?? '?'
      if (r.left < lienzo.left - 1 || r.right > lienzo.right + 1 || r.top < lienzo.top - 1 || r.bottom > lienzo.bottom + 1) fallos.push(`${id} fuera del lienzo`)
      if (botones.some((b) => r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top)) fallos.push(`${id} bajo los botones`)
    }
    return fallos
  })

test('grafo de ataque: todo queda dentro del lienzo, también al cambiar el tamaño de la ventana', async ({ page }) => {
  await page.goto('/ataque')
  await expect(page.locator('.react-flow__node').first()).toBeVisible()
  await expect.poll(() => fueraDelLienzo(page)).toEqual([])
  const tamano = page.viewportSize()!
  await page.setViewportSize({ width: tamano.width - 160, height: tamano.height - 80 })
  await expect.poll(() => fueraDelLienzo(page)).toEqual([])
})

test('cronología: arrastrar sobre el gráfico acerca ese tramo, y las horas del eje no se pisan', async ({ page }) => {
  await page.goto('/cronologia')
  const detalle = page.getByRole('complementary', { name: 'Detalle' })
  await expect(detalle).toContainText('360 alertas en 38 min 32 s')
  const grafico = page.getByRole('region', { name: 'Carriles por equipo' }).getByRole('img', { name: /alertas por equipo/ })
  const caja = (await grafico.boundingBox())!
  await page.mouse.move(caja.x + caja.width * 0.45, caja.y + 12)
  await page.mouse.down()
  await page.mouse.move(caja.x + caja.width * 0.6, caja.y + 20, { steps: 6 })
  await page.mouse.up()
  await expect(page).toHaveURL(/desde=.*hasta=/)
  await expect(detalle).not.toContainText('360 alertas')
  for (const ruta of ['/cronologia', '/cronologia?desde=08:00&hasta=08:09', '/cronologia?desde=08:00&hasta=08:01']) {
    await page.goto(ruta)
    const horas = grafico.locator('text').filter({ hasText: /^\d\d:\d\d(:\d\d)?$/ })
    await expect(horas.first()).toBeVisible()
    const cajas = (await horas.evaluateAll((ts) => ts.map((t) => t.getBoundingClientRect()).map((r) => ({ x: r.x, fin: r.right })))).sort((a, b) => a.x - b.x)
    for (let i = 1; i < cajas.length; i++) expect(cajas[i].x, `${ruta}: hora ${i}`).toBeGreaterThanOrEqual(cajas[i - 1].fin)
  }
})

test('incidentes: el elegido se abre al lado, cabe en la pantalla y lleva al plan', async ({ page }) => {
  await page.goto('/incidentes')
  await expect(page.getByRole('radio', { name: /^Todos\s*69/ })).toBeVisible()
  await page.getByRole('link', { name: /Movimiento lateral de SCRANTON a NASHUA/ }).first().click()
  const ficha = page.getByRole('article', { name: 'Movimiento lateral de SCRANTON a NASHUA' })
  await expect(ficha.getByRole('link', { name: 'Plan de respuesta' })).toHaveAttribute('href', /^\/respuesta\?.*id=07c1426c17179d180b24073e097edfdc/)
  const lista = (await page.locator('[data-contenedor-tabla]').boundingBox())!
  expect((await ficha.boundingBox())!.x).toBeGreaterThan(lista.x + lista.width - 5)
  await ficha.getByRole('radio', { name: 'Prioridad' }).click()
  await cargada(page)
  await ficha.getByRole('radio', { name: 'Hasta dónde llega' }).click()
  await cargada(page)
})

test('de una alerta a su incidente y de vuelta a sus alertas', async ({ page }) => {
  await page.goto('/alertas')
  await page.getByRole('radio', { name: /^En un incidente/ }).click()
  await page.getByRole('article').getByRole('link', { name: / en | de / }).first().click()
  await expect(page).toHaveURL(/\/incidentes\?.*id=[0-9a-f]{32}/)
  await page.getByRole('navigation', { name: 'Ver este incidente en' }).getByRole('link', { name: 'Alertas' }).click()
  await expect(page.getByRole('button', { name: /^Solo «/ })).toBeVisible()
  await expect(page.getByRole('table')).toBeVisible()
})

/* --- Responder ------------------------------------------------------------------------------------------------- */

test('el plan: marcar una acción cuenta, y se recuerda al recargar', async ({ page }) => {
  await page.goto('/respuesta')
  const acciones = page.getByRole('region', { name: 'Recomendaciones' }).getByRole('checkbox')
  await acciones.first().check()
  await page.reload()
  await expect(acciones.first()).toBeChecked()
})

test('el Copiloto responde con citas y lleva a donde está la prueba', async ({ page }) => {
  const errores = vigilarErrores(page)
  await page.goto('/copiloto')
  await page.getByRole('button', { name: '¿Qué pasó en UTICA?', exact: true }).click()
  const charla = page.getByRole('log')
  await expect(charla.getByRole('link').first()).toBeVisible()
  await page.getByRole('textbox', { name: 'Pregunta' }).fill('¿Cómo lo mitigo?')
  await page.keyboard.press('Enter')
  await expect(charla.getByRole('link', { name: /plan/i }).first()).toHaveAttribute('href', /^\/respuesta/)
  expect(errores).toEqual([])
})

test('el Copiloto al lado no corta la página', async ({ page }) => {
  await page.goto('/incidentes')
  await cargada(page)
  await page.keyboard.press('Control+i')
  await expect(page.getByRole('complementary', { name: 'Copiloto' })).toBeVisible()
  const borde = await page.locator('#contenido').evaluate((e) => e.getBoundingClientRect().right)
  const filas = await page.locator('[data-contenedor-tabla] a').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().right))
  expect(filas.length).toBeGreaterThan(0)
  expect(Math.max(...filas)).toBeLessThanOrEqual(borde)
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false)
})

/* --- Amenazas y plataforma -------------------------------------------------------------------------------------- */

test('la matriz tiene una columna por táctica y abre las variantes de una técnica', async ({ page }) => {
  await page.goto('/attack')
  const matriz = page.getByRole('region', { name: 'Matriz por táctica' })
  await expect(matriz.getByRole('region')).toHaveCount(15)
  await matriz.getByRole('region', { name: 'Robo de credenciales' }).getByRole('button', { name: /^OS Credential Dumping, T1003/ }).click()
  const ficha = page.getByRole('complementary', { name: 'Ficha de la técnica' })
  await ficha.getByRole('button', { name: /LSASS Memory/ }).click()
  await expect(page).toHaveURL(/tecnica=T1003\.001/)
})

test('los actores: se elige un grupo y se ve qué más usa', async ({ page }) => {
  await page.goto('/inteligencia?vista=plano')
  await page.getByRole('button', { name: /APT41,/ }).click()
  await expect(page).toHaveURL(/actor=G0096/)
  await expect(page.getByRole('heading', { name: 'APT41' })).toBeVisible()
})

test('la evaluación contesta seis preguntas, cada una con su dato', async ({ page }) => {
  await page.goto('/evaluacion')
  const preguntas = page.getByRole('navigation', { name: 'Qué se ha medido' }).getByRole('link')
  await expect(preguntas).toHaveCount(6)
  for (let n = 0; n < 6; n++) {
    await preguntas.nth(n).click()
    await expect(preguntas.nth(n)).toHaveAttribute('aria-current', /page|true/)
    await cargada(page)
  }
})

/* --- Presentación ---------------------------------------------------------------------------------------------- */

test('modo presentación: ocho pasos con las flechas, lo que cuenta cada uno resaltado y Esc para salir', async ({ page }, info) => {
  test.setTimeout(90_000)
  const errores = vigilarErrores(page)
  await sinWebGL(page)
  await page.goto('/?presentacion=1')
  const tarjeta = page.getByRole('region', { name: 'Presentación' })
  const rutas = ['/', '/cronologia', '/ataque', '/incidentes', '/conciencia', '/respuesta', '/incidentes', '/evaluacion']
  for (let n = 1; n <= 8; n++) {
    await expect(tarjeta).toContainText(`Paso ${n} de 8`)
    await expect(page).toHaveURL((u) => u.pathname === rutas[n - 1] && u.searchParams.get('presentacion') === String(n))
    await expect(page.locator('.presentacion-foco')).toHaveCount(1)
    if (n === 7) await expect(page.getByRole('complementary', { name: 'Copiloto' })).toBeVisible()
    if (info.project.name === '1440') await page.screenshot({ path: `capturas/presentacion/paso-${n}.png` })
    if (n < 8) await page.keyboard.press('ArrowRight')
  }
  await page.keyboard.press('Escape')
  await expect(tarjeta).toHaveCount(0)
  await expect(page).toHaveURL((u) => u.pathname === '/evaluacion' && !u.searchParams.has('presentacion'))
  expect(errores).toEqual([])
})

/* --- Todas las pantallas ---------------------------------------------------------------------------------------- */

for (const tema of ['claro', 'oscuro'] as const) {
  test(`todas las pantallas en tema ${tema}: cargan, no desbordan y ninguna tabla se corta`, async ({ page }, info) => {
    test.setTimeout(120_000)
    const errores = vigilarErrores(page)
    await page.addInitScript((t) => localStorage.setItem('tfg-tema', t), tema)
    // El 3D sin gráfica es muy lento y ya se prueba aparte: aquí va en plano.
    await sinWebGL(page)
    for (const { ruta, titulo } of [...RUTAS, { ruta: `/incidentes?id=${NEWYORK}&vista=rutas`, titulo: 'Incidentes' }, { ruta: '/alertas?caso=todas', titulo: 'Alertas' }, { ruta: '/observabilidad?cuadro=tfg-data-quality', titulo: 'Observabilidad' }]) {
      await page.goto(ruta)
      await pagina(page, titulo)
      await cargada(page)
      await expect(page.locator('html')).toHaveClass(tema === 'oscuro' ? /dark/ : /^(?!.*dark)/)
      const sobra = await page.evaluate(() => ({
        pagina: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        tablas: [...document.querySelectorAll('table')].filter((t) => t.parentElement!.scrollWidth > t.parentElement!.clientWidth + 1).length,
      }))
      expect(sobra, ruta).toEqual({ pagina: false, tablas: 0 })
      if (!ruta.includes('?')) await page.screenshot({ path: `capturas/${info.project.name}/${tema}/${ruta === '/' ? 'resumen' : ruta.slice(1)}.png` })
    }
    expect(errores).toEqual([])
  })
}

test('con la API delante, las pantallas la leen y no la copia', async ({ page }) => {
  test.skip(!conApi, 'solo con E2E_API=1 y la API levantada')
  test.setTimeout(120_000)
  await sinWebGL(page)
  const fallos: string[] = []
  const leidas = new Set<string>()
  page.on('response', (r) => {
    const { pathname } = new URL(r.url())
    if (!pathname.startsWith('/api/')) return
    leidas.add(pathname)
    if (!r.ok()) fallos.push(`${r.status()} ${pathname}`)
  })
  for (const { ruta, titulo } of RUTAS) {
    await page.goto(ruta)
    await pagina(page, titulo)
    await cargada(page)
  }
  expect(fallos).toEqual([])
  for (const ruta of ['/api/incidents', '/api/scenarios', '/api/alerts', '/api/coverage', '/api/stats/overview', '/api/threats']) expect([...leidas]).toContain(ruta)
})

test('la primera carga no baja ni el 3D ni el grafo ni los datos grandes', async ({ page }, info) => {
  test.skip(info.project.name !== '1280', 'basta con medirlo una vez')
  await sinWebGL(page)
  const bajado = new Map<string, number>()
  page.on('response', async (r) => {
    if (r.request().resourceType() === 'script') bajado.set(new URL(r.url()).pathname, (await r.body()).byteLength)
  })
  // El proyecto es la página más sencilla: lo que baja es lo que baja cualquiera.
  await page.goto('/proyecto')
  await cargada(page)
  const total = [...bajado.values()].reduce((s, b) => s + b, 0)
  console.log(`Código de la primera carga: ${(total / 1000).toFixed(0)} kB en ${bajado.size} ficheros`)
  expect([...bajado.keys()].filter((r) => /\/(tresd|flujo|filas-alertas|evidencias|PaginaMundo)-/.test(r))).toEqual([])
  expect(total).toBeLessThan(800_000)
})

/* --- Movimiento ------------------------------------------------------------------------------------------------- */

test.describe('con movimiento', () => {
  test.use({ reducedMotion: 'no-preference' })

  test('la maqueta en 3D gira sola con el giro puesto y se para al quitarlo', async ({ page }, info) => {
    test.skip(info.project.name !== '1280', 'basta con un ancho')
    test.setTimeout(90_000)
    await page.goto('/conciencia')
    const red = page.getByRole('region', { name: /^La red de/ })
    await expect(red.locator('canvas')).toBeVisible({ timeout: 30_000 })
    const etiqueta = red.getByRole('button', { name: /^UTICA/ })
    const sitio = () => etiqueta.evaluate((el) => el.style.transform)
    const giro = red.getByRole('button', { name: /^Girar/ })
    if ((await giro.getAttribute('aria-pressed')) !== 'true') await giro.click()
    const antes = await sitio()
    await expect.poll(sitio, { timeout: 15_000 }).not.toBe(antes)
    await giro.click()
    await page.waitForTimeout(3000)
    const parada = await sitio()
    await page.waitForTimeout(1500)
    expect(await sitio()).toBe(parada)
  })
})
