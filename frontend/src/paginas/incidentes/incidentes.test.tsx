/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { cargarCampanaP2, cargarCampanasP1, parsearJsonl } from '@/api/exportaciones'
import { normalizarIncidente } from '@/api/prioridad'
import { construirIncidentes } from '@/api/simulado/incidentes'
import { tramo } from '@/componentes/datos/fechas'
import { renderizarRutas } from '@/pruebas/utilidades'

import { DE_OCTUBRE, esFiltros, filtrar, FILTROS_INICIALES, idDeOctubre, leerIncidente, porCobertura, SIN_EQUIVALENTE } from './vista'

type Crudo = Record<string, unknown> & { incident_id: string; rank: number; score: number }
const crudos = parsearJsonl(readFileSync(resolve(process.cwd(), 'src/api/datos/incidentes.jsonl'), 'utf8'), 'incidentes.jsonl') as unknown as Crudo[]
const incidentes = crudos.map(normalizarIncidente)
const rutas = parsearJsonl(readFileSync(resolve(process.cwd(), 'src/api/datos/rutas-incidentes.jsonl'), 'utf8'), 'rutas-incidentes.jsonl') as unknown as { incident_id: string }[]
const P2_DAY1 = DE_OCTUBRE['p2-scranton-nashua']
const json = (cuerpo: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(cuerpo), { status, headers: { 'content-type': 'application/json' } }))

/** API falsa con los incidentes que se le den, en ese orden y de `porPagina` en `porPagina`. */
function conApi(lista: Crudo[] = crudos, porPagina = 500, grafo = true) {
  const pedidos: string[] = []
  vi.stubGlobal('fetch', (url: string) => {
    pedidos.push(url)
    const { pathname, searchParams } = new URL(url, 'http://x')
    if (pathname === '/api/alerts/datasets') return json([{ dataset_id: 'SDWIN-200501225525', title: 'APT29 day1', rows: 67, alerts: 741, devices: 4 }])
    if (pathname === '/api/incidents') {
      const desde = Number(searchParams.get('offset'))
      return json({ total: lista.length, items: lista.slice(desde, desde + porPagina) })
    }
    const deRutas = pathname.match(/^\/api\/incidents\/(\w+)\/path$/)
    if (deRutas) return grafo ? json(rutas.find((r) => r.incident_id === deRutas[1])) : json({ detail: 'Neo4j no está disponible' }, 503)
    const uno = lista.find((i) => pathname === `/api/incidents/${i.incident_id}`)
    return uno ? json(uno) : json({ detail: 'No existe el incidente' }, 404)
  })
  return pedidos
}

const lista = () => screen.findByRole('region', { name: 'Lista de incidentes' })
/** Puesto y puntuación de cada fila de incidente, tal como se leen. */
const filas = (region: HTMLElement) =>
  within(region).getAllByRole('button', { name: /^Ver el incidente/ }).map((b) => [...b.closest('tr')!.cells].map((c) => c.textContent))

