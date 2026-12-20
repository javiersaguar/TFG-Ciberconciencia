/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import crudo from './datos/resumen.json'
import { parsearJsonl } from './exportaciones'
import { normalizarIncidente, PATRONES } from './prioridad'
import { normalizarResumen } from './resumen'

const leer = (nombre: string) => parsearJsonl(readFileSync(resolve(process.cwd(), 'src/api/datos', nombre), 'utf8'), nombre)
const r = normalizarResumen(crudo)

describe('copia local del resumen', () => {
  it('cuadra con la copia de los incidentes y con la de las alertas', () => {
    const incidentes = leer('incidentes.jsonl').map(normalizarIncidente)
    expect(r.incidentes).toBe(incidentes.length)
    expect(r.capturas).toBe(new Set(incidentes.map((i) => i.captura)).size)
    expect(r.incidentesConGrafo).toBe(incidentes.filter((i) => i.ataque).length)
    expect(r.ataques).toBe(new Set(incidentes.flatMap((i) => i.ataque ?? [])).size)
    expect([r.altos, r.criticos]).toEqual([4, 5].map((s) => incidentes.filter((i) => i.severidad === s).length))
    for (const p of PATRONES) expect(r.porPatron[p]).toBe(incidentes.filter((i) => i.patron === p).length)
    const alertas = (leer('filas-alertas.jsonl') as unknown as { alert_count: number }[]).reduce((s, f) => s + f.alert_count, 0)
    expect(r.alertas).toBe(alertas)
    expect(r.alertasEnIncidentes).toBeLessThan(r.alertas)
  })

  it('una clave que la API no da es un cero; una que no es un número, un error', () => {
    expect(normalizarResumen({ ...crudo, by_severity: {} }).criticos).toBe(0)
    expect(() => normalizarResumen({ ...crudo, by_pattern: { P1: 'x' } })).toThrow('P1')
    expect(() => normalizarResumen({ ...crudo, events: undefined })).toThrow('events')
  })
})
