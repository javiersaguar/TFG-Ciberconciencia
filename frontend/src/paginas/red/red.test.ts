import { evaluar as evaluarPlan } from '@/dominio/plan'
import { situar } from '@/dominio/razonador'
import { hitoEn, relato } from '@/dominio/relato'
import { componer } from '@/dominio/situacion'
import type { Escenario } from '@/dominio/escenario'
import type { Medida } from '@/dominio/razonador'
import { HELIOS } from '@/paginas/conciencia/organizaciones/helios'
import { enRiesgo, rutaProbable } from '@/paginas/conciencia/razonamiento'
import { evaluar } from '@/paginas/conciencia/simulacion'
import { ACTIVIDAD_DIA1, ACTIVIDAD_DIA2, DIA1, DIA2, EVIDENCIAS, hora } from '@/pruebas/escenarios'

import { colocar, curvaDe, encuadreDelFoco, puntoEn, recorridoCable } from './maqueta'
import { describirSalto, totalDe, vistaReal, vistaSimulada, type Vista } from './vista'

const PRUEBAS = new Map(EVIDENCIAS.map((e) => [e.incidente, e]))

function enMomento(e: Escenario, hms: string | undefined, medidas: Medida[] = []): Vista {
  const momento = hms ? hora(hms) : e.fin
  const punto = situar(e, momento)
  const actual = evaluarPlan(e, punto)
  return vistaReal({
    escenario: e,
    situacion: componer(e, punto, actual, evaluarPlan(e, punto, medidas)),
    momento,
    alertas: (e === DIA1 ? ACTIVIDAD_DIA1 : ACTIVIDAD_DIA2).alertas,
    hito: hitoEn(relato(e, PRUEBAS), momento),
  })
}
const estados = (v: Vista) => Object.fromEntries(v.nodos.filter((n) => !n.oculto).map((n) => [n.nombre, n.estado]))
const saltos = (v: Vista, tipo: string) => v.saltos.filter((s) => s.tipo === tipo).map((s) => `${s.origen}>${s.destino}`)

describe('vistaReal', () => {
  it('al principio nadie sabe quién es el atacante', () => {
    const v = enMomento(DIA2, '07:56:00')
    expect(v.nodos.find((n) => n.nombre === '192.168.0.4')).toMatchObject({ estado: 'externo', tipo: 'web', oculto: false })
    expect(v.saltos).toEqual([])
    expect(v.foco).toBeUndefined()
  })
  it('a mitad del día 2 ha saltado a NEWYORK y puede seguir', () => {
    const v = enMomento(DIA2, '08:05:52.419')
    expect(estados(v)).toMatchObject({ '192.168.0.4': 'atacante', UTICA: 'tomado', NEWYORK: 'tomado', SCRANTON: 'alcanzable', NASHUA: 'alcanzable' })
    expect(saltos(v, 'confirmado').sort()).toEqual(['192.168.0.4>UTICA', 'UTICA>NEWYORK'])
    expect(v.nodos.find((n) => n.nombre === '10.0.1.10')!.tipo).toBe('desconocido')
    expect(totalDe(v.nodos.find((n) => n.nombre === 'UTICA')!.alertas)).toBeGreaterThan(100)
  })
  it('las medidas aíslan equipos y cortan saltos', () => {
    const v = enMomento(DIA2, '08:04:25', [{ tipo: 'aislar', valor: 'UTICA' }])
    expect(estados(v)).toMatchObject({ UTICA: 'tomado-aislado', NEWYORK: 'protegido' })
    expect(saltos(v, 'posible')).toEqual([])
    expect(saltos(v, 'cortado').length).toBeGreaterThan(0)
  })
  it('cuenta las alertas de cada equipo hasta el final', () => {
    const v = enMomento(DIA2, undefined)
    const suma = v.nodos.reduce((s, n) => s + totalDe(n.alertas), 0)
    expect(suma).toBe(360)
    expect(totalDe(v.nodos.find((n) => n.nombre === 'UTICA')!.alertas)).toBe(317)
  })
})

