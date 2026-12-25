import { describe, expect, it } from 'vitest'

import { normalizarFila } from '@/api/alertas'
import { normalizarCatalogo, normalizarCobertura } from '@/api/cobertura'
import { parsearJsonl } from '@/api/copia'
import crudoCatalogo from '@/api/datos/attack-catalogo-v19.json'
import crudaCobertura from '@/api/datos/cobertura.json'
import crudasFilas from '@/api/datos/filas-alertas.jsonl?raw'
import { procedenciaDe } from '@/componentes/shell/procedencia'
import { contarTecnicas, matriz } from '@/dominio/cobertura'
import { miles } from '@/dominio/texto'
import { ACTIVIDAD_DIA2 } from '@/pruebas/escenarios'

import { buscarTecnica, capaNavigator, cuantas, equiposDe, escalones, leerCuales, leerOrden, maximoDe, nivelDeCalor, reglasDeAlertas, reglasDeFilas, seDespliega, urlTecnica, ver } from './logica'

const cobertura = normalizarCobertura(crudaCobertura)
const tacticas = matriz(normalizarCatalogo(crudoCatalogo), cobertura)
const filas = parsearJsonl(crudasFilas, 'filas-alertas.jsonl').map(normalizarFila)
const credenciales = (de = tacticas) => de.find((t) => t.clave === 'credential-access')!
const ids = (de: typeof tacticas) => new Set(de.flatMap((t) => t.tecnicas.map((x) => x.id)))

describe('qué técnicas se enseñan y en qué orden', () => {
  it('cada filtro deja las de su estado, y los tres juntos son todas', () => {
    const cuenta = contarTecnicas(tacticas)
    for (const cuales of ['vista', 'con_regla', 'sin_regla'] as const) expect(ids(ver(tacticas, { cuales, texto: '', orden: 'alertas' })).size).toBe(cuenta[cuales])
    expect(ids(ver(tacticas, { cuales: 'todas', texto: '', orden: 'alertas' })).size).toBe(222)
  })

  it('por alertas y por reglas van de más a menos, y al final las que no tiene ninguna regla', () => {
    for (const orden of ['alertas', 'reglas'] as const) {
      const t = credenciales(ver(tacticas, { cuales: 'todas', texto: '', orden })).tecnicas
      expect(t.map((x) => x[orden])).toEqual(t.map((x) => x[orden]).toSorted((a, b) => b - a))
      expect(t.at(-1)!.estado).toBe('sin_regla')
    }
    const codigos = credenciales(ver(tacticas, { cuales: 'todas', texto: '', orden: 'codigo' })).tecnicas.map((x) => x.id)
    expect(codigos).toEqual(codigos.toSorted())
  })

  it('busca por código o por nombre, también en las variantes, y entonces la técnica sale desplegada', () => {
    const t = credenciales(ver(tacticas, { cuales: 'todas', texto: 'lsass', orden: 'alertas' })).tecnicas
    expect(t.map((x) => x.id)).toEqual(['T1003'])
    expect(seDespliega(t[0], 'lsass')).toBe(true)
    expect(seDespliega(t[0], 'credential dumping')).toBe(false)
    expect(ids(ver(tacticas, { cuales: 'todas', texto: 't1059.001', orden: 'alertas' }))).toEqual(new Set(['T1059']))
    expect(cuantas({ ...credenciales(), tecnicas: t }, 17, true)).toBe('1 de 17')
    expect(cuantas(credenciales(), 17, false)).toBe('7 vistas de 17')
  })

  it('el color va en escala logarítmica y la leyenda dice dónde empieza cada tono', () => {
    const maximo = maximoDe(tacticas, 'alertas')
    const desde = escalones(maximo)
    expect(desde).toHaveLength(5)
    desde.forEach((valor, n) => expect(nivelDeCalor(valor, maximo)).toBe(n + 1))
    desde.slice(1).forEach((valor, n) => expect(nivelDeCalor(valor - 1, maximo)).toBe(n + 1))
    expect([nivelDeCalor(0, maximo), nivelDeCalor(5, 0), nivelDeCalor(maximo, maximo)]).toEqual([0, 0, 5])
  })
})

describe('lo que llega por la URL', () => {
  it('solo abre una técnica que esté en el catálogo', () => {
    expect(buscarTecnica(tacticas, 'T1003.001')).toMatchObject({ familia: { id: 'T1003' }, variante: { nombre: 'LSASS Memory' } })
    expect(buscarTecnica(tacticas, 'T1003')).toMatchObject({ familia: { id: 'T1003' }, variante: undefined })
    for (const id of [null, 'T9999', 'T1003.999', 'T1003.001"><img src=x>']) expect(buscarTecnica(tacticas, id)).toBeUndefined()
  })

  it('un valor que no existe vuelve al de partida', () => {
    expect([leerCuales('vista'), leerCuales('<script>'), leerOrden('reglas'), leerOrden(null)]).toEqual(['vista', 'todas', 'reglas', 'alertas'])
  })
})

describe('la ficha de una técnica', () => {
  it('nombra las reglas que han saltado, y sus alertas suman las de la técnica', () => {
    for (const id of ['T1003', 'T1003.001', 'T1059']) {
      const reglas = reglasDeFilas(filas, id)
      const { familia, variante } = buscarTecnica(tacticas, id)!
      expect(reglas.reduce((s, r) => s + r.alertas, 0)).toBe((variante ?? familia).alertas)
      expect(reglas).toHaveLength((variante ?? familia).reglasVistas)
    }
  })

  it('en un ataque, dice en qué equipos se vio', () => {
    const equipos = equiposDe(ACTIVIDAD_DIA2.alertas, 'T1003')
    expect(equipos.map((e) => e.equipo)).toContain('NEWYORK')
    const total = equipos.reduce((s, e) => s + e.alertas, 0)
    expect(total).toBe(reglasDeAlertas(ACTIVIDAD_DIA2.alertas, 'T1003').reduce((s, r) => s + r.alertas, 0))
  })

  it('enlaza con su página de MITRE', () => {
    expect([urlTecnica('T1003'), urlTecnica('T1003.001')]).toEqual(['https://attack.mitre.org/techniques/T1003/', 'https://attack.mitre.org/techniques/T1003/001/'])
  })
})

describe('la capa para ATT&CK Navigator', () => {
  it('lleva el formato 4.5 y solo las técnicas con algo que contar', () => {
    const reglas = capaNavigator(cobertura, 'reglas', '19.0', 'Todas las capturas')
    expect(reglas).toMatchObject({ domain: 'enterprise-attack', versions: { attack: '19', layer: '4.5' } })
    expect(reglas.techniques).toHaveLength(292)
    const alertas = capaNavigator(cobertura, 'alertas', '19.0', 'Todas las capturas')
    expect(alertas.techniques).toHaveLength(cobertura.tecnicas.filter((t) => t.alertas > 0).length)
    expect(alertas.techniques.find((t) => t.techniqueID === 'T1003.001')).toMatchObject({ score: 270, enabled: true })
  })
})

it('la nota de «Datos» dice cuántas alertas se quedan fuera, con la cifra de los datos', () => {
  const total = filas.reduce((s, f) => s + f.alertas, 0)
  const sinTecnica = filas.filter((f) => f.tecnicas.length === 0).reduce((s, f) => s + f.alertas, 0)
  expect(procedenciaDe('/attack', null).notas.join(' ')).toContain(`De las ${miles(total)} alertas, ${miles(sinTecnica)}`)
})
