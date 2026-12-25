import { describe, expect, it } from 'vitest'

import { ocurreFuera } from '@/dominio/cobertura'
import { AMENAZAS, CATALOGO, COBERTURA, grupoDe, USO } from '@/pruebas/amenazas'
import { ACTIVIDAD_DIA1, ACTIVIDAD_DIA2, DIA1, DIA2, hora } from '@/pruebas/escenarios'

import { enSuFicha, frenos, parecidos, programasDe, puestoPorSemejanza, queBuscar, reglasDe, usoDe, vistasHasta, type GrupoAtaque, type Mitigacion } from './amenazas'

const REGLAS = reglasDe(COBERTURA)

const grupo = (id: string, tecnicas: string[], mas: Partial<GrupoAtaque> = {}): GrupoAtaque => ({ id, nombre: id, alias: [], resumen: '', tecnicas: new Set(tecnicas), campanas: [], programas: [], leidas: [], ...mas })
const orden = (actividad: typeof ACTIVIDAD_DIA2, t: number) => parecidos(AMENAZAS.grupos, USO, vistasHasta(actividad.alertas, t))
const puesto = (o: ReturnType<typeof orden>, id: string) => 1 + o.findIndex((p) => p.grupo.id === id)

describe('a quién se parece', () => {
  it('cuenta más lo que usan menos grupos', () => {
    const grupos = [grupo('A', ['T1', 'T2']), grupo('B', ['T1', 'T3']), grupo('C', ['T1'])]
    const [primero, segundo] = parecidos(grupos, usoDe(grupos), new Set(['T1', 'T2']))
    // T1 la usan los tres: no distingue a nadie y no suma nada
    expect([primero.grupo.id, primero.explica]).toEqual(['A', 1])
    expect(segundo.explica).toBe(0)
  })

  it('en un empate va antes el que tiene menos técnicas', () => {
    const grupos = [grupo('Muchas', ['T1', 'T2', 'T3', 'T4']), grupo('Pocas', ['T1']), grupo('Otra', ['T9'])]
    expect(parecidos(grupos, usoDe(grupos), new Set(['T1'])).map((p) => p.grupo.id)).toEqual(['Pocas', 'Muchas', 'Otra'])
  })

  it('sin nada visto no se parece a nadie', () => {
    const vacio = new Map()
    const o = parecidos(AMENAZAS.grupos, USO, vacio)
    expect(o.every((p) => p.explica === 0 && p.semejanza === 0)).toBe(true)
    expect(queBuscar(o, USO, vacio, REGLAS, CATALOGO)).toEqual([])
  })

  it('el día 2 el que más explica es APT29, y con la otra medida queda el 14.º', () => {
    const o = orden(ACTIVIDAD_DIA2, DIA2.fin)
    expect(o).toHaveLength(173)
    expect([o[0].grupo.id, o[0].comunes.length, o[0].grupo.tecnicas.size, o[0].explica.toFixed(3)]).toEqual(['G0016', 19, 119, '0.395'])
    expect(puestoPorSemejanza(o, 'G0016')).toBe(14)
  })

  it('el día 1, que imita al mismo grupo, APT29 queda el 4.º: no basta para señalar a nadie', () => {
    const o = orden(ACTIVIDAD_DIA1, DIA1.fin)
    expect([o[0].grupo.nombre, o[0].comunes.length, puesto(o, 'G0016'), puestoPorSemejanza(o, 'G0016')]).toEqual(['Sandworm Team', 18, 4, 26])
  })

  it('el que más se parece cambia según avanza el ataque', () => {
    const primeros = ['07:53:00', '07:56:00', '08:05:00', '08:29:22'].map((h) => orden(ACTIVIDAD_DIA2, hora(h))[0].grupo.nombre)
    expect(new Set(primeros).size).toBeGreaterThan(1)
  })

  it('lo primero que tienen en común es lo más raro', () => {
    const { comunes } = orden(ACTIVIDAD_DIA2, DIA2.fin)[0]
    const usos = comunes.map((t) => USO.get(t)!)
    expect(usos).toEqual(usos.toSorted((a, b) => a - b))
  })
})

describe('las técnicas vistas', () => {
  it('son las de las alertas hasta ese momento, en su orden', () => {
    const [antes, todas] = [vistasHasta(ACTIVIDAD_DIA2.alertas, hora('07:58:00')), vistasHasta(ACTIVIDAD_DIA2.alertas, DIA2.fin)]
    expect(todas.size).toBe(38)
    expect(antes.size).toBeLessThan(todas.size)
    for (const [t, v] of antes) expect(todas.get(t)!.desde).toBe(v.desde)
    const horas = [...todas.values()].map((v) => v.desde)
    expect(horas).toEqual(horas.toSorted((a, b) => a - b))
    expect(vistasHasta(ACTIVIDAD_DIA1.alertas, DIA1.fin).size).toBe(34)
  })
})

