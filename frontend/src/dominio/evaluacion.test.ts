import { describe, expect, it } from 'vitest'

import DATOS from '@/api/datos/evaluacion.json'
import { normalizarEvaluacion } from '@/api/evaluacion'

import { cadena, conSigno, contarEtapas, decimal, legible, nombreEvento, porPasos } from './evaluacion'
import { porciento } from './texto'

const e = normalizarEvaluacion(DATOS)

describe('las acciones del ejercicio', () => {
  it('la cadena va de las 134 del ejercicio a las 5 que forman un incidente', () => {
    expect(cadena(e.acciones.pasos).map((x) => x.cuantas)).toEqual([134, 51, 49, 13, 5])
  })

  it('cada eslabón explica a dónde han ido las que faltan', () => {
    const [ejercicio, prueba, guardada, alerta, incidente] = cadena(e.acciones.pasos).map((x) => x.explica)
    expect(ejercicio).toContain('otras 6')
    expect(prueba).toBe('De las demás, 50 dejan solo indicios, 19 no dejan rastro y 14 no las ve ningún registro.')
    expect(guardada).toContain('Se pierden 2')
    expect(alerta).toContain('Hay 36')
    expect(incidente).toBe('Las otras 9 alertas quedan sueltas. Una entra por su registro, sin alerta propia.')
  })

  it('las etapas suman las 140 y los veinte pasos salen en orden, con sus bloques', () => {
    expect(Object.values(contarEtapas(e.acciones.pasos)).reduce((a, b) => a + b, 0)).toBe(140)
    const pasos = porPasos(e.acciones.pasos)
    expect(pasos.map((p) => p.numero)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1))
    expect(pasos.filter((p) => p.dia === 1)).toHaveLength(10)
    expect(pasos[3]).toMatchObject({ titulo: 'Evasión y exploración' })
    expect(pasos[3].bloques.map((b) => b.length)).toEqual([3, 4, 12])
  })

  it('quitar las reglas escritas para este ejercicio no cambia el resultado', () => {
    expect(e.acciones.sinReglasPropias).toBe(e.acciones.pasos.filter((a) => a.conAlerta).length)
  })
})

describe('el contraste de los incidentes', () => {
  it('reparte los 69 entre compatibles, de otro tipo y dudosos', () => {
    expect(e.campanas.contraste).toEqual({ compatibles: 28, otroPatron: 7, dudosos: 34 })
    expect(e.campanas.total.campanas).toBe(69)
  })
})

describe('los textos', () => {
  it('usa el formato español', () => {
    expect(decimal(0.941, 3)).toBe('0,941')
    expect(porciento(0.768116)).toMatch(/^77\s%$/)
    expect(conSigno(-0.125)).toBe('−0,13')
    expect(conSigno(0.072)).toBe('+0,07')
  })

  it('nombra los eventos y enseña el carácter que no se ve', () => {
    expect(nombreEvento('1')).toBe('Se crea un proceso (evento 1)')
    expect(nombreEvento('999')).toBe('Registro (evento 999)')
    expect(legible('â€®cod.3aka3.scr')).toBe('[U+202E]cod.3aka3.scr')
  })
})

describe('normalizarEvaluacion', () => {
  it('dice qué campo falla si el fichero no tiene la forma esperada', () => {
    expect(() => normalizarEvaluacion({ ...DATOS, fecha: 3 })).toThrow(/fecha/)
    expect(() => normalizarEvaluacion({ ...DATOS, ritmo: { ...DATOS.ritmo, capacidad: { ...DATOS.ritmo.capacidad, un_detector: null } } })).toThrow(/un_detector/)
  })
})
