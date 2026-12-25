import { HELIOS } from '@/paginas/conciencia/organizaciones/helios'
import { rutaProbable } from '@/paginas/conciencia/razonamiento'
import { evaluar } from '@/paginas/conciencia/simulacion'

import { disponer, trazar, type Caja, type Disposicion } from './plano'
import { vistaSimulada, type Vista } from './vista'

const ev = evaluar(HELIOS, 62)
const HELIOS_62 = vistaSimulada(HELIOS, ev, rutaProbable(HELIOS, ev), new Set())
/** Tres zonas, como en los ataques reales. */
const TRES: Pick<Vista, 'zonas' | 'nodos'> = {
  zonas: ['a', 'b', 'c'].map((id) => ({ id, titulo: id })),
  nodos: [['a1', 'a'], ['b1', 'b'], ['b2', 'b'], ['b3', 'b'], ['c1', 'c']].map(([id, zona]) => ({ ...HELIOS_62.nodos[0], id, nombre: id, zona })),
}

const pisa = (a: Caja, b: Caja) => a.x < b.x + b.ancho && b.x < a.x + a.ancho && a.y < b.y + b.alto && b.y < a.y + a.alto
function comprobar(d: Disposicion, cuantos: number) {
  const cajas = [...d.cajas.values()]
  expect(cajas).toHaveLength(cuantos)
  for (const [i, a] of cajas.entries()) {
    expect(a.x).toBeGreaterThanOrEqual(0)
    expect(a.y).toBeGreaterThanOrEqual(0)
    expect(a.x + a.ancho).toBeLessThanOrEqual(d.ancho)
    expect(a.y + a.alto).toBeLessThanOrEqual(d.alto)
    for (const b of cajas.slice(i + 1)) expect(pisa(a, b)).toBe(false)
  }
}
const puntos = (linea: string) => (linea.match(/-?[\d.]+/g) ?? []).map(Number)

describe('dónde va cada equipo', () => {
  it.each([{ ancho: 1100, alto: 640 }, { ancho: 700, alto: 420 }, { ancho: 320, alto: 300 }])('ninguno se pisa ni se sale, con sitio para $ancho × $alto', (hueco) => {
    comprobar(disponer(TRES, hueco, false), 5)
    comprobar(disponer(HELIOS_62, hueco, false), HELIOS.activos.length)
    comprobar(disponer(HELIOS_62, hueco, true), HELIOS.activos.length)
  })
  it('pocas zonas van en columnas, muchas en franjas y en el móvil en una lista', () => {
    const hueco = { ancho: 1000, alto: 600 }
    expect(disponer(TRES, hueco, false).forma).toBe('columnas')
    expect(disponer(HELIOS_62, hueco, false).forma).toBe('franjas')
    expect(disponer(HELIOS_62, hueco, true).forma).toBe('lista')
  })
  it('las zonas siguen el orden de la red', () => {
    const { zonas } = disponer(TRES, { ancho: 1000, alto: 600 }, false)
    expect(zonas.map((z) => z.caja.x)).toEqual(zonas.map((z) => z.caja.x).toSorted((a, b) => a - b))
  })
})

describe('por dónde van los trazos', () => {
  const d = disponer(TRES, { ancho: 1000, alto: 600 }, false)
  it('salen de un equipo y acaban en el borde del otro', () => {
    const [t] = trazar([{ id: 'u', origen: 'a1', destino: 'c1' }], d)
    const [a, c] = [d.cajas.get('a1')!, d.cajas.get('c1')!]
    const p = puntos(t.linea)
    expect(p[0]).toBe(a.x + a.ancho)
    expect(p.at(-2)!).toBeLessThan(c.x)
    expect(puntos(t.punta)[0]).toBeCloseTo(c.x - 2, 1)
  })
  it('sin punta, la línea llega hasta el equipo', () => {
    const [t] = trazar([{ id: 'u', origen: 'a1', destino: 'c1' }], d, false)
    expect(puntos(t.linea).at(-2)).toBeCloseTo(d.cajas.get('c1')!.x, 1)
  })
  it('los que llegan al mismo equipo se separan, en el orden de donde vienen', () => {
    const llegan = trazar(['b3', 'b1', 'b2'].map((origen) => ({ id: origen, origen, destino: 'c1' })), d)
    const altura = Object.fromEntries(llegan.map((t) => [t.id, puntos(t.linea).at(-1)!]))
    expect(altura.b1).toBeLessThan(altura.b2)
    expect(altura.b2).toBeLessThan(altura.b3)
  })
  it('lo que une con un equipo que no está en la red no se dibuja', () => {
    expect(trazar([{ id: 'u', origen: 'a1', destino: 'nadie' }], d)).toEqual([])
  })
})
