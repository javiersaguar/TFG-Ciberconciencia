import { describe, expect, it } from 'vitest'

import type { Reproduccion } from '@/dominio/evaluacion'

import { lecturaEn, marcasDeHora, puntaDe } from './espera'

const DESDE = Date.UTC(2020, 4, 2, 7, 50, 47)
const r = {
  desde: DESDE,
  cola: [[0, 0], [60, 900], [120, 300], [300, 0]],
  esperas: [[31, 2], [70, 9.5], [89, 4], [120, 1.2]],
} as unknown as Reproduccion

describe('la espera de las alertas', () => {
  it('encuentra dónde la cola es más larga', () => {
    expect(puntaDe(r)).toBe(1)
  })

  it('lee un momento con las alertas de medio minuto alrededor', () => {
    expect(lecturaEn(r, 1)).toEqual({ momento: DESDE + 60_000, enCola: 900, alertas: 3, espera: 9.5 })
    expect(lecturaEn(r, 3)).toEqual({ momento: DESDE + 300_000, enCola: 0, alertas: 0, espera: undefined })
  })

  it('pone las marcas del eje en minutos en punto', () => {
    expect(marcasDeHora(DESDE, 900, 5).map((m) => m.segundo)).toEqual([253, 553, 853])
  })
})
