import { describe, expect, it } from 'vitest'

import { aEsfera, type Vec3 } from '@/componentes/tierra/esfera'

import { FLUJO_HELIOS as flujo } from './ejemplo'
import { encuadrePais, encuadrePlano, encuadreTraza, girarVista, margenDe, mundoEntero } from './encuadres'
import { alertasEnVentana, INICIO_MS, vistaFlujo, type Alerta } from './flujo'
import { ALTO, ANCHO, enPlano } from './paises'

const latLon = (v: Vec3) => {
  const r = Math.hypot(...v)
  return { lat: (Math.asin(v[1] / r) * 180) / Math.PI, lon: (Math.atan2(v[0], v[2]) * 180) / Math.PI, r }
}
const alertas = alertasEnVentana(flujo, INICIO_MS)

describe('las flechas del globo', () => {
  const inicio = aEsfera(20, 10, 4.4)

  it('cada una mueve la vista 20 grados en su sentido y conserva la distancia', () => {
    const casos = [
      ['arriba', 40, 10],
      ['abajo', 0, 10],
      ['izquierda', 20, -10],
      ['derecha', 20, 30],
    ] as const
    for (const [sentido, lat, lon] of casos) {
      const v = latLon(girarVista(inicio, sentido))
      expect(v.lat, sentido).toBeCloseTo(lat, 6)
      expect(v.lon, sentido).toBeCloseTo(lon, 6)
      expect(v.r, sentido).toBeCloseTo(4.4, 6)
    }
  })

  it('no pasan por encima de los polos y dan la vuelta por el antimeridiano', () => {
    let v: Vec3 = inicio
    for (let i = 0; i < 10; i++) v = girarVista(v, 'arriba')
    expect(latLon(v).lat).toBeCloseTo(75, 6)
    expect(latLon(girarVista(aEsfera(0, 170, 2), 'derecha')).lon).toBeCloseTo(-170, 6)
  })
})

describe('con un país filtrado, a qué mira el globo', () => {
  const [madrid, singapur] = ['madrid', 'singapur'].map((id) => flujo.ubicaciones.find((u) => u.id === id)!)
  const una = (id: string, sale: number, nivel: Alerta['nivel']): Alerta => ({ ...alertas[0], id, sale, nivel, desde: madrid, hasta: singapur })

  it('al país, hasta que llegue una alerta suya que importe', () => {
    const antes = [una('a', 1000, 'critical')]
    expect(encuadrePais('ESP', antes, 5000)?.clave).toBe('país ESP')
    expect(encuadrePais('ESP', [una('b', 6000, 'low'), ...antes], 5000)?.clave).toBe('país ESP')
    expect(encuadrePais('ESP', [una('c', 7000, 'medium'), una('b', 6000, 'low'), ...antes], 5000)?.clave).toBe('traza c')
  })

  it('Singapur no tiene polígono a esta escala: se mira a la ciudad', () => {
    expect(latLon(encuadrePais('SGP', [una('a', 0, 'low')], 5000)!.direccion).lon).toBeCloseTo(singapur.lon, 0)
    expect(encuadrePais('XXX', [], 0)).toBeUndefined()
  })

  it('nunca se acerca tanto que las fronteras se vean a trazos', () => {
    const [barcelona] = flujo.ubicaciones.filter((u) => u.id === 'barcelona')
    expect(encuadreTraza({ id: 'corta', desde: madrid, hasta: barcelona }).distancia).toBeGreaterThanOrEqual(2.8)
  })
})

describe('el mapa en plano', () => {
  const hueco = { ancho: 820, alto: 740 }
  const margen = margenDe(hueco.ancho)
  /** Dónde cae un sitio, desde la esquina del lienzo. */
  const cae = (lugar: { lat: number; lon: number }, v: { x: number; y: number; escala: number }) => {
    const [x, y] = enPlano(lugar)
    return [hueco.ancho / 2 + v.x + (x - ANCHO / 2) * v.escala, hueco.alto / 2 + v.y + (y - ALTO / 2) * v.escala]
  }

  it('sin nada que mirar se ve entero, en el hueco que dejan el titular y la leyenda', () => {
    const v = encuadrePlano(vistaFlujo(flujo, alertas, INICIO_MS), undefined, hueco, margen)
    expect(v).toEqual({ clave: 'mundo', ...mundoEntero(hueco, margen) })
    expect(ANCHO * v.escala).toBeLessThanOrEqual(hueco.ancho - margen.izquierda - margen.derecha + 1e-9)
    expect(ALTO * v.escala).toBeLessThanOrEqual(hueco.alto - margen.arriba - margen.abajo + 1e-9)
  })

  it('una alerta elegida cabe con sus dos extremos y sitio para sus nombres', () => {
    for (const elegida of alertas.slice(0, flujo.rutas.length)) {
      const v = encuadrePlano(vistaFlujo(flujo, alertas, INICIO_MS, elegida), elegida.id, hueco, margen)
      for (const lugar of [elegida.desde, elegida.hasta]) {
        const [x, y] = cae(lugar, v)
        expect(x, `${elegida.titulo} en ${lugar.ciudad}`).toBeGreaterThan(20)
        expect(x).toBeLessThan(hueco.ancho - 20)
        expect(y).toBeGreaterThan(margen.arriba)
        expect(y).toBeLessThan(hueco.alto - margen.abajo)
      }
      // y si el mapa es más alto que el lienzo, no asoma su borde
      if (ALTO * v.escala > hueco.alto) expect(Math.abs(v.y)).toBeLessThanOrEqual((ALTO * v.escala - hueco.alto) / 2 + 1e-9)
    }
  })

  it('con un país, va a él y lo deja en el centro', () => {
    const v = encuadrePlano(vistaFlujo(flujo, alertas, INICIO_MS, undefined, 'SGP'), undefined, hueco, margen)
    expect(v.clave).toBe('país SGP')
    expect(cae({ lat: 1.35, lon: 103.82 }, v)[0]).toBeCloseTo(hueco.ancho / 2, 0)
  })
})
