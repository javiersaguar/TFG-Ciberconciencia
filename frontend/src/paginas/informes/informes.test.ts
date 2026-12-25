import { describe, expect, it } from 'vitest'

import { AMENAZAS, CATALOGO, COBERTURA } from '@/pruebas/amenazas'

import { conclusion, deSituacion, filtrar, leerInformes, porGrupo, tieneHuecos, vistaInforme } from './informes'

const informes = leerInformes(AMENAZAS, CATALOGO, COBERTURA)
const de = (id: string) => informes.find((i) => i.id === id)!

describe('los informes', () => {
  it('están los quince, primero el más reciente, con todas sus técnicas', () => {
    expect(informes).toHaveLength(15)
    expect(informes[0].id).toBe('MS-2024-10-29')
    for (const i of informes) expect(i.leidas).toHaveLength(i.tecnicas.length)
  })

  it('dice si detectaríamos lo que describe', () => {
    expect(conclusion(de('MS-2021-03-04'))).toBe('Ninguna regla busca «Encrypted Channel»')
    expect(conclusion(de('MS-2024-10-29'))).toBe('Hay reglas para todo lo que ocurre dentro de la red')
    expect(conclusion(de('MS-2024-04-22'))).toBe('Las 8 técnicas que describe ya han saltado en las capturas')
    expect(conclusion(de('MS-2023-04-18'))).toBe('Hay reglas para las 8 técnicas que describe, y 7 ya han saltado')
  })

  it('lo que se hace antes de entrar no es un hueco: ocurre fuera de la red', () => {
    expect(deSituacion(de('MS-2024-10-29'), 'fuera').map((t) => t.id)).toEqual(['T1583', 'T1589'])
    expect(deSituacion(de('MS-2024-10-29'), 'hueco')).toEqual([])
    // «Develop Capabilities» también es de antes de entrar, pero deja rastro dentro: hay reglas que la buscan.
    for (const t of informes.flatMap((i) => i.leidas).filter((x) => x.id === 'T1587')) expect(t.fuera).toBe(false)
  })

  it('primero lo que no busca ninguna regla, y dentro lo que más frases tiene', () => {
    const { leidas } = de('MS-2021-03-04')
    expect(leidas[0].estado).toBe('sin_regla')
    expect(leidas.map((t) => t.estado)).toEqual([...leidas.map((t) => t.estado)].sort((a, b) => ['sin_regla', 'con_regla', 'vista'].indexOf(a) - ['sin_regla', 'con_regla', 'vista'].indexOf(b)))
    const vistas = leidas.filter((t) => t.estado === 'vista').map((t) => t.leida!.frases)
    expect(vistas).toEqual(vistas.toSorted((a, b) => b - a))
  })

  it('lo leído solo se guardó de los informes sobre un grupo de ATT&CK', () => {
    expect(de('MS-2020-03-05').leidas.every((t) => t.leida === undefined && t.enFicha === undefined)).toBe(true)
    const apt29 = de('MS-2020-12-18')
    expect(apt29.hermanos).toBe(6)
    expect(apt29.leidas.every((t) => t.leida)).toBe(true)
  })

  it('dice lo que ATT&CK no tiene en la ficha del grupo', () => {
    const faltan = new Set(informes.filter((i) => i.grupo === 'G0016').flatMap((i) => i.leidas.filter((t) => t.enFicha === false).map((t) => t.id)))
    expect(faltan).toEqual(new Set(['T1041', 'T1056', 'T1486']))
  })
})

describe('la lista', () => {
  it('se busca por título, por grupo, por sus otros nombres y por técnica', () => {
    const ids = (texto: string) => filtrar(informes, { texto, cuales: 'todos' }).map((i) => i.id)
    expect(ids('')).toHaveLength(15)
    expect(ids('magicweb')).toEqual(['MS-2022-08-24'])
    expect(ids('cozy bear')).toHaveLength(6)
    expect(ids('T1486')).toEqual(informes.filter((i) => i.tecnicas.includes('T1486')).map((i) => i.id))
    expect(ids('no hay ninguno')).toEqual([])
  })

  it('los que tienen huecos y los que no suman todos', () => {
    const [con, sin] = (['con_huecos', 'cubiertos'] as const).map((cuales) => filtrar(informes, { texto: '', cuales }))
    expect(con.map((i) => i.id)).toEqual(['MS-2023-05-24', 'MS-2021-03-04'])
    expect(sin).toHaveLength(13)
    expect(con.every(tieneHuecos)).toBe(true)
  })

  it('van juntos los del mismo grupo', () => {
    expect(porGrupo(informes).map((g) => [g.titulo, g.informes.length])).toEqual([
      ['APT29', 6],
      ['Otros grupos', 7],
      ['Sin grupo en ATT&CK', 2],
    ])
  })

  it('en la rueda salen todas sus técnicas', () => {
    for (const i of informes) {
      const v = vistaInforme(i)
      expect(v.marcas.size).toBe(i.leidas.length)
      expect([...v.marcas.values()].filter((m) => m.tipo === 'sin_regla')).toHaveLength(deSituacion(i, 'hueco').length + deSituacion(i, 'fuera').length)
    }
  })
})
