import { act, waitFor } from '@testing-library/react'

import { ordenarAlertas } from '@/dominio/alerta'
import { filasDe, jsonDe } from '@/pruebas/datos'
import { renderizarHook } from '@/pruebas/utilidades'

import { normalizarCapturas, normalizarFila, useAlertas } from './alertas'
import { ApiNoDisponible, desdeApi } from './fuente'

const crudas = filasDe('filas-alertas.jsonl')
const filas = crudas.map(normalizarFila)
const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { 'content-type': 'application/json' } })
afterEach(() => vi.unstubAllGlobals())

describe('la copia de las filas de alertas', () => {
  it('trae las 1.040 filas, que suman las 6.927 alertas, y cuadra con la lista de capturas', () => {
    expect(filas).toHaveLength(1040)
    expect(filas.reduce((s, f) => s + f.alertas, 0)).toBe(6927)
    const capturas = normalizarCapturas(jsonDe('capturas-alertas.json'))
    expect(capturas).toHaveLength(128)
    for (const c of capturas) {
      const suyas = filas.filter((f) => f.captura === c.id)
      expect([suyas.length, suyas.reduce((s, f) => s + f.alertas, 0)], c.nombre).toEqual([c.filas, c.alertas])
    }
  })

  it('el portal las ordena por variedad igual que la API, que es el orden en que se exportaron', () => {
    const barajadas = filas.toSorted((a, b) => (a.id < b.id ? -1 : 1))
    expect(ordenarAlertas(barajadas, 'variedad').map((f) => f.id)).toEqual(filas.map((f) => f.id))
  })

  it('una fila que no cumple el contrato es un error que dice qué campo falla', () => {
    expect(() => normalizarFila({ ...crudas[0], rule_level: 'urgente' })).toThrow('rule_level')
    expect(() => normalizarFila({ ...crudas[0], variety: '91' })).toThrow('variety')
    expect(() => normalizarFila({ ...crudas[0], first_seen: 'ayer' })).toThrow('first_seen')
    expect(() => normalizarFila(null)).toThrow('formato')
  })
})

describe('useAlertas', () => {
  it('pide todas las páginas y las junta', async () => {
    const paginas = [crudas.slice(0, 2), crudas.slice(2, 3)]
    const red = vi.fn((url: string) => Promise.resolve(json({ total: 3, items: paginas[url.includes('offset=2') ? 1 : 0] })))
    vi.stubGlobal('fetch', red)
    const { result } = renderizarHook(() => useAlertas('SDWIN-200502035409'))
    await waitFor(() => expect(result.current.data).toBeDefined())
    expect(result.current.data).toMatchObject({ origen: 'api' })
    expect(result.current.data!.filas.map((f) => f.id)).toEqual(filas.slice(0, 3).map((f) => f.id))
    expect(red.mock.calls.map(([url]) => url)).toEqual(['/api/alerts?dataset=SDWIN-200502035409&limit=500&offset=0', '/api/alerts?dataset=SDWIN-200502035409&limit=500&offset=2'])
  })

  it('sin API, da las de esa captura de la copia y dice por qué', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')))
    const { result } = renderizarHook(() => useAlertas('SDWIN-200501225525'))
    await act(async () => {})
    await waitFor(() => expect(result.current.data).toBeDefined())
    expect(result.current.data).toMatchObject({ origen: 'copia' })
    expect(result.current.data!.filas).toHaveLength(67)
  })
})

describe('desdeApi', () => {
  it('envía solo los parámetros con valor', async () => {
    const red = vi.fn(() => Promise.resolve(json({ ok: 1 })))
    vi.stubGlobal('fetch', red)
    await expect(desdeApi('/api/alerts', { order: 'variety', level: undefined, offset: 0 })).resolves.toEqual({ ok: 1 })
    expect(red).toHaveBeenCalledWith('/api/alerts?order=variety&offset=0', expect.anything())
  })

  it.each([
    ['sin conexión', () => Promise.reject(new TypeError('Failed to fetch')), 'La API no responde'],
    ['sin base de datos', () => Promise.resolve(json({ detail: 'ClickHouse no está disponible' }, 503)), 'ClickHouse no está disponible'],
    ['proxy sin nadie detrás', () => Promise.resolve(new Response('', { status: 500 })), 'La API no responde (error 500)'],
    ['servidor de ficheros que devuelve index.html', () => Promise.resolve(new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } })), 'Este servidor no tiene la API'],
  ])('%s: la API no está disponible', async (_caso, red, mensaje) => {
    vi.stubGlobal('fetch', red)
    const error = await desdeApi('/api/alerts').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiNoDisponible)
    expect((error as Error).message).toBe(mensaje)
  })

  it('una petición rechazada es un error corriente: no se tapa con la copia', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(json({ detail: [{ msg: 'no válido' }] }, 422)))
    const error = await desdeApi('/api/alerts').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(Error)
    expect(error).not.toBeInstanceOf(ApiNoDisponible)
  })
})
