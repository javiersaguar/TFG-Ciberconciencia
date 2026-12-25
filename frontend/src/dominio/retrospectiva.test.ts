import { DIA1, DIA2, hora } from '@/pruebas/escenarios'

import { tituloPaso } from './pasos'
import { recomendar } from './plan'
import { situar, type Medida } from './razonador'
import { avancesReales, margenes, pasosReales, repasar, type PasoReal } from './retrospectiva'
import { hora as enHora } from './texto'

const leer = (lista: PasoReal[]) => lista.map((r) => `${enHora(r.en)} ${tituloPaso(r.paso)}`)
const aislar = (valor: string): Medida => ({ tipo: 'aislar', valor })

describe('lo que el atacante fue consiguiendo', () => {
  it('día 2: de UTICA al controlador de dominio y de ahí a SCRANTON', () => {
    expect(leer(avancesReales(DIA2))).toEqual([
      '07:55:27 Entra en UTICA',
      '07:58:52 Se hace administrador de UTICA',
      '07:58:52 Roba la contraseña de mscott',
      '07:58:52 Roba la contraseña de dschrute',
      '08:02:44 Salta a NEWYORK con una contraseña robada',
      '08:17:35 Copia la contraseña de kmalone del controlador de dominio',
      '08:18:15 Salta a SCRANTON con una contraseña robada',
    ])
  })
  it('día 1: de SCRANTON a NASHUA', () => {
    expect(leer(avancesReales(DIA1))).toEqual([
      '02:55:59 Entra en SCRANTON',
      '03:00:29 Se hace administrador de SCRANTON',
      '03:00:29 Roba la contraseña de pbeesly',
      '03:09:23 Salta a NASHUA con una contraseña robada',
    ])
  })
  it('ningún paso va antes de lo que necesita', () => {
    for (const e of [DIA1, DIA2]) {
      const orden = pasosReales(e)
      orden.forEach((r, i) => {
        if (i > 0) expect(r.en).toBeGreaterThanOrEqual(orden[i - 1].en)
        for (const req of r.paso.requiere) {
          const lo = orden.findIndex((x) => x.paso.concluye === req)
          if (lo >= 0) expect(orden[lo].en).toBeLessThanOrEqual(r.en)
        }
      })
    }
  })
})

describe('repasar', () => {
  it('aislar UTICA con el primer incidente evita todo lo que vino después', () => {
    const r = repasar(DIA2, hora('07:58:07'), [aislar('UTICA')])
    expect(r.siguen).toEqual([])
    expect(r.salvados).toEqual(['NEWYORK', 'SCRANTON'])
  })
  it('siete minutos después, aislar UTICA ya solo salva SCRANTON', () => {
    const r = repasar(DIA2, hora('08:04:25'), [aislar('UTICA')])
    expect(r.salvados).toEqual(['SCRANTON'])
    expect(leer(r.siguen)).toEqual(['08:17:35 Copia la contraseña de kmalone del controlador de dominio'])
  })
  it('lo que necesitaba algo que ya no consigue tampoco ocurre', () => {
    // NEWYORK aislado: no copia la contraseña de kmalone, y sin ella no hay salto a SCRANTON.
    const r = repasar(DIA2, hora('08:05:52'), [aislar('NEWYORK')])
    expect(leer(r.impedidos)).toEqual(['08:17:35 Copia la contraseña de kmalone del controlador de dominio', '08:18:15 Salta a SCRANTON con una contraseña robada'])
  })
  it('cambiar la contraseña robada corta los saltos que la usan', () => {
    expect(repasar(DIA1, hora('03:05:17'), [{ tipo: 'cuenta', valor: 'pbeesly' }]).salvados).toEqual(['NASHUA'])
  })
  it('sin medidas pasa lo que pasó, y al final no queda nada por evitar', () => {
    const sin = repasar(DIA2, hora('07:58:07'), [])
    expect(sin.impedidos).toEqual([])
    expect(sin.siguen).toHaveLength(6)
    expect(repasar(DIA2, DIA2.fin, [aislar('UTICA')])).toEqual({ impedidos: [], siguen: [], salvados: [] })
  })
})

describe('margenes', () => {
  const minutos = (e: typeof DIA2) => margenes(e).map((m) => [m.equipo, Math.round((m.cae - m.aviso) / 1000)])
  it('cuánto hubo entre el primer incidente y cada caída', () => {
    expect(minutos(DIA2)).toEqual([['NEWYORK', 277], ['SCRANTON', 1209]])
    expect(minutos(DIA1)).toEqual([['NASHUA', 247]])
  })
  it('lo recomendado en ese momento las habría evitado todas', () => {
    for (const e of [DIA1, DIA2]) {
      const lista = margenes(e)
      const { aviso } = lista[0]
      expect(repasar(e, aviso, recomendar(e, situar(e, aviso)).minimo.medidas).salvados).toEqual(lista.map((m) => m.equipo))
    }
  })
})
