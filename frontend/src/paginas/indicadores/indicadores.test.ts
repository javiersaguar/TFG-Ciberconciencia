import { describe, expect, it } from 'vitest'

import { AMENAZAS } from '@/pruebas/amenazas'

import { programasConIndicadores } from './programas'
import { fechaDe, marcasDeMes, vigencia } from './vigencia'

const { indicadores } = AMENAZAS
const v = vigencia(indicadores)

describe('cuánto valen los indicadores', () => {
  it('en la última revisión quedan los que no estaban caducados', () => {
    expect(v.total[v.revisada]).toBe(indicadores.total - indicadores.caducados)
    expect(new Date(fechaDe(v, 0)).toISOString().slice(0, 10)).toBe(indicadores.foto)
  })

  it('con el tiempo solo pueden ir a menos, hasta que no queda ninguno', () => {
    for (const c of v.capas) expect(c.vivos.every((n, s) => s === 0 || n <= c.vivos[s - 1])).toBe(true)
    expect(v.total.at(-1)).toBe(0)
    expect(v.total[0]).toBeLessThanOrEqual(indicadores.total)
  })

  it('las direcciones y las URL se agotan a los 47 días; los hashes son los que más duran', () => {
    expect(v.capas.map((c) => [c.nombre, c.dias])).toEqual([
      ['Hashes de ficheros', 460],
      ['Dominios', 300],
      ['Direcciones y URL', 47],
    ])
    for (const c of v.capas) expect(c.vivos.findIndex((n) => n === 0)).toBe(Math.ceil((c.dias + 1) / 7))
  })

  it('el eje marca los trimestres, y el año al empezar', () => {
    expect(marcasDeMes(v).map((m) => m.texto)).toEqual(['ene 2027', 'abr', 'jul', 'oct', 'ene 2028'])
  })
})

it('de cada programa se sabe quién lo usa', () => {
  const programas = programasConIndicadores(AMENAZAS, 8)
  expect(programas).toHaveLength(8)
  expect(programas[0].nombre).toBe('AsyncRAT')
  for (const p of programas) {
    expect(p.vigentes).toBeLessThanOrEqual(p.indicadores)
    expect(p.grupos.length).toBeGreaterThan(0)
  }
  expect(programas.find((p) => p.nombre === 'Cobalt Strike')!.grupos.map((g) => g.nombre)).toContain('APT29')
})
