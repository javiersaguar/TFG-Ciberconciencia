import { describe, expect, it } from 'vitest'

import { parecidos, queBuscar, reglasDe, vistasHasta } from '@/dominio/amenazas'
import { AMENAZAS, CATALOGO, COBERTURA, USO } from '@/pruebas/amenazas'
import { ACTIVIDAD_DIA2, DIA2, hora } from '@/pruebas/escenarios'

import { disponer, medio, punto, RADIO, repartir, rotular, sitiosNombres } from './rueda'
import { altura, contarTipo, describirRueda, vistaActor, vistaBusqueda } from './vista'

const rueda = disponer(CATALOGO, USO)

describe('la rueda', () => {
  it('sienta a todas las técnicas, cada una una vez, en la primera de sus tácticas', () => {
    expect(rueda.asientos).toHaveLength(Object.keys(CATALOGO.tecnicas).length)
    expect(rueda.sitio.size).toBe(rueda.asientos.length)
    const orden = CATALOGO.tacticas.map((t) => t.clave)
    for (const a of rueda.asientos) expect(orden.indexOf(a.tactica)).toBe(Math.min(...CATALOGO.tecnicas[a.id].tacticas.map((t) => orden.indexOf(t))))
    expect(rueda.sectores).toHaveLength(15)
    const { desde } = rueda.sectores[0]
    expect(rueda.sectores.at(-1)!.hasta - desde).toBeCloseTo(2 * Math.PI)
  })

  it('no se pisan: hay sitio para el botón de cada una', () => {
    let minima = Infinity
    rueda.asientos.forEach((a, i) => {
      for (const b of rueda.asientos.slice(i + 1)) minima = Math.min(minima, Math.hypot(a.x - b.x, a.z - b.z))
    })
    expect(minima).toBeGreaterThan(0.42)
  })

  it('ninguna se sale de su cuña', () => {
    for (const a of rueda.asientos) {
      const s = rueda.sectores.find((x) => x.clave === a.tactica)!
      const [p, q] = [punto(s.desde, a.r), punto(s.hasta, a.r)]
      const aLosLados = Math.min(Math.hypot(a.x - p.x, a.z - p.z), Math.hypot(a.x - q.x, a.z - q.z))
      expect(aLosLados).toBeGreaterThan(0.2)
      expect(a.r).toBeGreaterThanOrEqual(RADIO.primera)
    }
  })

  it('en cada cuña, las que usan más grupos están más cerca del centro', () => {
    for (const s of rueda.sectores) {
      const suyas = rueda.asientos.filter((a) => a.tactica === s.clave)
      const dentro = suyas.filter((a) => a.r === suyas[0].r).map((a) => USO.get(a.id) ?? 0)
      const fuera = suyas.filter((a) => a.r > 9.9).map((a) => USO.get(a.id) ?? 0)
      expect(Math.min(...dentro)).toBeGreaterThanOrEqual(Math.max(...fuera))
    }
  })

  it('reparte sin que sobre ni falte nadie', () => {
    expect(repartir(19, [1, 2, 3])).toEqual([3, 6, 10])
    for (const n of [1, 19, 100]) expect(repartir(n, [3, 5, 9]).reduce((s, c) => s + c, 0)).toBe(n)
  })

  it('las cuñas más estrechas quedan a un lado, para que quepan sus nombres', () => {
    const estrechas = [...rueda.sectores].sort((a, b) => a.total - b.total).slice(0, 2)
    for (const s of estrechas) expect(Math.abs(punto(medio(s), 1).x)).toBeGreaterThan(0.75)
  })
})

