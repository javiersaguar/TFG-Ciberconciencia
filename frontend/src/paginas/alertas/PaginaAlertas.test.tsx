import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { normalizarFila } from '@/api/alertas'
import { renderizarRutas } from '@/pruebas/utilidades'

import { casiEmpatan, elegirCaptura, esFiltros, FILTROS_INICIALES, TODAS, tramo } from './vista'

const DAY1 = 'SDWIN-200501225525'
const CAPTURAS = [
  { dataset_id: 'OTRA', title: 'Otra captura', rows: 1, alerts: 1, devices: 1 },
  { dataset_id: DAY1, title: 'APT29 day1', rows: 2, alerts: 4, devices: 2 },
]
const fila = (id: string, titulo: string, extra: object = {}) => ({
  row_id: id, dataset_id: DAY1, device_hostname: 'SCRANTON.dmevals.local', rule_id: 'r', rule_title: titulo, rule_level: 'high', severity_id: 4, variety: 2.5,
  peak_at: '2020-05-02T03:08:34Z', nearby_rules: ['Regla vecina'], nearby_total: 8, alert_count: 3, first_seen: '2020-05-02T03:00:00Z',
  last_seen: '2020-05-02T03:08:34Z', technique_ids: ['T1003.001'], incident_ids: ['a'.repeat(32)], ...extra,
})
const json = (cuerpo: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(cuerpo), { status, headers: { 'content-type': 'application/json' } }))

/** API falsa: apunta los parámetros de cada petición de filas. */
function conApi({ total = 2, filas = [fila('f1', 'Volcado de LSASS'), fila('f2', '<img src=x onerror=alert(1)>', { incident_ids: [], nearby_rules: [], nearby_total: 0, variety: 1 })] } = {}) {
  const pedidos: Record<string, string>[] = []
  vi.stubGlobal('fetch', (url: string) => {
    if (url === '/api/alerts/datasets') return json(CAPTURAS)
    pedidos.push(Object.fromEntries(new URL(url, 'http://x').searchParams))
    return json({ total, items: filas })
  })
  return pedidos
}

const tabla = async () => within(await screen.findByRole('region', { name: 'Lista de alertas' })).getByRole('table')

describe('página de alertas con la API', () => {
  it('se abre en APT29 day1 y por variedad, y dice que los datos son de la API', async () => {
    const pedidos = conApi()
    renderizarRutas('/alertas')
    await tabla()
    expect(pedidos).toEqual([{ order: 'variety', dataset: DAY1, limit: '50', offset: '0' }])
    expect(screen.getByText('Datos de la API')).toBeInTheDocument()
    expect(screen.queryByText('Datos simulados · sin backend')).not.toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Variedad' })).toHaveAttribute('aria-sort', 'descending')
  })

  it('el orden, el nivel y la captura se piden a la API y se recuerdan al volver', async () => {
    const pedidos = conApi()
    const usuario = userEvent.setup()
    const { unmount } = renderizarRutas('/alertas')
    await tabla()
    await usuario.click(screen.getByRole('button', { name: 'Severidad' }))
    await usuario.selectOptions(screen.getByLabelText('Nivel'), 'high')
    await usuario.selectOptions(screen.getByLabelText('Captura'), TODAS)
    await waitFor(() => expect(pedidos.at(-1)).toEqual({ order: 'severity', level: 'high', limit: '50', offset: '0' }))
    expect(screen.getByRole('columnheader', { name: 'Nivel' })).toHaveAttribute('aria-sort', 'descending')
    unmount()
    renderizarRutas('/alertas')
    await tabla()
    expect(pedidos.at(-1)).toEqual({ order: 'severity', level: 'high', limit: '50', offset: '0' })
  })

  it('al elegir una fila explica su puesto con las reglas cercanas y la deja en la URL', async () => {
    conApi()
    const usuario = userEvent.setup()
    const { enrutador } = renderizarRutas('/alertas')
    await usuario.click(await screen.findByRole('button', { name: 'Ver Volcado de LSASS en SCRANTON' }))
    const motivo = screen.getByRole('region', { name: 'Por qué está en este puesto' })
    expect(motivo).toHaveTextContent('Otras 8 reglas saltaron en este equipo a menos de 30 minutos de las 03:08:34. Las más cercanas:')
    expect(within(motivo).getByText('Regla vecina')).toBeInTheDocument()
    expect(screen.getByText('Alguna de sus alertas es evidencia de 1 incidente.')).toBeInTheDocument()
    expect(enrutador.state.location.search).toBe(`?captura=${DAY1}&fila=f1`)
  })

  it('una fila sola lo dice, y el nombre de una regla se pinta como texto', async () => {
    conApi()
    const { container } = renderizarRutas(`/alertas?captura=${DAY1}&fila=f2`)
    expect(await screen.findByText('Ninguna otra regla saltó en este equipo a menos de 30 minutos.')).toBeInTheDocument()
    expect(container.querySelector('img[src="x"]')).toBeNull()
  })

  it('pagina de 50 en 50 y cambiar un filtro vuelve a la primera página', async () => {
    const pedidos = conApi({ total: 120 })
    const usuario = userEvent.setup()
    renderizarRutas('/alertas')
    await tabla()
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled()
    await usuario.click(screen.getByRole('button', { name: 'Siguiente' }))
    expect(await screen.findByText('51–100 de 120')).toBeInTheDocument()
    expect(pedidos.at(-1)).toMatchObject({ offset: '50' })
    await usuario.click(screen.getByRole('button', { name: 'Severidad' }))
    await waitFor(() => expect(pedidos.at(-1)).toMatchObject({ order: 'severity', offset: '0' }))
  })

  it('una captura inventada en la URL se ignora', async () => {
    const pedidos = conApi()
    renderizarRutas("/alertas?captura=x'+OR+1=1")
    await tabla()
    expect(pedidos[0]).toMatchObject({ dataset: DAY1 })
  })

  it('un error de la API se enseña, no se tapa con la copia', async () => {
    vi.stubGlobal('fetch', (url: string) => (url === '/api/alerts/datasets' ? json(CAPTURAS) : json({ detail: 'Parámetro no válido' }, 400)))
    renderizarRutas('/alertas')
    expect(await screen.findByRole('alert')).toHaveTextContent('Parámetro no válido')
  })
})

