import { describe, expect, it } from 'vitest'

import type { Sesion } from '@/api/demo'

import { compasDe, TRAZO } from './coreografia'
import { leerMapa, type Estado } from './escena'
import { c01, c02, f01, r02 } from './muestras'
import { proyectar } from './proyeccion'

function mapa(s: Sesion) {
  const antes = proyectar({ ...s, steps: s.steps.slice(0, -1) })
  return leerMapa(proyectar(s)!, antes, s.steps.at(-1))
}
const con = (s: Sesion, estado: Estado) => mapa(s).nodos.filter((n) => n.estado === estado).map((n) => n.activo.nombre)
const foco = (s: Sesion) => mapa(s).nodos.filter((n) => n.foco).map((n) => n.activo.nombre)

describe('lo que enseña el mapa en cada hito', () => {
  it('antes del ataque no hay nada detectado ni en riesgo', () => {
    const m = leerMapa(proyectar(c01(0))!, null, undefined)
    expect(new Set(m.nodos.map((n) => n.estado))).toEqual(new Set(['atacante', 'normal']))
    expect([m.saltos, m.ruta, m.compas]).toEqual([[], [], 'texto'])
  })

  it('el contexto señala a Ventas y Finanzas sin marcarlos', () => {
    expect(foco(c01(1))).toEqual(['SCRANTON', 'NASHUA'])
    expect(con(c01(1), 'detectado')).toEqual([])
  })

  it('una detección marca su equipo y avisa de los que quedan a un salto, sin dibujar aún la ruta', () => {
    expect(con(c01(2), 'detectado')).toEqual(['SCRANTON'])
    expect(con(c01(2), 'riesgo')).toContain('NASHUA')
    expect(con(c01(2), 'objetivo')).toEqual([])
    expect(mapa(c01(2))).toMatchObject({ saltos: [], ruta: [], evidencias: 16, compas: 'equipo' })
  })

  it('el salto se dibuja una vez y abre la ruta posible hacia el ERP', () => {
    const m = mapa(c01(4))
    expect(m.saltos).toMatchObject([{ desde: 'scranton', hasta: 'nashua', nuevo: true }])
    expect(m.compas).toBe('salto')
    expect(m.ruta.length).toBeGreaterThan(0)
    expect(m.ruta.every((t) => t.nuevo)).toBe(true)
    expect(con(c01(4), 'objetivo')).toEqual(['ERP-DB'])
    expect(mapa(c01(5)).saltos).toMatchObject([{ nuevo: false }])
    expect(mapa(c01(5)).ruta.some((t) => t.nuevo)).toBe(false)
  })

  it('la señal descartada de NASHUA no añade nada al mapa', () => {
    const m = mapa(c01(5))
    expect(m).toMatchObject({ evidencias: 3, descartadas: true, compas: 'equipo' })
    expect(m.nodos.some((n) => n.cambia)).toBe(false)
  })

  it('al atacante nunca se le atribuye una detección: no hay evidencia de su entrada', () => {
    for (let n = 0; n <= 7; n++) expect(con(c01(n), 'atacante')).toHaveLength(1)
  })

  it('un salto sin hallazgo se dibuja igual, pero sin evidencias inventadas', () => {
    expect(mapa(c02(1)).saltos).toMatchObject([{ desde: 'utica', hasta: 'newyork', nuevo: true }])
    expect(mapa(c02(1)).evidencias).toBe(0)
  })

  it('un ejercicio de negocio señala los equipos del área, y una decisión ninguno', () => {
    expect(foco(f01())).toEqual(expect.arrayContaining(['PC-ID-11', 'LIMS']))
    expect(foco(r02(1))).toEqual([])
  })
})

describe('orden de la animación', () => {
  it('evidencias, salto, estado y ruta: cada cosa empieza cuando acaba la anterior', () => {
    const c = compasDe('salto', 8)
    expect(c.marca * 7).toBeLessThanOrEqual(c.trazo)
    expect(c.estado).toBeGreaterThan(c.trazo + TRAZO / 2)
    expect(c.ruta).toBeGreaterThan(c.estado)
    expect(c.importa).toBeGreaterThan(c.prueba)
  })

  it('todo ha empezado antes de dos segundos, con las evidencias que sean', () => {
    for (const tipo of ['salto', 'equipo', 'texto'] as const) {
      for (const n of [0, 1, 3, 8, 16, 40]) expect(Math.max(...Object.values(compasDe(tipo, n)))).toBeLessThan(2000)
    }
  })
})
