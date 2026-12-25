import { DIA1, DIA2, hora } from '@/pruebas/escenarios'

import { avanzar, cambios, marcas, posicion, type Ritmo } from './marcas'

describe('la línea de tiempo', () => {
  it('sitúa un momento entre el principio y el final, y no se sale', () => {
    expect(posicion(DIA2, DIA2.inicio)).toBe(0)
    expect(posicion(DIA2, DIA2.fin)).toBe(1)
    expect(posicion(DIA2, DIA2.inicio - 1000)).toBe(0)
    expect(posicion(DIA2, DIA2.fin + 1000)).toBe(1)
  })

  it.each([DIA1, DIA2])('marca todos los incidentes de $id y junta los que no caben por separado', (e) => {
    const puntos = marcas(e)
    expect(puntos.flatMap((m) => m.titulos)).toHaveLength(e.incidentes.length)
    for (const [i, m] of puntos.entries()) if (i) expect(m.donde - puntos[i - 1].donde).toBeGreaterThanOrEqual(0.035)
    // Al ir a una marca ya se conocen todos los que agrupa.
    expect(puntos.at(-1)!.en).toBe(Math.max(...e.incidentes.map((i) => i.hasta)))
  })

  it('avanza de cambio en cambio, sin dos casi a la vez', () => {
    const saltos = cambios(DIA2)
    expect(saltos).toEqual(saltos.toSorted((a, b) => a - b))
    for (const [i, t] of saltos.entries()) if (i) expect(t - saltos[i - 1]).toBeGreaterThanOrEqual(3000)
    expect(saltos).toContain(hora('08:04:25.741'))
  })
})

describe('reproducir', () => {
  const ritmo: Ritmo = { fin: 1000, ritmo: 2, paradas: [500], espera: 300 }

  it('avanza a ritmo constante', () => {
    expect(avanzar({ momento: 0, quieto: 0 }, 100, ritmo)).toEqual({ momento: 200, quieto: 0 })
  })

  it('se detiene justo en la parada aunque el paso la pase de largo', () => {
    expect(avanzar({ momento: 400, quieto: 0 }, 100, ritmo)).toEqual({ momento: 500, quieto: 300 })
  })

  it('gasta la parada antes de seguir y no vuelve a pararse en el mismo sitio', () => {
    expect(avanzar({ momento: 500, quieto: 300 }, 200, ritmo)).toEqual({ momento: 500, quieto: 100 })
    expect(avanzar({ momento: 500, quieto: 100 }, 150, ritmo)).toEqual({ momento: 600, quieto: 0 })
  })

  it('no pasa del final', () => {
    expect(avanzar({ momento: 900, quieto: 0 }, 5000, ritmo)).toEqual({ momento: 1000, quieto: 0 })
  })
})
