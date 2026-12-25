import { describe, expect, it } from 'vitest'

import { contextoDe, contextoHelios } from '@/pruebas/copiloto'
import { ACTIVIDAD_DIA1, ACTIVIDAD_DIA2, DIA1, DIA2, INCIDENTES } from '@/pruebas/escenarios'

import { aMedias, impactoPrevio, senalesReales, sinRegistros, sinTecnica, UMBRALES } from './senales'

const datos2 = { escenario: DIA2, actividad: ACTIVIDAD_DIA2, incidentes: INCIDENTES.filter((i) => i.captura === DIA2.captura), momento: DIA2.fin }
const datos1 = { escenario: DIA1, actividad: ACTIVIDAD_DIA1, incidentes: INCIDENTES.filter((i) => i.captura === DIA1.captura), momento: DIA1.fin }

describe('señales de las capturas reales', () => {
  it('día 2: cambios previos en SCRANTON, un robo a medias en UTICA y un equipo sin registros', () => {
    const [previo, medias, ciego] = contextoDe('dia2').senales
    expect(previo).toMatchObject({ detector: 'impacto-previo', equipo: 'SCRANTON' })
    expect(previo.porque).toMatch(/^3 alertas de «New Root.* desde las 07:50:54, 27 min 21 s antes de la primera conexión desde UTICA/)
    expect(medias).toMatchObject({ detector: 'a-medias', equipo: 'UTICA' })
    expect(ciego).toMatchObject({ detector: 'sin-registros', equipo: '10.0.1.10' })
  })

  it('día 1: cambios previos en NASHUA, alertas sueltas en SCRANTON y un equipo sin registros', () => {
    const lista = contextoDe('dia1').senales
    expect(lista.map((s) => [s.detector, s.equipo])).toEqual([['impacto-previo', 'NASHUA'], ['sin-tecnica', 'SCRANTON'], ['sin-registros', '10.0.1.10']])
    expect(lista[1].porque).toMatch(/alertas sin técnica de ATT&CK de 03:00/)
  })

  it('cada señal dice por qué salta, cuándo descartarla y a qué registros se refiere', () => {
    for (const c of [contextoDe('dia1'), contextoDe('dia2'), contextoHelios(120)]) {
      expect(c.senales.length).toBeGreaterThan(0)
      expect(new Set(c.senales.map((s) => s.id)).size).toBe(c.senales.length)
      for (const s of c.senales) {
        expect(s.umbral).not.toBe('')
        expect(s.descartar).toMatch(/^Desc/)
        expect(s.citas.length).toBeGreaterThan(0)
        for (const x of s.citas) expect(c.ids.has(x.id) || x.id.startsWith(`filtro:${c.caso}:`), x.id).toBe(true)
      }
    }
  })

  it('antes de que ocurra no se avisa', () => {
    expect(contextoDe('dia2', '07:54:00').senales).toEqual([])
    expect(contextoDe('dia2', '08:10:00').senales.map((s) => s.detector)).toEqual(['sin-registros'])
  })
})

describe('por debajo del umbral no hay señal', () => {
  it('cada detector con su límite', () => {
    expect(impactoPrevio(datos2, { caso: 'dia2' }, { ...UMBRALES.impactoPrevio, minimo: 4 })).toEqual([])
    expect(impactoPrevio(datos2, { caso: 'dia2' }, { ...UMBRALES.impactoPrevio, antelacion: 60 * 60_000 })).toEqual([])
    expect(sinTecnica(datos1, { caso: 'dia1' }, { ...UMBRALES.sinTecnica, minimo: 400 })).toEqual([])
    expect(sinTecnica(datos2, { caso: 'dia2' })).toEqual([])
    expect(aMedias(datos2, { caso: 'dia2' }, { etapas: 0 })).toEqual([])
    expect(sinRegistros({ ...datos2, escenario: { ...DIA2, equipos: DIA2.equipos.map((e) => ({ ...e, vigilado: true })) } }, { caso: 'dia2' })).toEqual([])
  })

  it('sin datos no hay nada que vigilar', () => {
    expect(senalesReales({ ...datos2, escenario: { ...DIA2, conexiones: [], incidentes: [] }, actividad: { alertas: [], conexiones: [] }, incidentes: [] }, { caso: 'dia2' })).toEqual([])
  })
})
