import { describe, expect, it } from 'vitest'

import { DIA1, DIA2, ESCENARIOS, hora } from '@/pruebas/escenarios'

import { momentosClave } from './escenario'
import { evaluar, recomendar } from './plan'
import { situar } from './razonador'
import { comoLlego, componer, conexionesDe, cuentasRobadas, titular } from './situacion'
import { tituloPaso } from './pasos'

const en = (e: typeof DIA2, t: number) => {
  const punto = situar(e, t)
  const actual = evaluar(e, punto)
  return { punto, actual, ...titular(e, punto, actual), mapa: componer(e, punto, actual) }
}
const estados = (mapa: ReturnType<typeof componer>) => Object.fromEntries(mapa.equipos.map((x) => [x.equipo.nombre, x.estado]))

describe('la situación en un momento', () => {
  it('lo cuenta en una frase', () => {
    expect(en(DIA2, DIA2.inicio).titulo).toBe('Todavía no se ha detectado nada')
    expect(en(DIA2, hora('08:01:00')).titulo).toBe('El atacante ha tomado UTICA')
    expect(en(DIA2, hora('08:06:00')).titulo).toBe('El atacante ha tomado el controlador de dominio y UTICA')
    expect(en(DIA2, DIA2.fin)).toMatchObject({
      titulo: 'El atacante ha tomado el controlador de dominio y 2 equipos más',
      detalle: 'Lo indican 6 incidentes. Con lo que tiene puede llegar a NASHUA y 10.0.1.10 (sin vigilar).',
    })
    expect(en(DIA1, DIA1.fin).titulo).toBe('El atacante ha tomado NASHUA y SCRANTON')
  })

  it('no señala la dirección del atacante hasta que hay algún incidente', () => {
    expect(Object.values(estados(en(DIA2, hora('07:57:30')).mapa))).not.toContain('atacante')
    expect(estados(en(DIA2, hora('08:01:00')).mapa)['192.168.0.4']).toBe('atacante')
  })

  it('separa los saltos demostrados de los posibles', () => {
    const { enlaces } = en(DIA2, hora('08:06:00')).mapa
    const de = (tipo: string) => enlaces.filter((x) => x.tipo === tipo).map((x) => `${x.origen} a ${x.destino}`)
    expect(de('confirmado')).toEqual(['192.168.0.4 a UTICA', 'UTICA a NEWYORK'])
    expect(de('posible')).toEqual(['NEWYORK a NASHUA', 'NEWYORK a SCRANTON', 'NEWYORK a 10.0.1.10'])
  })

  it('con las medidas, lo que era alcanzable queda protegido', () => {
    const { punto, actual } = en(DIA2, hora('08:06:00'))
    const mapa = componer(DIA2, punto, actual, recomendar(DIA2, punto).minimo)
    expect(estados(mapa)).toMatchObject({ NEWYORK: 'tomado', UTICA: 'tomado', NASHUA: 'protegido', SCRANTON: 'protegido' })
    expect(mapa.equipos.filter((x) => x.aislado).map((x) => x.equipo.nombre)).toEqual(['NEWYORK'])
    expect(mapa.enlaces.map((x) => x.tipo)).not.toContain('posible')
  })

  it('explica el recorrido hasta un equipo tomado', () => {
    expect(comoLlego(situar(DIA2, DIA2.fin), 'NEWYORK').map(tituloPaso).slice(0, 4)).toEqual([
      'Entra en UTICA',
      'Se hace administrador de UTICA',
      'Roba la contraseña de mscott',
      'Salta a NEWYORK con una contraseña robada',
    ])
  })

  it('todo equipo del mapa y todo enlace existen en el escenario, en cualquier momento', () => {
    for (const e of ESCENARIOS)
      for (const t of momentosClave(e)) {
        const { mapa } = en(e, t)
        const visibles = new Set(mapa.equipos.map((x) => x.equipo.nombre))
        for (const x of mapa.enlaces) expect(visibles.has(x.origen) && visibles.has(x.destino), `${x.origen} a ${x.destino}`).toBe(true)
        const tomados = mapa.equipos.filter((x) => x.estado === 'tomado')
        expect(tomados.every((x) => x.desde !== undefined && x.desde <= t)).toBe(true)
      }
  })

  it('lista las cuentas robadas y las conexiones vistas hasta ese momento', () => {
    expect(cuentasRobadas(situar(DIA2, DIA2.fin))).toEqual(['dschrute', 'kmalone', 'mscott'])
    expect(conexionesDe(DIA2, 'UTICA', DIA2.fin).map((x) => x.con)).toContain('NEWYORK')
    expect(conexionesDe(DIA2, 'UTICA', DIA2.inicio)).toEqual([])
  })
})
