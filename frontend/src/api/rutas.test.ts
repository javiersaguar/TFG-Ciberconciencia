import { filasDe } from '@/pruebas/datos'

import { normalizarDetalle } from './incidentes'
import { normalizarRutas } from './rutas'

const incidentes = filasDe('incidentes.jsonl').map(normalizarDetalle)
const crudas = filasDe('rutas-incidentes.jsonl')
const rutas = crudas.map(normalizarRutas)
const ataqueDe = (id: string) => incidentes.find((i) => i.id === id)?.ataque

describe('la copia de las rutas', () => {
  it('trae las de los diez incidentes con grafo, y solo esas', () => {
    expect(rutas.map((r) => r.id)).toEqual(incidentes.filter((i) => i.ataque).map((i) => i.id))
    expect(rutas).toHaveLength(10)
  })

  it('los incidentes del mismo ataque comparten rutas: cinco el día 1 y seis el día 2', () => {
    const porAtaque = new Map<string, Set<string>>()
    for (const r of rutas) {
      const ataque = ataqueDe(r.id)!
      porAtaque.set(ataque, (porAtaque.get(ataque) ?? new Set()).add(r.rutas.map((x) => x.id).join()))
      expect(r.rutas).toHaveLength(ataque.startsWith('apt29-day1') ? 5 : 6)
    }
    expect([...porAtaque.values()].map((x) => x.size)).toEqual([1, 1])
  })

  it('las cuentas cuadran con los pasos, y cada confirmación es de un incidente del mismo ataque', () => {
    for (const { id, rutas: suyas } of rutas) {
      for (const r of suyas) {
        expect(r.pasos.filter((p) => p.confirmado)).toHaveLength(r.confirmados)
        expect(r.pasos.some((p) => p.base === 'sintetico')).toBe(r.usaSintetico)
        expect(r.pasos.some((p) => p.confirmadoPor.includes(id))).toBe(r.confirmaEste)
        for (const p of r.pasos) {
          expect(p.confirmadoPor.length > 0).toBe(p.confirmado)
          if (p.base !== 'observado') expect(p.confirmado).toBe(false)
          // La entrada la confirma la dirección del atacante, no un incidente.
          if (p.regla !== 'acceso_inicial_usuario') for (const c of p.confirmadoPor) expect(ataqueDe(c)).toBe(ataqueDe(id))
        }
      }
    }
  })

  it('una ruta que no cumple el contrato es un error que dice qué campo falla', () => {
    expect(() => normalizarRutas({ incident_id: 'x', paths: [{ path_id: 'a' }] })).toThrow('asset')
    expect(() => normalizarRutas({ ...crudas[0], paths: undefined })).toThrow('paths')
  })
})