describe('página de alertas sin la API', () => {
  it('enseña la copia de las filas reales, dice por qué y permite volver a probar', async () => {
    vi.stubGlobal('fetch', () => json({ detail: 'ClickHouse no está disponible' }, 503))
    const usuario = userEvent.setup()
    renderizarRutas('/alertas')
    const t = await tabla()
    expect(within(t).getAllByRole('row')).toHaveLength(51) // cabecera y 50 de las 67 filas
    expect(screen.getByText('67 filas')).toBeInTheDocument()
    expect(screen.getByText(/API no disponible · copia del \d{4}-\d{2}-\d{2}/)).toBeInTheDocument()
    expect(screen.getByText(/ClickHouse no está disponible\. Estas filas son una copia/)).toBeInTheDocument()

    conApi()
    await usuario.click(screen.getByRole('button', { name: 'Probar la API' }))
    expect(await screen.findByText('Datos de la API')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Ver Volcado de LSASS en SCRANTON' })).toBeInTheDocument()
  })

  it('si la API se cae con la lista abierta, reintentar pasa a la copia', async () => {
    vi.stubGlobal('fetch', (url: string) => (url === '/api/alerts/datasets' ? json(CAPTURAS) : json({}, 503)))
    const usuario = userEvent.setup()
    renderizarRutas('/alertas')
    await screen.findByRole('alert')
    vi.stubGlobal('fetch', () => json({}, 503))
    await usuario.click(screen.getByRole('button', { name: 'Reintentar' }))
    await tabla()
    expect(screen.getByText(/API no disponible/)).toBeInTheDocument()
  })
})

describe('vista', () => {
  const capturas = [{ id: 'A', titulo: 'A', filas: 1, alertas: 1, equipos: 1 }, { id: DAY1, titulo: 'D', filas: 1, alertas: 1, equipos: 1 }]

  it('la captura: la primera candidata que exista; si no, APT29 day1; si tampoco está, la primera', () => {
    expect(elegirCaptura(capturas, 'A', TODAS)).toBe('A')
    expect(elegirCaptura(capturas, 'nada', TODAS)).toBe(TODAS)
    expect(elegirCaptura(capturas, null, null)).toBe(DAY1)
    expect(elegirCaptura(capturas.slice(0, 1), null)).toBe('A')
  })

  it('avisa de que casi empatan solo si son del mismo equipo y no hay ni una regla de diferencia', () => {
    const con = (variety: number, device_hostname = 'PC1') => normalizarFila(fila('x', 'R', { variety, device_hostname }))
    expect(casiEmpatan([con(31.7), con(31.2)])).toBe(true)
    expect(casiEmpatan([con(31.7), con(30.7)])).toBe(false)
    expect(casiEmpatan([con(31.7), con(31.2, 'PC2')])).toBe(false)
    expect(casiEmpatan([con(31.7)])).toBe(false)
    expect(casiEmpatan([])).toBe(false)
  })

  it('los filtros guardados que no valen se descartan', () => {
    expect(esFiltros(FILTROS_INICIALES)).toBe(true)
    expect(esFiltros({ ...FILTROS_INICIALES, orden: 'fecha' })).toBe(false)
    expect(esFiltros({ ...FILTROS_INICIALES, nivel: 'urgente' })).toBe(false)
  })

  it('el tramo escribe el día del final solo si cambia, y una sola hora si empieza y acaba en el mismo segundo', () => {
    expect(tramo('2020-05-02T03:00:00.100Z', '2020-05-02T03:00:00.900Z')).toEqual({ dia: '2020-05-02', horas: '03:00:00' })
    expect(tramo('2020-05-02T03:00:00Z', '2020-05-02T03:08:34Z').horas).toBe('03:00:00 → 03:08:34')
    expect(tramo('2020-05-02T23:50:00Z', '2020-05-03T00:10:00Z').horas).toBe('23:50:00 → 2020-05-03 00:10:00')
  })
})
