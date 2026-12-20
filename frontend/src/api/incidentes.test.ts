import { describe, expect, it } from 'vitest'

import { cargarCampanaP2, cargarCampanasP1 } from './exportaciones'
import { CAMPANAS, CORPUS } from './simulado/corpus'
import { construirIncidentes } from './simulado/incidentes'

const incidentes = construirIncidentes(await cargarCampanasP1(), await cargarCampanaP2())

describe('campañas de la detección de octubre', () => {
  it('son las 12 documentadas', () => {
    expect(incidentes).toHaveLength(CAMPANAS.length)
    expect(incidentes).toHaveLength(CORPUS.campanasP1 + CORPUS.campanasP2)
  })

  it('las 12 tienen su confianza medida (21-10) y coincide con lo que la bitácora ya documentaba', () => {
    expect(incidentes.every((i) => i.confianza !== null)).toBe(true)
    const confianza = Object.fromEntries(incidentes.map((i) => [i.id, i.confianza]))
    // las que ya estaban en la bitácora (31-07) y las nuevas de apt29 (21-10 (2))
    expect(confianza).toMatchObject({ 'p1-lsass_campaign_01': 0.5, 'p1-lsass_campaign_02': 0.95, 'p1-lsass_campaign_04': 0.85, 'p1-scranton-1': 0.85, 'p1-nashua': 0.8, 'p1-scranton-2': 0.65, 'p2-scranton-nashua': 1 })
    for (const i of incidentes.filter((x) => x.patron === 'P1')) {
      expect(i.factores.reduce((s, f) => s + (f.presente ? f.peso : 0), 0)).toBeCloseTo(i.confianza!, 10)
    }
  })

  it('las campañas LSASS ya tienen host y ventana', () => {
    for (const i of incidentes.filter((x) => x.dataset.startsWith('LSASS'))) {
      expect(i.hosts).toHaveLength(1)
      expect(i.inicio).not.toBeNull()
      expect(i.fin).not.toBeNull()
    }
  })
})
