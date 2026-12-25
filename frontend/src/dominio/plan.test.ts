import { describe, expect, it } from 'vitest'

import { DIA1, DIA2, ESCENARIOS, hora } from '@/pruebas/escenarios'

import { credenciales, ejecuta, momentosClave } from './escenario'
import { evaluar, recomendar } from './plan'
import { situar, type Medida } from './razonador'

const textos = (medidas: readonly Medida[] = []) => medidas.map((m) => `${m.tipo} ${m.valor}`)
const enTodos = ESCENARIOS.flatMap((e) => momentosClave(e).map((t) => ({ e, punto: situar(e, t) })))

describe('qué medidas se recomiendan', () => {
  it('basta con aislar el primer equipo mientras el atacante no ha salido de él', () => {
    const { minimo, completo } = recomendar(DIA2, situar(DIA2, hora('08:01:00')))
    expect(textos(minimo.medidas)).toEqual(['aislar UTICA'])
    expect(minimo.avances).toEqual([])
    expect(completo).toBeUndefined()
  })

  it('cuando ya tiene el controlador de dominio, avisa de que aislarlo deja a todos sin iniciar sesión', () => {
    const { minimo, completo } = recomendar(DIA2, situar(DIA2, hora('08:06:00')))
    expect(textos(minimo.medidas)).toEqual(['aislar NEWYORK'])
    expect(minimo.impacto.sinInicioDeSesion).toBe(true)
    expect(textos(completo?.medidas)).toEqual(['aislar NEWYORK', 'aislar UTICA', 'cuenta dschrute', 'cuenta mscott'])
  })

  it('al final de cada ataque hacen falta dos medidas', () => {
    expect(textos(recomendar(DIA2, situar(DIA2, DIA2.fin)).minimo.medidas)).toEqual(['aislar NEWYORK', 'cuenta kmalone'])
    expect(textos(recomendar(DIA1, situar(DIA1, DIA1.fin)).minimo.medidas)).toEqual(['aislar NASHUA', 'aislar SCRANTON'])
  })

  it('no propone nada antes del primer incidente', () => {
    const { actual, minimo } = recomendar(DIA2, situar(DIA2, DIA2.inicio))
    expect(minimo).toBe(actual)
    expect(minimo.medidas).toEqual([])
  })

  it('solo propone contener lo que el atacante tiene o puede copiar', () => {
    for (const { e, punto } of enTodos) {
      const { actual, minimo, completo } = recomendar(e, punto)
      for (const m of [...minimo.medidas, ...(completo?.medidas ?? [])]) {
        expect(m.tipo).not.toBe('parche')
        const afectado = m.tipo === 'aislar' ? punto.establecido.has(ejecuta(m.valor, 'user')) : actual.alcance.has(credenciales(m.valor))
        expect(afectado, `${e.id}: ${m.tipo} ${m.valor}`).toBe(true)
      }
    }
  })

  it('no sobra ninguna medida del mínimo', () => {
    for (const { e, punto } of enTodos) {
      const { minimo } = recomendar(e, punto)
      for (const sobra of minimo.medidas) {
        const sin = evaluar(e, punto, minimo.medidas.filter((m) => m !== sobra))
        expect(sin.avances.length, `${e.id} sin ${sobra.valor}`).toBeGreaterThan(minimo.avances.length)
      }
    }
  })
})
