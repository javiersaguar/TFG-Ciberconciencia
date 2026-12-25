import { PATRONES } from '@/dominio/patrones'
import { filasDe } from '@/pruebas/datos'

import crudo from './datos/resumen.json'
import { normalizarDetalle } from './incidentes'
import { normalizarResumen } from './resumen'

const r = normalizarResumen(crudo)

describe('la copia del resumen', () => {
  it('cuadra con la copia de los incidentes y con la de las alertas', () => {
    const incidentes = filasDe('incidentes.jsonl').map(normalizarDetalle)
    expect(r.incidentes).toBe(incidentes.length)
    expect(r.capturas).toBe(new Set(incidentes.map((i) => i.captura)).size)
    expect(r.incidentesConGrafo).toBe(incidentes.filter((i) => i.ataque).length)
    expect(r.ataques).toBe(new Set(incidentes.flatMap((i) => i.ataque ?? [])).size)
    expect([r.altos, r.criticos]).toEqual([4, 5].map((s) => incidentes.filter((i) => i.severidad === s).length))
    for (const p of PATRONES) expect(r.porPatron[p]).toBe(incidentes.filter((i) => i.patron === p).length)
    expect(r.alertas).toBe(filasDe('filas-alertas.jsonl').reduce((s, f) => s + (f.alert_count as number), 0))
    expect(r.alertasEnIncidentes).toBeLessThan(r.alertas)
  })

  it('una clave que la API no da es un cero; una que no es un número, un error', () => {
    expect(normalizarResumen({ ...crudo, by_severity: {} }).criticos).toBe(0)
    expect(() => normalizarResumen({ ...crudo, by_pattern: { P1: 'x' } })).toThrow('P1')
    expect(() => normalizarResumen({ ...crudo, events: undefined })).toThrow('events')
  })
})
