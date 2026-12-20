/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it, vi } from 'vitest'

import { consultarCopia, FILAS_POR_PAGINA, normalizarFila, ordenarFilas } from './alertas'
import { parsearJsonl } from './exportaciones'
import { ApiNoDisponible, desdeApi } from './fuente'

const leer = (nombre: string) => readFileSync(resolve(process.cwd(), 'src/api/datos', nombre), 'utf8')
const filas = parsearJsonl(leer('filas-alertas.jsonl'), 'filas-alertas.jsonl').map(normalizarFila)
const capturas = JSON.parse(leer('capturas-alertas.json')) as { dataset_id: string; rows: number; alerts: number }[]

const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { 'content-type': 'application/json' } })

describe('copia local de la lista', () => {
  it('trae las 1.040 filas, que suman las 6.927 alertas, y cuadra con la lista de capturas', () => {
    expect(filas).toHaveLength(1040)
    expect(filas.reduce((s, f) => s + f.alertas, 0)).toBe(6927)
    expect(capturas).toHaveLength(128)
    for (const c of capturas) {
      const suyas = filas.filter((f) => f.captura === c.dataset_id)
      expect([suyas.length, suyas.reduce((s, f) => s + f.alertas, 0)]).toEqual([c.rows, c.alerts])
    }
  })

  it('ordena por variedad igual que la API, que es el orden en que se exportó', () => {
    const desordenadas = [...filas].sort((a, b) => (a.id < b.id ? -1 : 1))
    expect(ordenarFilas(desordenadas, 'variedad').map((f) => f.id)).toEqual(filas.map((f) => f.id))
  })

  it('por severidad, desempata con la variedad', () => {
    const orden = ordenarFilas(filas, 'severidad')
    expect(orden[0].nivel).toBe('critical')
    for (let i = 1; i < orden.length; i++) {
      const [a, b] = [orden[i - 1], orden[i]]
      expect(a.severidad > b.severidad || (a.severidad === b.severidad && a.variedad >= b.variedad)).toBe(true)
    }
  })

  it('filtra por captura y nivel y reparte las páginas sin repetir ni perder filas', () => {
    const criterios = { orden: 'variedad', captura: 'SDWIN-200501225525' } as const
    const [p1, p2] = [consultarCopia(filas, criterios, 0), consultarCopia(filas, criterios, 1)]
    expect(p1.total).toBe(67)
    expect(p1.filas).toHaveLength(FILAS_POR_PAGINA)
    expect(new Set([...p1.filas, ...p2.filas].map((f) => f.id)).size).toBe(67)
    const altas = consultarCopia(filas, { ...criterios, nivel: 'high' }, 0)
    expect(altas.total).toBeGreaterThan(0)
    expect(altas.filas.every((f) => f.nivel === 'high' && f.captura === criterios.captura)).toBe(true)
  })

  it('filtra por incidente: las de la P2 de SCRANTON a NASHUA son suyas y de su captura', () => {
    const incidente = '07c1426c17179d180b24073e097edfdc'
    const suyas = consultarCopia(filas, { orden: 'variedad', incidente }, 0)
    expect(suyas.total).toBeGreaterThan(0)
    expect(suyas.filas.every((f) => f.incidentes.includes(incidente) && f.captura === 'SDWIN-200501225525')).toBe(true)
  })

  it('una fila que no cumple el contrato es un error que dice qué campo falla', () => {
    const buena = JSON.parse(leer('filas-alertas.jsonl').split('\n')[0]) as Record<string, unknown>
    expect(() => normalizarFila({ ...buena, rule_level: 'urgente' })).toThrow('rule_level')
    expect(() => normalizarFila({ ...buena, variety: '91' })).toThrow('variety')
    expect(() => normalizarFila({ ...buena, first_seen: 'ayer' })).toThrow('first_seen')
    expect(() => normalizarFila(null)).toThrow('formato')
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
