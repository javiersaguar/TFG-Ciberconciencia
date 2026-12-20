/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { detallePaso, REGLAS, tituloPaso } from '@/paginas/incidentes/textosRuta'

import { parsearJsonl } from './exportaciones'
import { normalizarIncidente } from './prioridad'
import { normalizarRutas } from './rutas'

const leer = (nombre: string) => parsearJsonl(readFileSync(resolve(process.cwd(), 'src/api/datos', nombre), 'utf8'), nombre)
const incidentes = leer('incidentes.jsonl').map(normalizarIncidente)
const crudas = leer('rutas-incidentes.jsonl')
const rutas = crudas.map(normalizarRutas)

describe('copia local de las rutas', () => {
  it('trae las de los diez incidentes con grafo, y solo esas', () => {
    expect(rutas.map((r) => r.id)).toEqual(incidentes.filter((i) => i.ataque).map((i) => i.id))
    expect(rutas).toHaveLength(10)
  })

  it('los incidentes del mismo ataque comparten rutas: cinco el día 1 y seis el día 2', () => {
    const porAtaque = new Map<string, Set<string>>()
    for (const r of rutas) {
      const ataque = incidentes.find((i) => i.id === r.id)!.ataque!
      porAtaque.set(ataque, (porAtaque.get(ataque) ?? new Set()).add(JSON.stringify(r.rutas.map((x) => x.id))))
      expect(r.rutas).toHaveLength(ataque.startsWith('apt29-day1') ? 5 : 6)
    }
    expect([...porAtaque.values()].map((x) => x.size)).toEqual([1, 1])
  })

  it('las cuentas cuadran con los pasos, y cada confirmación es de un incidente del mismo ataque', () => {
    for (const { id, rutas: suyas } of rutas) {
      const ataque = incidentes.find((i) => i.id === id)!.ataque
      for (const r of suyas) {
        expect(r.pasos.filter((p) => p.confirmado)).toHaveLength(r.confirmados)
        expect(r.pasos.some((p) => p.base === 'sintetico')).toBe(r.usaSintetico)
        expect(r.pasos.some((p) => p.confirmadoPor.includes(id))).toBe(r.confirmaEste)
        for (const p of r.pasos) {
          expect(p.confirmadoPor.length > 0).toBe(p.confirmado)
          if (p.base !== 'observado') expect(p.confirmado).toBe(false)
          if (p.regla === 'acceso_inicial_usuario') continue
          for (const c of p.confirmadoPor) expect(incidentes.find((i) => i.id === c)?.ataque).toBe(ataque)
        }
      }
    }
  })

  it('una ruta que no cumple el contrato es un error que dice qué campo falla', () => {
    expect(() => normalizarRutas({ incident_id: 'x', paths: [{ path_id: 'a' }] })).toThrow('asset')
    expect(() => normalizarRutas({ ...crudas[0], paths: undefined })).toThrow('paths')
  })
})

describe('los pasos en palabras', () => {
  it('nombra todas las reglas del razonador', () => {
    const fuentes = ['attack.dl', 'attack_v2.dl'].map((f) => readFileSync(resolve(process.cwd(), '../graph/datalog', f), 'utf8')).join('\n')
    const reglas = [...fuentes.matchAll(/^app\(.*?\), "(\w+)"/gm)].map((m) => m[1]).filter((r) => r !== 'admin_implica_usuario')
    expect(reglas).toHaveLength(12)
    expect([...REGLAS].sort()).toEqual(reglas.sort())
  })

  it('corrige las frases del razonador, pero no los nombres', () => {
    const paso = { regla: 'robo_credenciales', conclusion: 'creds:sesion', base: 'observado' as const, confirmado: false, confirmadoPor: [] }
    expect(tituloPaso({ ...paso, detalle: '' })).toBe('Roba las credenciales de sesion')
    expect(detallePaso({ ...paso, detalle: 'sesion de sesion en UTICA' })).toBe('Sesión de sesion en UTICA')
    expect(detallePaso({ ...paso, detalle: 'mscott es administrador de NEWYORK; puerto 135 (conexion_observada)' })).toBe('mscott es administrador de NEWYORK; puerto 135, conexión observada')
    expect(tituloPaso({ ...paso, regla: 'constructor', detalle: '' })).toBe('constructor (creds:sesion)')
  })
})
