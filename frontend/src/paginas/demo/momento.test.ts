import { describe, expect, it } from 'vitest'

import { compasDe } from './coreografia'
import { aHora, aSegundos } from './hora'
import { leerMomento } from './momento'
import { c01, r02, v01 } from './muestras'

describe('lo que se ve en cada momento', () => {
  it('elegir un hito anterior es volver a ese momento: mapa, texto y hora', () => {
    const atras = leerMomento(c01(6), 1)
    expect(atras.hora).toBe('02:58:30')
    expect(atras.relato.titulo).toBe('Escalada de privilegios')
    expect(atras.mapa!.saltos).toEqual([])
    expect(atras.mapa).toEqual(leerMomento(c01(2), 1).mapa)
  })

  it('un hito sin hora conserva la última conocida, y antes de empezar no hay ninguna', () => {
    expect(leerMomento(c01(7), 6).hora).toBe('03:09:29')
    expect(leerMomento(c01(0), -1)).toMatchObject({ hora: '', escena: 'red' })
  })

  it('fuera del mapa no hay proyección: ni en el laboratorio ni en una decisión', () => {
    expect(leerMomento(v01(), 2)).toMatchObject({ escena: 'laboratorio', proyeccion: null, mapa: null })
    expect(leerMomento(r02(2), 1).escena).toBe('decision')
  })
})

describe('hora de los hitos', () => {
  it('va y vuelve sin perder nada', () => {
    for (const hora of ['00:00:00', '02:58:30', '23:59:59']) expect(aHora(aSegundos(hora)!)).toBe(hora)
  })

  it('lo que no es una hora completa no se anima', () => {
    expect([aSegundos(''), aSegundos('3:09'), aSegundos('ayer')]).toEqual([null, null, null])
  })
})

it('lo que ya se había visto cambia todo a la vez, sin esperas', () => {
  expect(new Set(Object.values(compasDe('quieto', 8)))).toEqual(new Set([0]))
})
