import { describe, expect, it } from 'vitest'

import { parecidos, queBuscar, reglasDe, vistasHasta } from '@/dominio/amenazas'
import { AMENAZAS, CATALOGO, COBERTURA, USO } from '@/pruebas/amenazas'
import { ACTIVIDAD_DIA1, ACTIVIDAD_DIA2, DIA1, DIA2, hora } from '@/pruebas/escenarios'

import { titularActor, titularBusqueda, usaDe } from './titular'

const comparar = (actividad: typeof ACTIVIDAD_DIA2, t: number) => {
  const vistas = vistasHasta(actividad.alertas, t)
  return { vistas, orden: parecidos(AMENAZAS.grupos, USO, vistas) }
}

describe('el titular de la rueda', () => {
  it('nunca dice que ha sido el que más se parece', () => {
    const { orden, vistas } = comparar(ACTIVIDAD_DIA2, DIA2.fin)
    expect(titularActor(orden, undefined, vistas.size)).toEqual({
      titulo: 'APT29 es quien más se parece: usa 19 de las 38 técnicas vistas',
      detalle: 'La captura lo imita. Con otra medida es el 14.º: parecerse no prueba quién ha sido.',
    })
    const dia1 = comparar(ACTIVIDAD_DIA1, DIA1.fin)
    expect(titularActor(dia1.orden, undefined, dia1.vistas.size).detalle).toBe('La captura imita a APT29, que aquí es el 4.º: parecerse no prueba quién ha sido.')
  })

  it('de un grupo elegido dice el puesto', () => {
    const { orden, vistas } = comparar(ACTIVIDAD_DIA2, DIA2.fin)
    const otro = orden[6]
    expect(titularActor(orden, otro, vistas.size).detalle).toBe('Es el 7.º de 173 grupos en parecido.')
  })

  it('sin nada visto invita a avanzar', () => {
    const { orden } = comparar(ACTIVIDAD_DIA2, DIA2.inicio - 1)
    expect(titularActor(orden, undefined, 0).titulo).toBe('Todavía no ha saltado ninguna técnica')
    expect(titularBusqueda([]).titulo).toBe('Todavía no hay nada que buscar')
  })

  it('concuerda en singular', () => {
    expect([usaDe(1, 1), usaDe(0, 1), usaDe(3, 9)]).toEqual(['usa la única técnica vista', 'usa otras técnicas', 'usa 3 de las 9 técnicas vistas'])
    const pista = { tecnica: 'T1003', laUsan: 4 }
    expect(titularBusqueda([{ ...pista, reglas: 0 }, { ...pista, reglas: 2 }]).titulo).toBe('Una de estas 2 técnicas no la busca ninguna regla')
  })

  it('lo que queda por buscar se cuenta sobre lo que se enseña', () => {
    const { orden, vistas } = comparar(ACTIVIDAD_DIA2, hora('07:58:00'))
    const pistas = queBuscar(orden, USO, vistas, reglasDe(COBERTURA), CATALOGO)
    const sin = pistas.filter((p) => p.reglas === 0).length
    expect(titularBusqueda(pistas).titulo).toMatch(sin === 0 ? /^Estas 15 técnicas tienen regla/ : sin === 1 ? /^Una de estas 15/ : new RegExp(`^${sin} de estas 15`))
  })
})
