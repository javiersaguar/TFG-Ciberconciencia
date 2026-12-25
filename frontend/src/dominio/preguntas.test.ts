import { describe, expect, it } from 'vitest'

import { DIA2, INCIDENTES, hora } from '@/pruebas/escenarios'

import { ejemplos, responder, type Contexto } from './preguntas'
import { situar } from './razonador'

const incidentes = INCIDENTES.filter((i) => i.captura === DIA2.captura)
const a = (momento: number): Contexto => ({ incidentes, escenario: DIA2, punto: situar(DIA2, momento), fiabilidad: { campanas: 69, reales: 53, falsas: 16, dudosas: 3 } })
const ahora = a(hora('08:06:00'))
const otras: Contexto = { incidentes: INCIDENTES.filter((i) => i.cobertura < 1) }
const titulo = (pregunta: string, c = ahora) => responder(pregunta, c)?.titulo

describe('responder', () => {
  it('entiende la misma pregunta escrita de varias formas', () => {
    for (const q of ['¿Y si aíslo NEWYORK?', 'aislar newyork', '¿Qué pasa si aislamos el controlador de dominio?']) {
      expect(titulo(q)).toBe('Aislar NEWYORK detiene al atacante')
      expect(responder(q, ahora)?.accion?.a).toEqual({ tipo: 'contencion', medidas: [{ tipo: 'aislar', valor: 'NEWYORK' }] })
    }
  })

  it('dice cuándo una medida no basta y qué haría falta', () => {
    const r = responder('¿Y si aíslo UTICA y cambio la contraseña de mscott?', ahora)!
    expect(r.titulo).toBe('Aislar UTICA y cambiar la contraseña de mscott no basta')
    expect(r.parrafos).toContain('Para detenerlo del todo hace falta: aislar NEWYORK.')
  })

  it('responde según lo que se sabía en ese momento', () => {
    expect(titulo('¿Y si aíslo UTICA?', a(hora('08:01:00')))).toBe('Aislar UTICA detiene al atacante')
    expect(titulo('¿Cómo llegó a NEWYORK?', a(hora('08:01:00')))).toBe('Aún no tiene NEWYORK, pero puede llegar')
    expect(responder('¿Cómo llegó a NEWYORK?', ahora)?.pasos).toHaveLength(4)
  })

  it('distingue suponer que un equipo cae de aislarlo', () => {
    const r = responder('¿Y si cae UTICA?', a(hora('07:55:00')))!
    expect(r.titulo).toBe('Si cae UTICA, el atacante gana terreno')
    expect(r.accion?.a).toEqual({ tipo: 'contencion', medidas: [], tomados: ['UTICA'] })
  })

  it('sin grafo explica por qué no puede simular, pero sí ordena los incidentes', () => {
    expect(titulo('¿Hasta dónde puede llegar?', otras)).toBe('Estas capturas no tienen inventario de red')
    expect(titulo('¿Qué miro primero?', otras)).toMatch(/^Empieza por «/)
  })

  it('no inventa una respuesta si no entiende la pregunta', () => {
    for (const q of ['', 'a', 'hola', '¿Qué tiempo hace mañana?', '.*', '<script>']) expect(responder(q, ahora)).toBeUndefined()
  })

  it('todas las preguntas de ejemplo tienen respuesta', () => {
    for (const c of [a(DIA2.inicio), a(hora('08:01:00')), ahora, a(DIA2.fin), otras]) for (const q of ejemplos(c)) expect(responder(q, c), q).toBeDefined()
  })
})
