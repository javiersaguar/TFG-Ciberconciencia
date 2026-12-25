/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { DIA2 } from '@/pruebas/escenarios'

import { fraseDetalle, nombreMedida, REGLAS_RAZONADOR, tituloPaso } from './pasos'

describe('los pasos en palabras', () => {
  it('nombra todas las reglas del razonador', () => {
    const fuentes = ['attack.dl', 'attack_v2.dl'].map((f) => readFileSync(resolve(process.cwd(), '../graph/datalog', f), 'utf8')).join('\n')
    const reglas = [...fuentes.matchAll(/^app\(.*?\), "(\w+)"/gm)].map((m) => m[1]).filter((r) => r !== 'admin_implica_usuario')
    expect(reglas).toHaveLength(12)
    expect([...REGLAS_RAZONADOR].toSorted()).toEqual(reglas.toSorted())
  })

  it('una regla que no conoce se enseña con su nombre, sin inventar qué hace', () => {
    expect(tituloPaso({ regla: 'constructor', concluye: 'creds:kmalone' })).toBe('constructor (creds:kmalone)')
    expect(tituloPaso({ regla: 'robo_credenciales', concluye: 'creds:sesion' })).toBe('Roba la contraseña de sesion')
  })

  it('corrige las frases del razonador, pero no los nombres que llevan dentro', () => {
    expect(fraseDetalle('robo_credenciales', 'sesion de sesion en UTICA')).toBe('Sesión de sesion en UTICA')
    expect(fraseDetalle('movimiento_lateral_credenciales', 'mscott es administrador de NEWYORK; puerto 135 (conexion_observada)')).toBe('mscott es administrador de NEWYORK; puerto 135, conexión observada')
  })

  it('las medidas, con el nombre de la vulnerabilidad si se conoce', () => {
    expect(nombreMedida(DIA2, { tipo: 'parche', valor: 'CVE-2020-1472' })).toBe('Corregir Zerologon')
    expect(nombreMedida(DIA2, { tipo: 'parche', valor: 'CVE-1999-0001' })).toBe('Corregir CVE-1999-0001')
    expect(nombreMedida(DIA2, { tipo: 'cuenta', valor: 'kmalone' })).toBe('Cambiar la contraseña de kmalone')
  })
})