describe('los nombres del borde', () => {
  const recursos = rueda.sectores.find((s) => s.clave === 'resource-development')!
  const enMedio = punto(medio(recursos), RADIO.borde + 0.25)

  it('van en medio de su cuña, y se apartan de una columna del fondo', () => {
    expect(sitiosNombres(rueda.sectores, []).get(recursos.clave)).toEqual(enMedio)
    const columna = { x: enMedio.x + 0.4, z: -9 }
    const apartado = sitiosNombres(rueda.sectores, [columna]).get(recursos.clave)!
    // Hacia «Reconocimiento», que es más ancha que «Acceso inicial».
    expect(apartado.x).toBeLessThan(columna.x - 1.15)
    // Sin salirse de la cuña.
    const [a, b] = [punto(recursos.desde, RADIO.borde), punto(recursos.hasta, RADIO.borde)]
    expect(apartado.x).toBeGreaterThan(a.x)
    expect(enMedio.x).toBeLessThan(b.x)
  })

  it('delante nada los tapa: no se mueven', () => {
    const defensas = rueda.sectores.find((s) => s.clave === 'defense-impairment')!
    const suyo = punto(medio(defensas), RADIO.borde + 0.25)
    expect(sitiosNombres(rueda.sectores, [{ x: suyo.x, z: 9 }, { x: suyo.x, z: -9 }]).get(defensas.clave)).toEqual(suyo)
  })
})

describe('los nombres alrededor del plano', () => {
  const nadie = () => false
  const separacion = (a: number, b: number) => Math.min(Math.abs(a - b), 2 * Math.PI - Math.abs(a - b))

  it('con letra pequeña están todos, y ninguno se pisa', () => {
    const rotulos = rotular(rueda.sectores, 0.45, nadie)
    expect(rotulos).toHaveLength(15)
    rotulos.forEach((a, i) => {
      for (const b of rotulos.slice(i + 1)) expect(separacion(a.en, b.en)).toBeGreaterThan(a.mitad + b.mitad)
    })
  })

  it('si no caben todos, se quedan los que importan', () => {
    const letra = 1.1
    const sobran = rueda.sectores.filter((s) => !rotular(rueda.sectores, letra, nadie).some((r) => r.clave === s.clave))
    expect(sobran.length).toBeGreaterThan(0)
    const { clave } = sobran[0]
    expect(rotular(rueda.sectores, letra, (c) => c === clave).some((r) => r.clave === clave)).toBe(true)
  })
})

describe('lo que se enseña', () => {
  const vistas = vistasHasta(ACTIVIDAD_DIA2.alertas, DIA2.fin)
  const orden = parecidos(AMENAZAS.grupos, USO, vistas)
  const reglas = reglasDe(COBERTURA)

  it('un actor: lo que comparte se une al centro; lo suyo que no se ha visto, con regla o sin ella', () => {
    const v = vistaActor(orden[0], vistas, reglas)
    expect(v.centro).toEqual({ titulo: 'APT29', detalle: '19 de 38' })
    expect([contarTipo(v, 'comun'), contarTipo(v, 'vista')]).toEqual([19, 19])
    expect(contarTipo(v, 'con_regla') + contarTipo(v, 'sin_regla')).toBe(100)
    expect(v.hilos).toHaveLength(19)
    // En el orden en que se vieron.
    const horas = v.hilos.map((id) => vistas.get(id)!.desde)
    expect(horas).toEqual(horas.toSorted((a, b) => a - b))
    expect(describirRueda(v)).toContain('19 técnicas vistas que usa APT29, 19 vistas que no usa')
  })

  it('lo que queda por buscar no se ha visto', () => {
    const pistas = queBuscar(orden, USO, vistas, reglasDe(COBERTURA), CATALOGO)
    const v = vistaBusqueda(orden, pistas, vistas, reglas)
    expect(v.hilos).toHaveLength(15)
    expect(v.hilos.every((id) => !vistas.has(id))).toBe(true)
    expect(contarTipo(v, 'comun') + contarTipo(v, 'vista')).toBe(38)
  })

  it('todas las marcas tienen sitio en la rueda', () => {
    const antes = vistasHasta(ACTIVIDAD_DIA2.alertas, hora('07:58:00'))
    for (const p of parecidos(AMENAZAS.grupos, USO, antes).slice(0, 5)) for (const id of vistaActor(p, antes, reglas).marcas.keys()) expect(rueda.sitio.has(id)).toBe(true)
  })

  it('la columna crece con las alertas y no llega a desaparecer', () => {
    expect([altura(0, 100), altura(100, 100)]).toEqual([0, 1])
    expect(altura(1, 300)).toBeGreaterThan(0.16)
    expect(altura(10, 300)).toBeLessThan(altura(100, 300))
  })
})
