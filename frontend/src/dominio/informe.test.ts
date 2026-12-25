import { describe, expect, it } from 'vitest'

import { DIA2, INCIDENTES, evidenciaDe, hora } from '@/pruebas/escenarios'

import { contar } from './historia'
import { codigo, informeIncidente, informePlan } from './informe'
import { juzgar } from './juicio'
import { recomendar } from './plan'
import { situar } from './razonador'

const ID = 'e29e7a29b586626ae6b4680ad11a5651'
const incidente = INCIDENTES.find((i) => i.id === ID)!
const evidencia = evidenciaDe(ID)
const vecinos = INCIDENTES.filter((i) => i.captura === incidente.captura)
const juicio = juzgar(incidente, evidencia, { vecinos, conGrafo: true })

describe('el juicio de un incidente', () => {
  it('ordena lo que hay a favor, en contra y lo que no se sabe', () => {
    expect(juicio.aFavor.map((r) => r.texto)).toEqual([
      'La prueba más clara: Mimikatz copia la clave krbtgt del dominio',
      'Lo señalan 3 reglas distintas',
      'Lo recogen 2 registros de Windows distintos',
      'Hay un programa con el nombre cambiado',
      'Otro incidente afecta al mismo equipo',
    ])
    expect(juicio.enContra.map((r) => r.texto)).toEqual(['El autor de una regla avisa de casos legítimos'])
    expect(juicio.noSeSabe.map((r) => r.texto)).toEqual(['En 1 de los 4 hechos no consta quién lo hizo'])
  })

  it('avisa cuando todo depende de una sola regla y no hay grafo', () => {
    const solo = { ...evidencia, reglas: evidencia.reglas.slice(0, 1) }
    const j = juzgar(incidente, solo, { vecinos: [], conGrafo: false })
    expect(j.enContra.map((r) => r.texto)).toEqual(expect.arrayContaining(['Todo depende de una sola regla', 'Ningún otro incidente afecta a estos equipos']))
    expect(j.noSeSabe.map((r) => r.texto)).toContain('No se sabe hasta dónde podría llegar')
  })
})

describe('los informes', () => {
  it('el del incidente lleva la historia, las reglas con su autor y la decisión', () => {
    const texto = informeIncidente({
      incidente,
      captura: 'APT29, día 2',
      momentos: contar(evidencia.hechos),
      reglas: evidencia.reglas,
      juicio,
      triaje: { estado: 'confirmado', nota: 'Avisado el equipo de [guardia](http://x)', cuando: 0 },
    })
    expect(texto).toMatch(/^# Robo de credenciales en NEWYORK\n/)
    expect(texto).toContain('- Revisión: Confirmado. `Avisado el equipo de [guardia](http://x)`')
    expect(texto).toContain('08:04:25, NEWYORK: Mimikatz copia la clave krbtgt del dominio')
    expect(texto).toContain(evidencia.reglas[0].autor)
    expect(texto).not.toMatch(/undefined|NaN/)
  })

  it('el del plan dice qué se corta, qué queda y sus límites', () => {
    const punto = situar(DIA2, hora('08:06:00'))
    const { actual, minimo } = recomendar(DIA2, punto)
    const texto = informePlan(DIA2, punto, actual, minimo, vecinos)
    expect(texto).toContain('1. Aislar NEWYORK')
    expect(texto).toContain('nadie podrá iniciar sesión')
    expect(texto).toContain('## Límites')
  })

  it('un texto del registro nunca sale de su bloque de código', () => {
    expect(codigo('a `b` ``c``')).toBe('``` a `b` ``c`` ```')
    expect(codigo('uno\n# dos')).toBe('`uno # dos`')
  })
})