describe('página de incidentes con la API', () => {
  it('enseña los 69 en el orden de la API, con su puesto y su puntuación, en dos listas', async () => {
    const pedidos = conApi(crudos, 30)
    renderizarRutas('/incidentes')
    const region = await lista()
    const vistas = filas(region)
    expect(vistas.map((f) => [f[0], f[2]])).toEqual(
      crudos.map((i) => [String(i.rank), i.score.toLocaleString('es-ES', { minimumFractionDigits: 3, maximumFractionDigits: 3 })]),
    )
    expect(pedidos.filter((u) => u.startsWith('/api/incidents?'))).toHaveLength(3) // sigue pidiendo hasta tener el total
    const grupos = within(region).getAllByRole('rowheader').map((g) => g.textContent)
    expect(grupos).toEqual([expect.stringMatching(/^Cobertura 100 % · 10 incidentes/), expect.stringMatching(/^Cobertura 40 % · 59 incidentes/)])
    expect(screen.getByText('Datos de la API')).toBeInTheDocument()
    expect(screen.queryByText('Datos simulados · sin backend')).not.toBeInTheDocument()
  })

  it('la prioridad es la que da la API: no se recalcula ni se reordena', async () => {
    const [a, b] = [crudos[0], crudos[1]]
    conApi([{ ...b, rank: 7, score: 0.123 }, { ...a, rank: 9, score: 0.987 }])
    renderizarRutas('/incidentes')
    expect(filas(await lista()).map((f) => [f[0], f[2]])).toEqual([['7', '0,123'], ['9', '0,987']])
  })

  it('el detalle desglosa la puntuación, dice de dónde sale cada factor y cuáles no tienen dato', async () => {
    conApi()
    const usuario = userEvent.setup()
    const { enrutador } = renderizarRutas('/incidentes')
    await usuario.click(within(await lista()).getByRole('button', { name: 'Ver el incidente P2 de SCRANTON → NASHUA, puesto 6' }))
    expect(enrutador.state.location.search).toBe(`?id=${P2_DAY1}`)
    const detalle = screen.getByRole('region', { name: 'Detalle del incidente' })
    const factores = await within(detalle).findByRole('region', { name: 'Por qué tiene esa prioridad' })
    expect(within(factores).getAllByRole('listitem')).toHaveLength(5)
    expect(within(factores).getAllByText('sintético')).toHaveLength(2)
    expect(within(factores).getAllByText('observado')).toHaveLength(2)
    expect(within(factores).getByText('derivado')).toBeInTheDocument()
    expect(detalle).toHaveTextContent('APT29 day1 · cobertura 100 %Puntuación0,713Puesto6 de 10')
    const sinDato = within(detalle).getByRole('region', { name: 'Sin dato' })
    expect(sinDato).toHaveTextContent('Inteligencia de amenazas: sin coincidencias que medir')
    expect(sinDato).toHaveTextContent('Anomalía:')
    expect(within(detalle).getByRole('link', { name: /Sus alertas/ })).toHaveAttribute('href', `/alertas?captura=SDWIN-200501225525&incidente=${P2_DAY1}`)
    expect(await within(detalle).findByRole('link', { name: /Grafo de ataque/ })).toHaveAttribute('href', '/ataque?sel=camp-p2-scranton-nashua')
    expect(within(detalle).getByRole('link', { name: /Asistente de respuesta/ })).toHaveAttribute('href', '/respuesta?caso=p2-scranton-nashua')
  })

  it('un incidente sin grafo dice qué factores le faltan, y sin equivalente no enlaza a las pantallas de octubre', async () => {
    conApi()
    const sinGrafo = incidentes.find((i) => i.cobertura < 1 && !idDeOctubre(i.id))!
    renderizarRutas(`/incidentes?id=${sinGrafo.id}`)
    const sinDato = await screen.findByRole('region', { name: 'Sin dato' })
    expect(within(sinDato).getAllByRole('listitem')).toHaveLength(5)
    expect(sinDato).toHaveTextContent('Criticidad del activo: el escenario no tiene grafo.')
    expect(within(screen.getByRole('region', { name: 'Detalle del incidente' })).queryByRole('link', { name: /Asistente de respuesta/ })).not.toBeInTheDocument()
  })

  it('las rutas separan lo confirmado de lo posible y marcan lo sintético', async () => {
    conApi()
    const usuario = userEvent.setup()
    const { enrutador } = renderizarRutas(`/incidentes?id=${P2_DAY1}`)
    const seccion = await screen.findByRole('region', { name: 'Rutas de ataque' })
    await within(seccion).findByText('Directorio activo del dominio')
    const abiertas = () => [...seccion.querySelectorAll('details[open]')]
    expect(seccion.querySelectorAll('details')).toHaveLength(5)
    expect(abiertas()).toHaveLength(1) // la que confirma este incidente
    expect(abiertas()[0]).toHaveTextContent('Documentos de usuario en NASHUA4 de 4 pasos confirmadosLa que tiene más evidencia')
    expect([...abiertas()[0].querySelectorAll('li')].map((l) => l.querySelector('.font-medium')!.textContent)).toEqual([
      'Entra en SCRANTON', 'Se hace administrador de SCRANTON', 'Roba las credenciales de pbeesly', 'Salta a NASHUA con credenciales robadas',
    ])
    expect(abiertas()[0]).toHaveTextContent('Confirmado por el primer contacto con el atacante, 192.168.0.5.')
    expect(abiertas()[0]).toHaveTextContent('Lo confirma este incidente.')
    const dominio = within(seccion).getByText('Directorio activo del dominio').closest('details')!
    expect(dominio).toHaveTextContent('1 de 3 pasos confirmadosusa datos sintéticos')
    expect(dominio).toHaveTextContent('Posible: la vulnerabilidad se le asignó al equipo para el proyecto')
    await usuario.click(within(seccion).getByRole('link', { name: /^P1 de SCRANTON, puesto \d+$/ }))
    expect(enrutador.state.location.search).toBe(`?id=${DE_OCTUBRE['p1-scranton-1']}`)
  })

  it('un incidente que no confirma ningún paso lo dice, y uno sin grafo no pide rutas', async () => {
    const pedidos = conApi()
    const { unmount } = renderizarRutas('/incidentes?id=p1-nashua')
    expect(await screen.findByText(/Este incidente no confirma ningún paso/)).toBeInTheDocument()
    unmount()
    pedidos.length = 0
    renderizarRutas(`/incidentes?id=${incidentes.find((i) => i.ataque === null)!.id}`)
    expect(await screen.findByText(/no tiene grafo de ataque/)).toBeInTheDocument()
    expect(pedidos.filter((u) => u.endsWith('/path'))).toEqual([])
  })

  it('si solo falta el grafo, las rutas son de la copia y se dice', async () => {
    conApi(crudos, 500, false)
    renderizarRutas(`/incidentes?id=${P2_DAY1}`)
    expect(await screen.findByText(/El grafo no responde\. Estas rutas son de la copia del \d{4}-\d{2}-\d{2}/)).toBeInTheDocument()
    expect(screen.getByText('Datos de la API')).toBeInTheDocument()
  })

  it('un enlace de octubre abre el incidente actual, y el que ya no existe abre la lista con un aviso', async () => {
    conApi()
    const { unmount } = renderizarRutas('/incidentes?id=p2-scranton-nashua')
    expect(await screen.findByRole('region', { name: 'Detalle del incidente' })).toHaveTextContent('SCRANTON → NASHUA')
    expect(screen.queryByText(/la actual ya no la da/)).not.toBeInTheDocument()
    unmount()
    renderizarRutas(`/incidentes?id=${SIN_EQUIVALENTE}`)
    expect(await screen.findByText(/la actual ya no la da/)).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Detalle del incidente' })).not.toBeInTheDocument()
    expect(filas(await lista())).toHaveLength(69)
  })

  it('el nombre de un equipo se pinta como texto', async () => {
    conApi([{ ...crudos[0], devices: ['<img src=x onerror=alert(1)>'] }])
    const { container } = renderizarRutas(`/incidentes?id=${crudos[0].incident_id}`)
    await screen.findByRole('region', { name: 'Detalle del incidente' })
    expect(container.querySelector('img[src="x"]')).toBeNull()
  })

  it('un error de la petición se enseña, no se tapa con la copia', async () => {
    vi.stubGlobal('fetch', () => json({ detail: 'Parámetro no válido' }, 400))
    renderizarRutas('/incidentes')
    expect(await screen.findByRole('alert')).toHaveTextContent('Parámetro no válido')
  })
})

