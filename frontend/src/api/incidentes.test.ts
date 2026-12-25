import { filasDe } from '@/pruebas/datos'

import { normalizarDetalle, normalizarEvidencia } from './incidentes'

const crudos = filasDe('incidentes.jsonl')
const incidentes = crudos.map(normalizarDetalle)
const crudas = filasDe('evidencias.jsonl')
const evidencias = crudas.map(normalizarEvidencia)

describe('la copia de los incidentes', () => {
  it('son 69, en el orden de la API: primero los que tienen todos los datos', () => {
    expect(incidentes).toHaveLength(69)
    for (let i = 1; i < incidentes.length; i++) {
      const [a, b] = [incidentes[i - 1], incidentes[i]]
      expect(a.cobertura > b.cobertura || (a.cobertura === b.cobertura && a.puntuacion >= b.puntuacion), `el ${i} y el ${i + 1}`).toBe(true)
      // el puesto se cuenta entre los que tienen los mismos datos
      if (a.cobertura === b.cobertura) expect(b.puesto).toBeGreaterThanOrEqual(a.puesto)
      else expect(b.puesto).toBe(1)
    }
  })

  it('la puntuación es la suma de lo que aporta cada factor, y lo que falta lleva su motivo', () => {
    for (const i of incidentes) {
      expect(i.factores.reduce((s, f) => s + f.aporta, 0)).toBeCloseTo(i.puntuacion, 3)
      expect(i.sinDato.every((f) => f.motivo.length > 0 && !i.factores.some((x) => x.nombre === f.nombre))).toBe(true)
      expect(i.ataque !== null).toBe(i.cobertura === 1)
    }
  })

  it('los equipos van con su nombre corto', () => {
    expect(incidentes.flatMap((i) => i.equipos).filter((e) => e.includes('.'))).toEqual([])
  })

  it('uno que no cumple el contrato es un error que dice qué campo falla', () => {
    expect(() => normalizarDetalle({ ...crudos[0], pattern_id: 'P9' })).toThrow('pattern_id')
    expect(() => normalizarDetalle({ ...crudos[0], score: '0,9' })).toThrow('score')
    expect(() => normalizarDetalle({ ...crudos[0], factors: [{ name: 'x' }] })).toThrow('value')
  })
})

describe('la copia de las pruebas', () => {
  it('hay unas para cada incidente, y las reglas que citan están', () => {
    expect(evidencias.map((e) => e.incidente).toSorted()).toEqual(incidentes.map((i) => i.id).toSorted())
    for (const e of evidencias) {
      const reglas = new Set(e.reglas.map((r) => r.id))
      expect(e.hechos.flatMap((h) => h.reglas).filter((r) => !reglas.has(r))).toEqual([])
    }
  })

  it('las reglas son de SigmaHQ: siempre llevan su autor', () => {
    expect(evidencias.flatMap((e) => e.reglas).filter((r) => r.autor.trim() === '')).toEqual([])
  })

  it('una prueba con una acción que no se conoce es un error', () => {
    const items = crudas[0].items as object[]
    expect(() => normalizarEvidencia({ ...crudas[0], items: [{ ...items[0], action: 'volar' }] })).toThrow('action')
  })
})
