import { describe, expect, it } from 'vitest'

import { ACTIVIDAD_DIA1, ACTIVIDAD_DIA2, DIA1, DIA2, EVIDENCIAS } from '@/pruebas/escenarios'

import { ajuste, disponer, primerHueco, repartirEnColumnas, repartirEnFilas, type Caja, type Eje } from './disposicion'
import { construirGrafo, EXTERIOR } from './grafo'
import { filtrarGrafo, FILTROS_INICIALES } from './logica'

const evidencias = new Map(EVIDENCIAS.map((x) => [x.incidente, x]))
const grafos = [construirGrafo(DIA2, ACTIVIDAD_DIA2, evidencias), construirGrafo(DIA1, ACTIVIDAD_DIA1, evidencias)]
const lienzos = [{ ancho: 816, alto: 700 }, { ancho: 1250, alto: 880 }, { ancho: 340, alto: 420 }]

const chocan = (a: Caja, b: Caja) => a.x < b.x + b.ancho && b.x < a.x + a.ancho && a.y < b.y + b.alto && b.y < a.y + a.alto
const cadaCaso = grafos.flatMap((g, n) => lienzos.flatMap((lienzo) => (['orden', 'escala'] as const).map((eje) => [n === 0 ? 'día 2' : 'día 1', eje, `${lienzo.ancho}×${lienzo.alto}`, g, lienzo] as const)))

describe('la disposición del grafo', () => {
  it.each(cadaCaso)('%s, %s, %s: nada se pisa y todo queda dentro de su carril', (_, eje: Eje, __, g, lienzo) => {
    const v = filtrarGrafo(g, { incidente: null, ...FILTROS_INICIALES })
    const d = disponer(v.nodos, v.aristas, eje, lienzo)
    const piezas = v.nodos.filter((n) => n.tipo !== 'equipo')
    for (const n of piezas) {
      const caja = d.cajas.get(n.id)!
      const carril = d.cajas.get(n.carril === EXTERIOR ? EXTERIOR : `host-${n.carril.toLowerCase()}`)!
      expect(caja.x).toBeGreaterThanOrEqual(carril.x)
      expect(caja.x + caja.ancho).toBeLessThanOrEqual(carril.x + carril.ancho)
      expect(caja.y).toBeGreaterThanOrEqual(carril.y)
      expect(caja.y + caja.alto).toBeLessThanOrEqual(carril.y + carril.alto)
      expect(piezas.filter((x) => x.id > n.id && chocan(caja, d.cajas.get(x.id)!)).map((x) => `${n.titulo} con ${x.titulo}`)).toEqual([])
    }
    expect(d.trazos.size).toBe(v.aristas.length)
    expect([...d.trazos.values()].filter((t) => /NaN|Infinity/.test(t.camino))).toEqual([])
  })

  it('en orden, el tiempo va de izquierda a derecha', () => {
    const [g] = grafos
    const d = disponer(g.nodos, g.aristas, 'orden', lienzos[1])
    const conHora = g.nodos.filter((n) => n.tipo === 'hecho' || n.tipo === 'programa').toSorted((a, b) => a.ms! - b.ms!)
    const xs = conHora.map((n) => d.cajas.get(n.id)!.x)
    expect(xs).toEqual(xs.toSorted((a, b) => a - b))
  })

  it('en una pantalla grande el ataque entero cabe casi a su tamaño', () => {
    const [g] = grafos
    const v = filtrarGrafo(g, { incidente: null, ...FILTROS_INICIALES })
    expect(ajuste(disponer(v.nodos, v.aristas, 'orden', lienzos[1]), lienzos[1])).toBeGreaterThan(0.9)
  })

  it('sin nada que colocar no falla', () => {
    expect(disponer([], [], 'orden', lienzos[0]).cajas.size).toBe(0)
  })
})

describe('repartos', () => {
  it('lo que no cabe en una fila pasa a la siguiente', () => {
    const filas = repartirEnFilas([{ id: 'a', x: 0, ancho: 100 }, { id: 'b', x: 50, ancho: 100 }, { id: 'c', x: 110, ancho: 10 }], 8)
    expect([...filas]).toEqual([['a', 0], ['b', 1], ['c', 0]])
  })

  it('lo casi simultáneo comparte columna', () => {
    const { momentos, columna } = repartirEnColumnas([{ id: 'b', ms: 61_000 }, { id: 'a', ms: 60_000 }, { id: 'c', ms: 90_000 }])
    expect(momentos).toEqual([60_000, 90_000])
    expect(columna.get('b')).toBe(0)
  })

  it('una pastilla va al primer hueco libre', () => {
    const ocupadas = [{ x: 0, y: 0, ancho: 100, alto: 60 }, { x: 0, y: 100, ancho: 100, alto: 60 }]
    expect(primerHueco(ocupadas, { x: 10, ancho: 50, alto: 20 }, 0, { x: 8, y: 8 })).toBe(68)
    expect(primerHueco(ocupadas, { x: 10, ancho: 50, alto: 40 }, 0, { x: 8, y: 8 })).toBe(168)
    expect(primerHueco(ocupadas, { x: 200, ancho: 50, alto: 40 }, 0, { x: 8, y: 8 })).toBe(0)
  })
})
