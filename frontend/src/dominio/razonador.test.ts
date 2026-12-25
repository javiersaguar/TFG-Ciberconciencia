import { describe, expect, it } from 'vitest'

import { ESCENARIOS } from '@/pruebas/escenarios'

import casos from './contencion.casos.json'
import { momentosClave } from './escenario'
import { alcanzar, camino, medidasPosibles, situar, type Medida, type TipoMedida } from './razonador'

interface Bloque {
  scenario_id: string
  momentos: string[]
  medidas: [TipoMedida, string][]
  estados: string[]
  /** [momento, medidas, equipo supuesto, incidente descartado, lo que ya tiene, lo que alcanza] */
  casos: [number, number[], string | null, string | null, number[], number[]][]
}

describe.each(casos as unknown as Bloque[])('$scenario_id: el navegador razona igual que Soufflé', (bloque) => {
  const e = ESCENARIOS.find((x) => x.id === bloque.scenario_id)!

  it('conoce los mismos momentos y las mismas medidas', () => {
    expect(momentosClave(e)).toEqual(bloque.momentos.map((m) => Date.parse(m)))
    const claves = (m: Medida[]) => m.map((x) => `${x.tipo}:${x.valor}`).sort()
    expect(claves(medidasPosibles(e))).toEqual(bloque.medidas.map(([t, v]) => `${t}:${v}`).sort())
  })

  it(`da el mismo resultado en los ${bloque.casos.length} casos`, () => {
    const distintos: string[] = []
    for (const [momento, medidas, supuesto, descartado, tiene, alcanza] of bloque.casos) {
      const punto = situar(e, Date.parse(bloque.momentos[momento]), {
        descartados: new Set(descartado ? [descartado] : []),
        tomados: supuesto ? [supuesto] : [],
      })
      const aplicadas = medidas.map((i): Medida => ({ tipo: bloque.medidas[i][0], valor: bloque.medidas[i][1] }))
      const texto = (estados: Iterable<string>) => [...estados].sort().join(' ')
      const deSouffle = (indices: number[]) => texto(indices.map((i) => bloque.estados[i]))
      const caso = `${bloque.momentos[momento]} ${JSON.stringify(aplicadas)} supuesto ${supuesto} descartado ${descartado}`
      if (texto(punto.establecido) !== deSouffle(tiene)) distintos.push(`tiene · ${caso}`)
      if (texto(alcanzar(e, punto, aplicadas).keys()) !== deSouffle(alcanza)) distintos.push(`alcanza · ${caso}`)
    }
    expect(distintos).toEqual([])
  })
})

describe('camino', () => {
  const dia2 = ESCENARIOS.find((x) => x.id === 'apt29-day2')!

  it('da los pasos en el orden en que el atacante tendría que darlos', () => {
    const punto = situar(dia2, Date.parse('2020-05-02T08:05:52.500Z'))
    const alcance = alcanzar(dia2, punto)
    const vistos = new Set(punto.establecido)
    for (const estado of alcance.keys()) {
      const hecho = new Set(vistos)
      for (const paso of camino(alcance, estado)) {
        expect(paso.requiere.every((r) => hecho.has(r) || (r.endsWith(':user') && hecho.has(r.replace(/user$/, 'admin'))))).toBe(true)
        hecho.add(paso.concluye)
      }
    }
  })

  it('no propone ningún paso para lo que el atacante ya tiene', () => {
    const punto = situar(dia2, dia2.fin)
    const alcance = alcanzar(dia2, punto)
    for (const estado of punto.establecido) expect(camino(alcance, estado)).toEqual([])
  })
})