describe('página de incidentes sin la API', () => {
  it('enseña los mismos 69 de la copia, con su desglose, y permite volver a probar', async () => {
    vi.stubGlobal('fetch', () => json({ detail: 'ClickHouse no está disponible' }, 503))
    const usuario = userEvent.setup()
    renderizarRutas(`/incidentes?id=${P2_DAY1}`)
    expect(filas(await lista()).map((f) => f[0])).toEqual(crudos.map((i) => String(i.rank)))
    expect(await screen.findByRole('region', { name: 'Por qué tiene esa prioridad' })).toBeInTheDocument()
    expect(await screen.findByText('Salta a NASHUA con credenciales robadas')).toBeInTheDocument()
    expect(screen.queryByText(/El grafo no responde/)).not.toBeInTheDocument()
    expect(screen.getByText(/API no disponible · copia del \d{4}-\d{2}-\d{2}/)).toBeInTheDocument()
    conApi()
    await usuario.click(screen.getByRole('button', { name: 'Probar la API' }))
    expect(await screen.findByText('Datos de la API')).toBeInTheDocument()
  })

  it('busca por equipo, filtra por patrón y dice cuántos quedan de cada lista', async () => {
    const usuario = userEvent.setup()
    renderizarRutas('/incidentes')
    const region = await lista()
    await usuario.type(within(region).getByRole('searchbox', { name: 'Buscar incidentes' }), 'nashua')
    expect(within(region).getByText('2 de 69')).toBeInTheDocument()
    expect(within(region).getByRole('rowheader')).toHaveTextContent('Cobertura 100 % · 2 de 10 incidentes')
    await usuario.click(within(region).getByRole('button', { name: 'P1 · credenciales' }))
    expect(filas(region)).toHaveLength(1)
    await usuario.click(within(region).getByRole('button', { name: 'P2 · lateral' }))
    expect(within(region).getByText('Ningún incidente con estos filtros.')).toBeInTheDocument()
  })
})

