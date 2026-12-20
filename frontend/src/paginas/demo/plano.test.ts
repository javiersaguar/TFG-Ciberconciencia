import { describe, expect, it } from 'vitest'

import { ORGANIZACIONES, organizacion } from '../conciencia/organizaciones'
import { comoCamino, disponer, puntoEn, repartir, trazar, type Plano } from './plano'

/** Los huecos del mapa a 1920 × 1080, 1366 × 768 y 1280 × 720, y los de un móvil y una tableta en vertical. */
const HUECOS = [
  { ancho: 1920, alto: 640, rem: 20 },
  { ancho: 1366, alto: 420, rem: 16 },
  { ancho: 1280, alto: 372, rem: 16 },
  { ancho: 390, alto: 560, rem: 16 },
  { ancho: 768, alto: 635, rem: 16 },
]

const cajas = (p: Plano) =>
  [...p.centros].map(([id, c]) => ({ id, izq: c.x - p.nodo.ancho / 2, der: c.x + p.nodo.ancho / 2, arr: c.y - p.nodo.alto / 2, aba: c.y + p.nodo.alto / 2 }))

describe('disposición del mapa', () => {
  for (const org of ORGANIZACIONES) {
    it.each(HUECOS)(`${org.nombre} cabe entera en $ancho × $alto, con sitio para la nota de cada equipo`, (hueco) => {
      const plano = disponer(org, hueco)
      const lista = cajas(plano)
      const nota = plano.vertical ? 0 : 1.6 * hueco.rem
      expect(lista).toHaveLength(org.activos.length)
      for (const c of lista) {
        expect(c.izq, c.id).toBeGreaterThanOrEqual(0)
        expect(c.der, c.id).toBeLessThanOrEqual(hueco.ancho)
        expect(c.arr, c.id).toBeGreaterThanOrEqual(0)
        expect(c.aba + nota, c.id).toBeLessThanOrEqual(hueco.alto)
      }
      lista.forEach((a, i) =>
        lista.slice(i + 1).forEach((b) => {
          const pisa = a.izq < b.der && b.izq < a.der && a.arr < b.aba + nota && b.arr < a.aba + nota
          expect(pisa, `${a.id} y ${b.id}`).toBe(false)
        }),
      )
    })
  }

  it('en pantalla ancha las zonas son columnas y en el móvil, filas', () => {
    const org = organizacion('dmevals')
    const ancho = disponer(org, HUECOS[0])
    const movil = disponer(org, HUECOS[3])
    expect([ancho.vertical, movil.vertical]).toEqual([false, true])
    expect(ancho.centros.get('scranton')!.x).toBe(ancho.centros.get('nashua')!.x)
    expect(movil.centros.get('scranton')!.y).toBe(movil.centros.get('nashua')!.y)
  })
})

describe('líneas del mapa', () => {
  const plano = disponer(organizacion('dmevals'), HUECOS[0])
  const nodo = (id: string) => plano.centros.get(id)!

  it('entre zonas sale por la derecha de una tarjeta y llega a la izquierda de la otra', () => {
    const linea = trazar(plano, 'scranton', 'newyork')!
    const [p0, p1] = [linea[0], linea.at(-1)]
    expect(linea).toHaveLength(4)
    expect(p0).toEqual({ x: nodo('scranton').x + plano.nodo.ancho / 2, y: nodo('scranton').y })
    expect(p1).toEqual({ x: nodo('newyork').x - plano.nodo.ancho / 2, y: nodo('newyork').y })
  })

  it.each(HUECOS)('ninguna línea pasa por detrás de una tarjeta en $ancho × $alto', (hueco) => {
    for (const org of ORGANIZACIONES) {
      const p = disponer(org, hueco)
      for (const e of org.enlaces) {
        const puntos = repartir(trazar(p, e.desde, e.hasta)!, 60)
        for (const c of cajas(p).filter((x) => x.id !== e.desde && x.id !== e.hasta)) {
          const tapada = puntos.some((q) => q.x > c.izq && q.x < c.der && q.y > c.arr && q.y < c.aba)
          expect(tapada, `${e.desde} → ${e.hasta} tras ${c.id}`).toBe(false)
        }
      }
    }
  })

  it('dentro de una zona, un arco por la izquierda que sobresale más cuanto más lejos va', () => {
    const borde = nodo('scranton').x - plano.nodo.ancho / 2
    const cerca = trazar(plano, 'scranton', 'nashua')!
    const lejos = trazar(plano, 'scranton', 'utica')!
    expect(cerca[0].x).toBe(borde)
    expect(cerca[3].x).toBe(borde)
    expect(puntoEn(cerca, 0.5).x).toBeLessThan(borde - plano.nodo.alto / 2)
    expect(puntoEn(lejos, 0.5).x).toBeLessThan(puntoEn(cerca, 0.5).x)
  })

  it.each(HUECOS)('ningún arco llega a la zona de al lado en $ancho × $alto', (hueco) => {
    for (const org of ORGANIZACIONES) {
      const p = disponer(org, hueco)
      for (const e of org.enlaces) {
        const t = trazar(p, e.desde, e.hasta)!
        if (p.vertical || t[0].x !== t[3].x) continue
        expect(puntoEn(t, 0.5).x, `${e.desde} → ${e.hasta}`).toBeGreaterThan(t[0].x - p.hueco)
      }
    }
  })

  it('no hay línea hacia uno mismo ni hacia un equipo que no está', () => {
    expect(trazar(plano, 'scranton', 'scranton')).toBeNull()
    expect(trazar(plano, 'scranton', 'desconocido')).toBeNull()
  })

  it('reparte las evidencias a distancias iguales, en orden y sin tocar los extremos', () => {
    const trazo = trazar(plano, 'scranton', 'newyork')!
    const puntos = repartir(trazo, 8)
    expect(puntos).toHaveLength(8)
    const recorrido = [trazo[0], ...puntos, trazo[3]]
    const pasos = recorrido.slice(1).map((p, i) => Math.hypot(p.x - recorrido[i].x, p.y - recorrido[i].y))
    expect(Math.max(...pasos) / Math.min(...pasos)).toBeLessThan(1.05)
    expect(repartir(trazo, 0)).toEqual([])
  })

  it('el camino empieza y acaba donde la curva', () => {
    const trazo = trazar(plano, 'newyork', 'erp')!
    expect(puntoEn(trazo, 0)).toEqual(trazo[0])
    expect(puntoEn(trazo, 1)).toEqual(trazo[3])
    expect(comoCamino(trazo)).toMatch(/^M[\d.]+,[\d.]+ C[\d.]+,[\d.]+ [\d.]+,[\d.]+ [\d.]+,[\d.]+$/)
  })
})
