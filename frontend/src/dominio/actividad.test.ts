import { ACTIVIDAD_DIA1, ACTIVIDAD_DIA2, DIA1, DIA2, hora } from '@/pruebas/escenarios'

import { deIncidente, eventosHasta, porMinuto, porTacticaYEquipo, repartoPorNivel, saltoDe } from './actividad'

const VIGILADOS = DIA2.equipos.filter((e) => e.vigilado).map((e) => e.nombre)

describe('la actividad de un ataque', () => {
  it.each([
    ['día 1', ACTIVIDAD_DIA1, 194_829, 742],
    ['día 2', ACTIVIDAD_DIA2, 585_479, 360],
  ])('%s: los minutos y los registros suman lo mismo', (_, actividad, eventos, alertas) => {
    const suma = (xs: { eventos: number }[]) => xs.reduce((n, x) => n + x.eventos, 0)
    expect(suma(actividad.minutos)).toBe(eventos)
    expect(suma(actividad.registros)).toBe(eventos)
    expect(actividad.alertas).toHaveLength(alertas)
  })

  it('cuenta los eventos hasta un momento, repartidos por igual dentro del minuto', () => {
    const minutos = [
      { en: hora('08:00:00'), eventos: 600 },
      { en: hora('08:01:00'), eventos: 60 },
    ]
    expect(eventosHasta(minutos, hora('07:59:59'))).toBe(0)
    expect(eventosHasta(minutos, hora('08:00:30'))).toBe(300)
    expect(eventosHasta(minutos, hora('08:01:00'))).toBe(600)
    expect(eventosHasta(minutos, hora('08:05:00'))).toBe(660)
  })

  it('agrupa las alertas por minuto sin perder ninguna y sin saltarse los minutos vacíos', () => {
    const minutos = porMinuto(ACTIVIDAD_DIA2.alertas, DIA2.inicio, DIA2.fin)
    expect(minutos.reduce((n, m) => n + m.total, 0)).toBe(360)
    expect(minutos.some((m) => m.total === 0)).toBe(true)
    expect(new Set(minutos.slice(1).map((m, i) => m.en - minutos[i].en))).toEqual(new Set([60_000]))
    for (const m of minutos) expect(Object.values(m.porNivel).reduce((a, b) => a + b, 0)).toBe(m.total)
  })

  it('reparte las alertas por nivel, de más a menos grave', () => {
    expect(repartoPorNivel(ACTIVIDAD_DIA2.alertas)).toEqual([
      { nivel: 'high', alertas: 145 },
      { nivel: 'medium', alertas: 184 },
      { nivel: 'low', alertas: 26 },
      { nivel: 'informational', alertas: 5 },
    ])
  })

  it('cruza tácticas y equipos, y aparta las alertas sin táctica', () => {
    const mapa = porTacticaYEquipo(ACTIVIDAD_DIA2.alertas, VIGILADOS)
    expect(mapa.equipos).toEqual(VIGILADOS)
    expect(mapa.maximo).toBe(Math.max(...mapa.celdas.flat(), ...mapa.sinTactica))
    const totales = mapa.celdas.map((f) => f.reduce((a, b) => a + b, 0))
    expect(totales).toEqual(totales.toSorted((a, b) => b - a))
    const conTactica = ACTIVIDAD_DIA2.alertas.reduce((n, a) => n + a.tacticas.length, 0)
    expect(totales.reduce((a, b) => a + b, 0)).toBe(conTactica)
    expect(mapa.sinTactica.reduce((a, b) => a + b, 0)).toBe(ACTIVIDAD_DIA2.alertas.filter((a) => !a.tacticas.length).length)
  })

  it('sabe qué incidente explica una conexión entre equipos', () => {
    const lateral = DIA2.incidentes.find((i) => i.patron === 'P2' && i.equipos[1].nombre === 'NEWYORK')!
    const dentro = ACTIVIDAD_DIA2.conexiones.find((c) => c.origen === 'UTICA' && c.destino === 'NEWYORK' && c.en > lateral.desde && c.en < lateral.hasta)!
    expect(saltoDe(dentro, DIA2.incidentes)?.id).toBe(lateral.id)
    expect(saltoDe({ ...dentro, en: lateral.hasta + 60_000 }, DIA2.incidentes)).toBeUndefined()
    expect(saltoDe({ ...dentro, origen: 'NASHUA' }, DIA2.incidentes)).toBeUndefined()
  })

  it('cada alerta de un incidente es una de las suyas', () => {
    for (const [e, a] of [[DIA1, ACTIVIDAD_DIA1], [DIA2, ACTIVIDAD_DIA2]] as const)
      for (const i of e.incidentes) {
        const suyas = deIncidente(a.alertas, i.id)
        expect(suyas.length).toBeGreaterThan(0)
        expect(suyas.every((x) => i.equipos.some((q) => q.nombre === x.equipo))).toBe(true)
      }
  })
})
