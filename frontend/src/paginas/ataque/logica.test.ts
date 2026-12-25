import { describe, expect, it } from 'vitest'

import { ACTIVIDAD_DIA2, DIA2, EVIDENCIAS, hora } from '@/pruebas/escenarios'

import { construirGrafo } from './grafo'
import { encuadreDe, filtrarGrafo, FILTROS_INICIALES, hitosDe, numerarPasos, pasoEn, recorridoHasta } from './logica'

const grafo = construirGrafo(DIA2, ACTIVIDAD_DIA2, new Map(EVIDENCIAS.map((x) => [x.incidente, x])))
const alControlador = DIA2.incidentes.find((i) => i.id.startsWith('ce92'))!.id
const todo = { incidente: null, ...FILTROS_INICIALES }
const equipos = (nodos: typeof grafo.nodos) => nodos.filter((n) => n.tipo === 'equipo').map((n) => n.titulo)

describe('filtros del grafo', () => {
  it('de entrada solo se oculta el tráfico normal del dominio', () => {
    const v = filtrarGrafo(grafo, todo)
    expect(v.aristas.some((a) => a.relacion === 'dominio')).toBe(false)
    expect(v.nodos).toHaveLength(grafo.nodos.length)
  })

  it('un incidente enseña solo lo suyo y los equipos por los que pasa', () => {
    const v = filtrarGrafo(grafo, { ...todo, incidente: alControlador })
    expect(equipos(v.nodos)).toEqual(['UTICA', 'NEWYORK'])
    expect(v.nodos.every((n) => n.incidentes.includes(alControlador))).toBe(true)
  })

  it('sin hipótesis desaparece lo que podría venir después y el equipo al que solo se llega así', () => {
    const v = filtrarGrafo(grafo, { ...todo, fundamentos: ['observado', 'inferido'] })
    expect(v.nodos.some((n) => n.tipo === 'posible')).toBe(false)
    expect(equipos(v.nodos)).not.toContain('10.0.1.10')
  })

  it('al quitar un equipo se van sus piezas y las relaciones que lo tocan', () => {
    const v = filtrarGrafo(grafo, { ...todo, equipos: ['UTICA'] })
    const ids = new Set(v.nodos.map((n) => n.id))
    expect(equipos(v.nodos)).toEqual(['UTICA'])
    expect(v.aristas.every((a) => ids.has(a.origen) && ids.has(a.destino))).toBe(true)
  })
})

describe('la secuencia', () => {
  it('un incidente conserva el número que sus pasos tienen en todo el ataque', () => {
    expect(hitosDe(grafo, alControlador).map((h) => h.numero)).toEqual([5, 7])
    expect(hitosDe(grafo, null)).toBe(grafo.hitos)
  })

  it('cada paso numera una pieza', () => {
    const numeros = numerarPasos(grafo.hitos)
    expect([...numeros.values()].flat().toSorted((a, b) => a - b)).toEqual(grafo.hitos.map((h) => h.numero))
  })

  it('lo de antes y lo de ahora no se mezclan con lo que falta', () => {
    const { antes, ahora } = recorridoHasta(grafo.hitos, 3)
    expect(ahora.has(grafo.hitos[3].nodos[0])).toBe(true)
    expect(antes.has(grafo.hitos[2].nodos[0])).toBe(true)
    expect(antes.has(grafo.hitos[8].nodos[0]) || ahora.has(grafo.hitos[8].nodos[0])).toBe(false)
  })

  it('un momento lleva al último paso que ya ha ocurrido', () => {
    expect(pasoEn(grafo.hitos, hora('08:00:00'))).toBe(3)
    expect(pasoEn(grafo.hitos, hora('07:51:00'))).toBeNull()
    // Lo que podría pasar no es un momento al que se llegue.
    expect(pasoEn(grafo.hitos, DIA2.fin)).toBe(9)
  })

  it('la cámara mira el paso y de dónde viene, sin los carriles', () => {
    const ids = encuadreDe(grafo.hitos, 4, grafo.nodos)
    expect(ids).toEqual(expect.arrayContaining([grafo.hitos[4].nodos[0], grafo.hitos[3].nodos[0]]))
    expect(ids.some((id) => id.startsWith('host-'))).toBe(false)
  })
})
