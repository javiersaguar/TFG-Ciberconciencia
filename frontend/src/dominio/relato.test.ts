import { DIA1, DIA2, EVIDENCIAS, hora } from '@/pruebas/escenarios'

import { PESO_IMPORTANTE } from './historia'
import { hitoEn, relato } from './relato'
import { hora as enHora } from './texto'

const PRUEBAS = new Map(EVIDENCIAS.map((e) => [e.incidente, e]))

describe('relato', () => {
  it('cuenta el día 2 en orden, solo con lo importante', () => {
    const hitos = relato(DIA2, PRUEBAS)
    expect(hitos.length).toBeGreaterThan(6)
    expect(hitos.every((h, i) => h.peso >= PESO_IMPORTANTE && (i === 0 || h.desde >= hitos[i - 1].desde))).toBe(true)
    const salto = hitos.find((h) => h.frase === 'Se abre una sesión remota de PowerShell')!
    expect([enHora(salto.desde), salto.origen, salto.equipo]).toEqual(['08:02:44', 'UTICA', 'NEWYORK'])
  })
  it('lo que cuentan dos incidentes sale una vez, con los dos', () => {
    for (const e of [DIA1, DIA2]) {
      const hitos = relato(e, PRUEBAS)
      const claves = hitos.map((h) => `${h.equipo}|${h.frase}|${Math.floor(h.desde / 60_000)}`)
      expect(new Set(claves).size).toBe(claves.length)
    }
    expect(relato(DIA2, PRUEBAS).some((h) => h.incidentes.length > 1)).toBe(true)
  })
  it('hitoEn da lo último que había pasado', () => {
    const hitos = relato(DIA2, PRUEBAS)
    expect(hitoEn(hitos, DIA2.inicio)).toBeUndefined()
    expect(hitoEn(hitos, hora('08:03:00'))!.equipo).toBe('NEWYORK')
    expect(hitoEn(hitos, DIA2.fin)).toBe(hitos.at(-1))
  })
})
