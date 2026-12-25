import { describe, expect, it } from 'vitest'

import catalogoCrudo from '@/api/datos/attack-catalogo-v19.json'
import coberturaCruda from '@/api/datos/cobertura.json'
import filasCrudas from '@/api/datos/filas-alertas.jsonl?raw'
import fiabilidadCruda from '@/api/datos/fiabilidad.json'
import { normalizarFila } from '@/api/alertas'
import { normalizarCatalogo, normalizarCobertura, normalizarFiabilidad } from '@/api/cobertura'
import { parsearJsonl } from '@/api/copia'

import { filtrarAlertas } from './alerta'
import { ACTIVIDAD_DIA2 } from '@/pruebas/escenarios'

import { coberturaDeAtaque, contarTecnicas, matriz, TACTICA_ES } from './cobertura'
import { dia, duracion, enumerar, hora } from './texto'
import { wilson } from './wilson'

const cobertura = normalizarCobertura(coberturaCruda)
const catalogo = normalizarCatalogo(catalogoCrudo)
const tacticas = matriz(catalogo, cobertura)
const credenciales = (de = tacticas) => de.find((t) => t.clave === 'credential-access')!.tecnicas.find((t) => t.id === 'T1003')!

describe('la matriz de cobertura', () => {
  it('reparte las 222 técnicas de ATT&CK en sus 15 tácticas', () => {
    expect(tacticas).toHaveLength(15)
    expect(tacticas.every((t) => TACTICA_ES[t.clave])).toBe(true)
    const { vista, con_regla, sin_regla } = contarTecnicas(tacticas)
    expect([vista, vista + con_regla, vista + con_regla + sin_regla]).toEqual([73, 140, 222])
  })

  it('una técnica se ve si se ve alguna de sus variantes', () => {
    expect(credenciales().estado).toBe('vista')
    expect(credenciales().variantes[0]).toMatchObject({ id: 'T1003.001', nombre: 'LSASS Memory', estado: 'vista' })
    expect(credenciales().variantes).toHaveLength(8)
  })

  it('las cifras de una técnica cuentan una vez la alerta que lleva varias de sus variantes', () => {
    const t = credenciales()
    const suma = t.variantes.reduce((s, v) => s + v.alertas, 0)
    expect(t.alertas).toBe(412)
    expect(t.alertas).toBeLessThan(suma)
    expect(t.alertas).toBeGreaterThanOrEqual(Math.max(...t.variantes.map((v) => v.alertas)))
  })

  it('de un solo ataque quedan sus alertas y las mismas reglas', () => {
    const dia2 = matriz(catalogo, coberturaDeAtaque(cobertura, ACTIVIDAD_DIA2.alertas))
    const t = credenciales(dia2)
    const conT1003 = ACTIVIDAD_DIA2.alertas.filter((a) => a.tecnicas.some((x) => x.startsWith('T1003')))
    expect([t.reglas, t.alertas, t.capturas]).toEqual([credenciales().reglas, conT1003.length, 1])
    expect(contarTecnicas(dia2).vista).toBeLessThan(contarTecnicas(tacticas).vista)
    expect(contarTecnicas(dia2).sin_regla).toBe(contarTecnicas(tacticas).sin_regla)
  })
})

describe('las alertas', () => {
  const filas = parsearJsonl(filasCrudas, 'filas-alertas.jsonl').map(normalizarFila)
  const dia2 = filas.filter((f) => f.captura === 'SDWIN-200502035409')

  it('se buscan por regla, equipo o técnica sin cambiar el orden', () => {
    expect(dia2).toHaveLength(74)
    const mimikatz = filtrarAlertas(dia2, { texto: 'MIMIKATZ newyork', sueltas: false })
    expect(mimikatz.length).toBeGreaterThan(0)
    expect(mimikatz.every((f) => f.equipo === 'NEWYORK' && /mimikatz/i.test(f.regla))).toBe(true)
    expect(mimikatz).toEqual(dia2.filter((f) => mimikatz.includes(f)))
  })

  it('se separan las que ningún incidente explica', () => {
    const sueltas = filtrarAlertas(dia2, { texto: '', sueltas: true })
    expect(sueltas.length).toBeLessThan(dia2.length)
    expect(sueltas.every((f) => f.incidentes.length === 0)).toBe(true)
  })
})

describe('la fiabilidad', () => {
  it('cuadra con la revisión a mano y da su intervalo', () => {
    const f = normalizarFiabilidad(fiabilidadCruda)
    expect(f.reales + f.falsas).toBe(f.campanas)
    expect(Object.values(f.porPatron).reduce((s, p) => s + p.reales + p.falsas, 0)).toBe(f.campanas)
    expect(wilson(f.reales, f.campanas).map((x) => x.toFixed(2))).toEqual(['0.66', '0.85'])
  })
})

describe('los textos', () => {
  it('enumera en español', () => {
    expect([enumerar([]), enumerar(['A']), enumerar(['A', 'B', 'C']), enumerar(['uno', 'internet'])]).toEqual(['', 'A', 'A, B y C', 'uno e internet'])
  })

  it('da las horas en UTC y las duraciones en palabras', () => {
    const t = Date.parse('2020-05-02T08:05:52.419Z')
    expect([hora(t), dia(t)]).toEqual(['08:05:52', '2 de mayo de 2020'])
    expect([400, 41_000, 134_000, 3_900_000].map(duracion)).toEqual(['menos de 1 s', '41 s', '2 min 14 s', '1 h 5 min'])
  })
})