describe('vista', () => {
  it('los dos grupos no se mezclan y conservan el orden', () => {
    const grupos = porCobertura(incidentes, incidentes)
    expect(grupos.map((g) => [g.cobertura, g.total])).toEqual([[1, 10], [0.4, 59]])
    expect(grupos.flatMap((g) => g.incidentes.map((i) => i.id))).toEqual(incidentes.map((i) => i.id))
  })

  it('busca sin mayúsculas ni tildes, también en el título de la captura', () => {
    const titulo = (id: string) => (id === 'LSASS_campaign_01' ? 'Volcado con Mímikatz' : id)
    expect(filtrar(incidentes, { ...FILTROS_INICIALES, texto: ' MIMIKATZ ' }, titulo).map((i) => i.captura)).toEqual(['LSASS_campaign_01', 'LSASS_campaign_01'])
    expect(filtrar(incidentes, { ...FILTROS_INICIALES, patrones: ['P2'] }, titulo)).toHaveLength(9)
  })

  it('los filtros guardados que no valen se descartan', () => {
    expect(esFiltros(FILTROS_INICIALES)).toBe(true)
    expect(esFiltros({ texto: '', patrones: ['P4'] })).toBe(false)
    expect(esFiltros({ texto: 3, patrones: [] })).toBe(false)
  })

  it('cada campaña de octubre lleva a su incidente: mismo patrón, captura y equipos, y la ventana se solapa', async () => {
    const octubre = construirIncidentes(await cargarCampanasP1(), await cargarCampanaP2())
    expect(octubre.map((i) => i.id).filter((id) => !(id in DE_OCTUBRE))).toEqual([SIN_EQUIVALENTE])
    for (const viejo of octubre.filter((i) => i.id !== SIN_EQUIVALENTE)) {
      const actual = leerIncidente(viejo.id, incidentes)!
      expect(actual, viejo.id).toBeDefined()
      expect([actual.patron, actual.captura, actual.equipos.join()]).toEqual([viejo.patron, viejo.dataset, viejo.hosts.join()])
      const horas = tramo(actual.desde, actual.hasta).horas.split(' → ')
      expect(horas[0] <= viejo.fin!.hora && horas.at(-1)! >= viejo.inicio!.hora.slice(0, 8), `${viejo.id}: ${horas.join()}`).toBe(true)
      expect(idDeOctubre(actual.id)).toBe(viejo.id)
    }
  })

  it('?id= solo elige un incidente que exista', () => {
    expect(leerIncidente(P2_DAY1, incidentes)?.patron).toBe('P2')
    for (const malo of [null, '', '"><script>', 'constructor', SIN_EQUIVALENTE]) expect(leerIncidente(malo, incidentes)).toBeUndefined()
  })
})