describe('qué buscar', () => {
  it('propone lo que usan los más parecidos y no se ha visto', () => {
    const vistas = vistasHasta(ACTIVIDAD_DIA2.alertas, DIA2.fin)
    const pistas = queBuscar(parecidos(AMENAZAS.grupos, USO, vistas), USO, vistas, REGLAS, CATALOGO)
    expect(pistas).toHaveLength(15)
    expect(pistas[0]).toMatchObject({ tecnica: 'T1059.003', laUsan: 10 })
    expect(pistas.every((p) => !vistas.has(p.tecnica) && p.laUsan <= 10)).toBe(true)
    expect(pistas.map((p) => p.laUsan)).toEqual(pistas.map((p) => p.laUsan).toSorted((a, b) => b - a))
  })

  it('no manda buscar a mano lo que ocurre fuera de la red', () => {
    for (const h of ['07:53:00', '07:56:00', '08:05:00', '08:29:22']) {
      const vistas = vistasHasta(ACTIVIDAD_DIA2.alertas, hora(h))
      const sinRegla = queBuscar(parecidos(AMENAZAS.grupos, USO, vistas), USO, vistas, REGLAS, CATALOGO).filter((p) => p.reglas === 0)
      expect(sinRegla.filter((p) => ocurreFuera(CATALOGO.tecnicas[p.tecnica].tacticas))).toEqual([])
    }
  })

  it('al principio del ataque acierta parte de lo que vino después', () => {
    const vistas = vistasHasta(ACTIVIDAD_DIA2.alertas, hora('07:53:00'))
    const todas = vistasHasta(ACTIVIDAD_DIA2.alertas, DIA2.fin)
    const aciertos = queBuscar(parecidos(AMENAZAS.grupos, USO, vistas), USO, vistas, REGLAS, CATALOGO).filter((p) => todas.has(p.tecnica))
    expect(aciertos.length).toBeGreaterThan(3)
  })
})

describe('un grupo', () => {
  it('las medidas se eligen por lo que añaden a las anteriores', () => {
    const medidas: Mitigacion[] = [
      { id: 'M1', nombre: '', tecnicas: ['T1', 'T2', 'T3'] },
      { id: 'M2', nombre: '', tecnicas: ['T1', 'T2'] },
      { id: 'M3', nombre: '', tecnicas: ['T4'] },
    ]
    expect(frenos(grupo('A', ['T1', 'T2', 'T3', 'T4', 'T5']), medidas).map((f) => [f.mitigacion.id, f.nuevas])).toEqual([['M1', 3], ['M3', 1]])
    expect(frenos(grupo('A', ['T9']), medidas)).toEqual([])
  })

  it('primero sus programas con indicadores vigentes', () => {
    const suyos = programasDe(grupoDe('G0016'), AMENAZAS.programas)
    expect(suyos.some((p) => p.nombre === 'Cobalt Strike')).toBe(true)
    expect(suyos.map((p) => p.vigentes)).toEqual(suyos.map((p) => p.vigentes).toSorted((a, b) => b - a))
  })

  it('una técnica leída está en su ficha si lo está cualquiera de su familia', () => {
    const g = grupo('A', ['T1059.001'])
    expect([enSuFicha(g, 'T1059'), enSuFicha(g, 'T1105')]).toEqual([true, false])
  })
})

describe('la copia', () => {
  it('todas las técnicas de los grupos, los informes y las medidas están en el catálogo', () => {
    const nombradas = [...AMENAZAS.grupos.flatMap((g) => [...g.tecnicas, ...g.leidas.map((x) => x.tecnica)]), ...AMENAZAS.informes.flatMap((i) => i.tecnicas), ...AMENAZAS.mitigaciones.flatMap((m) => m.tecnicas)]
    expect(nombradas.filter((t) => !CATALOGO.tecnicas[t])).toEqual([])
    expect(CATALOGO.version.startsWith(AMENAZAS.version.split('.')[0])).toBe(true)
  })

  it('cada grupo nombrado por un informe existe, y sus programas también', () => {
    const [grupos, programas] = [new Set(AMENAZAS.grupos.map((g) => g.id)), new Set(AMENAZAS.programas.map((p) => p.id))]
    expect(AMENAZAS.informes.every((i) => i.grupo === null || grupos.has(i.grupo))).toBe(true)
    expect(AMENAZAS.grupos.every((g) => g.programas.every((p) => programas.has(p)))).toBe(true)
    expect(AMENAZAS.informes).toHaveLength(15)
  })

  it('los indicadores cuadran', () => {
    const i = AMENAZAS.indicadores
    expect(i.tipos.reduce((s, t) => s + t.total, 0)).toBe(i.total)
    expect(i.tipos.reduce((s, t) => s + t.caducados, 0)).toBe(i.caducados)
    expect(i.cruce.coinciden).toEqual([])
  })
})