describe('vistaSimulada', () => {
  const en = (t: number, acciones: Parameters<typeof evaluar>[2] = []) => {
    const ev = evaluar(HELIOS, t, acciones)
    return vistaSimulada(HELIOS, ev, rutaProbable(HELIOS, ev), enRiesgo(HELIOS, ev))
  }
  it('en calma no hay saltos y con el ataque se ven los dados y el que viene', () => {
    expect(en(0).saltos).toEqual([])
    const v = en(62)
    expect(v.nodos.find((n) => n.id === 'dc')!.estado).toBe('tomado')
    expect(v.saltos.filter((s) => s.ultimo)).toHaveLength(1)
    expect(v.saltos.some((s) => s.tipo === 'posible')).toBe(true)
    expect(v.foco).toMatchObject({ desde: 'pc-fin', hasta: 'dc' })
  })
  it('un paso impedido se ve cortado y el equipo, aislado', () => {
    const v = en(60, [{ clave: 'aislar:pc-mkt', titulo: 'Aislar', efecto: { tipo: 'aislar', activo: 'pc-mkt' }, t: 40 }])
    expect(v.nodos.find((n) => n.id === 'pc-mkt')!.estado).toBe('tomado-aislado')
    expect(v.saltos.find((s) => s.origen === 'pc-mkt' && s.destino === 'pc-fin')!.tipo).toBe('cortado')
  })
})

describe('la maqueta', () => {
  const casos = [enMomento(DIA1, undefined), enMomento(DIA2, undefined), vistaSimulada(HELIOS, evaluar(HELIOS, 122), null, new Set())]
  it('cada peana cabe en su plataforma y ninguna pisa a otra', () => {
    for (const v of casos) {
      const c = colocar(v)
      expect(c.sitios.size).toBe(v.nodos.length)
      const peanas = [...c.sitios.values()].map((s) => s.peana)
      peanas.forEach((a, i) => peanas.slice(i + 1).forEach((b) => expect(Math.hypot(a.centro[0] - b.centro[0], a.centro[2] - b.centro[2])).toBeGreaterThan(2.4)))
      for (const n of v.nodos) {
        const p = c.plataformas.find((x) => x.id === n.zona)!
        const { centro, medidas } = c.sitios.get(n.id)!.peana
        expect(Math.abs(centro[0] - p.centro[0]) + medidas[0] / 2).toBeLessThan(p.medidas[0] / 2)
        expect(Math.abs(centro[2]) + medidas[2] / 2).toBeLessThan(p.medidas[2] / 2)
      }
    }
  })
  it('solo los equipos vigilados tienen columna de alertas', () => {
    const { sitios } = colocar(casos[1])
    expect([...sitios].flatMap(([id, s]) => (s.torre ? [id] : [])).sort()).toEqual(['NASHUA', 'NEWYORK', 'SCRANTON', 'UTICA'])
    expect(casos[1].maximoAlertas).toBe(317)
  })
  it('los rótulos van al lado si caben en el pasillo', () => {
    expect(casos.map((v) => colocar(v).rotulosAlLado)).toEqual([true, true, false])
  })
  it('el sitio no depende del momento', () => {
    const peanas = (v: Vista) => [...colocar(v).sitios].map(([id, s]) => [id, s.peana.centro])
    expect(peanas(enMomento(DIA2, '07:51:00'))).toEqual(peanas(enMomento(DIA2, undefined)))
  })
  it('un salto va de cima a cima por el aire, y el cable por el suelo', () => {
    const v = enMomento(DIA2, undefined)
    const c = colocar(v)
    for (const s of v.saltos) {
      const curva = curvaDe(c, v, s)!
      expect(puntoEn(curva, 0)).toEqual(curva.desde)
      expect(puntoEn(curva, 0.5)[1]).toBeGreaterThan(Math.max(curva.desde[1], curva.hasta[1]))
    }
    for (const x of v.cables) expect(Math.max(...recorridoCable(c, ...x.extremos)!.map((p) => p[1]))).toBeLessThan(1.1)
  })
  it('dentro de una zona, el salto rodea a los equipos por la izquierda', () => {
    const v = enMomento(DIA2, undefined)
    const curva = curvaDe(colocar(v), v, { origen: 'UTICA', destino: 'SCRANTON' })!
    const vuelta = curvaDe(colocar(v), v, { origen: 'SCRANTON', destino: 'UTICA' })!
    for (const x of [curva, vuelta]) expect(puntoEn(x, 0.5)[0]).toBeLessThan(x.desde[0] - 0.5)
  })
  it('la cámara encuadra el salto entero', () => {
    const v = enMomento(DIA2, '08:03:00')
    const f = encuadreDelFoco(colocar(v), v.foco!)!
    expect(f.radio).toBeGreaterThan(4)
    expect(encuadreDelFoco(colocar(v), { desde: 'nadie', hasta: 'nadie' })).toBeUndefined()
  })
  it('cada salto se dice con palabras', () => {
    const v = enMomento(DIA2, '08:05:52.419')
    expect(v.saltos.map((s) => describirSalto(v, s))).toContain('De UTICA a NEWYORK: ya ha pasado')
  })
})
