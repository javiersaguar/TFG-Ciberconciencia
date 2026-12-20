/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { parsearJsonl } from './exportaciones'
import { normalizarDesglose, normalizarIncidente } from './prioridad'
import { INCIDENTES_PRIORIZADOS } from './simulado/corpus'

const leer = (nombre: string) => readFileSync(resolve(process.cwd(), 'src/api/datos', nombre), 'utf8')
const crudos = parsearJsonl(leer('incidentes.jsonl'), 'incidentes.jsonl') as unknown as Record<string, unknown>[]
const incidentes = crudos.map(normalizarDesglose)

describe('copia local de los incidentes', () => {
  it('trae los 69 una sola vez: 10 con todos los factores y 59 con parte', () => {
    expect(incidentes).toHaveLength(INCIDENTES_PRIORIZADOS)
    expect(new Set(incidentes.map((i) => i.id)).size).toBe(69)
    expect(incidentes.filter((i) => i.cobertura === 1)).toHaveLength(10)
    expect(incidentes.filter((i) => i.cobertura === 0.4)).toHaveLength(59)
  })

  it('va en el orden de la API: por cobertura, puesto e identificador', () => {
    const ordenados = [...incidentes].sort((a, b) => b.cobertura - a.cobertura || a.puesto - b.puesto || (a.id < b.id ? -1 : 1))
    expect(incidentes.map((i) => i.id)).toEqual(ordenados.map((i) => i.id))
  })

  it('el puesto es el de su puntuación dentro de los de la misma cobertura, y los empates lo comparten', () => {
    for (const i of incidentes) {
      expect(i.puesto).toBe(1 + incidentes.filter((x) => x.cobertura === i.cobertura && x.puntuacion > i.puntuacion).length)
    }
    expect(incidentes.filter((i) => i.cobertura === 0.4 && i.puesto === 50)).toHaveLength(8)
  })

  it('los factores de cada incidente suman su puntuación, y los que faltan dicen por qué', () => {
    for (const i of incidentes) {
      expect(i.factores.reduce((s, f) => s + f.aporta, 0)).toBeCloseTo(i.puntuacion, 3)
      expect(i.factores.reduce((s, f) => s + f.peso, 0)).toBeCloseTo(1, 6)
      expect(i.factores.length + i.sinDato.length).toBe(7)
      for (const f of i.sinDato) expect(f.motivo).not.toBe('')
    }
  })

  it('los incidentes que citan las filas de alertas existen', () => {
    const citados = new Set(parsearJsonl(leer('filas-alertas.jsonl'), 'filas-alertas.jsonl').flatMap((f) => (f as unknown as { incident_ids: string[] }).incident_ids))
    expect(citados.size).toBeGreaterThan(0)
    for (const id of citados) expect(incidentes.some((i) => i.id === id), id).toBe(true)
  })

  it('un incidente que no cumple el contrato es un error que dice qué campo falla', () => {
    expect(() => normalizarIncidente({ ...crudos[0], pattern_id: 'P9' })).toThrow('pattern_id')
    expect(() => normalizarIncidente({ ...crudos[0], score: null })).toThrow('score')
    expect(() => normalizarDesglose({ ...crudos[0], missing: ['nuevo'] })).toThrow('nuevo')
    expect(() => normalizarDesglose({ ...crudos[0], factors: [{ name: 'x' }] })).toThrow('value')
  })
})
