import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { ACTIVIDAD_DIA2, DIA1, DIA2, hora } from '@/pruebas/escenarios'
import { renderizarRutas } from '@/pruebas/utilidades'

import { acercar, alrededorDe, barras, conectores, dentro, disponer, escala, escribirRango, leerConexion, leerRango, marcas, mover, ordenDeEquipos, rachas, RANGO_MINIMO, reglasMasVistas } from './linea'

const total = { desde: DIA2.inicio, hasta: DIA2.fin }

describe('el tramo que se ve', () => {
  it('no se sale de la captura ni baja del mínimo', () => {
    expect(dentro({ desde: 0, hasta: 1e15 }, total)).toEqual(total)
    const minimo = dentro({ desde: hora('08:00:00'), hasta: hora('08:00:00') }, total)
    expect(minimo.hasta - minimo.desde).toBe(RANGO_MINIMO)
    expect(acercar(total, 2, total)).toEqual(total)
    const cerca = acercar(total, 0.5, total)
    expect(cerca.hasta - cerca.desde).toBeCloseTo((total.hasta - total.desde) / 2)
    expect(mover(cerca, 10, total).hasta).toBe(total.hasta)
  })

  it('va y vuelve de la URL, y lo que no se entiende se ignora', () => {
    const leer = (consulta: string) => leerRango(new URLSearchParams(consulta), total)
    const tramo = { desde: hora('08:00:00'), hasta: hora('08:05:30') }
    expect(leer(new URLSearchParams(escribirRango(tramo)).toString())).toEqual(tramo)
    for (const mala of ['', 'desde=08:00', 'desde=25:00&hasta=26:00', 'desde=08:05&hasta=08:00', 'desde=01:00&hasta=02:00']) expect(leer(mala)).toBeUndefined()
  })

  it('un incidente se ve con algo de lo que hay antes y después', () => {
    for (const i of DIA2.incidentes) {
      const r = alrededorDe(i, total)
      expect(r.desde).toBeLessThan(i.desde)
      expect(r.hasta).toBeGreaterThan(i.hasta)
    }
  })

  it('las horas del eje no se tocan', () => {
    // 264 es lo que queda en un móvil de 320.
    for (const ancho of [264, 600, 1100]) {
      const { x } = escala(total, ancho)
      const sitios = marcas(total, ancho).map((m) => x(m.ms))
      expect(sitios.length).toBeGreaterThan(1)
      for (let n = 1; n < sitios.length; n += 1) expect(sitios[n] - sitios[n - 1]).toBeGreaterThanOrEqual(68)
    }
    // Con segundos la etiqueta es más ancha.
    const minuto = { desde: total.desde, hasta: total.desde + 60_000 }
    for (const ancho of [600, 900, 1400]) {
      const { x } = escala(minuto, ancho)
      const sitios = marcas(minuto, ancho).map((m) => x(m.ms))
      for (let n = 1; n < sitios.length; n += 1) expect(sitios[n] - sitios[n - 1]).toBeGreaterThanOrEqual(90)
    }
  })
})

describe('qué se dibuja', () => {
  it('ninguna alerta ni conexión se pierde al agrupar', () => {
    const { alertas, conexiones } = ACTIVIDAD_DIA2
    expect(barras(alertas, total, 900).flatMap((b) => b.alertas)).toHaveLength(360)
    expect(rachas(alertas).flatMap((r) => r.alertas)).toHaveLength(360)
    expect(conectores(conexiones, DIA2.incidentes, total, 900).flatMap((c) => c.conexiones)).toHaveLength(conexiones.length)
    expect(reglasMasVistas(alertas, 3).map((r) => r.veces)).toEqual([42, 38, 29])
  })

  it('los equipos van en el orden del ataque, y sus incidentes no se pisan', () => {
    expect(ordenDeEquipos(DIA2)).toEqual(['UTICA', 'NEWYORK', 'SCRANTON', 'NASHUA'])
    expect(ordenDeEquipos(DIA1).slice(0, 2)).toEqual(['SCRANTON', 'NASHUA'])
    const { carriles, alto } = disponer(ordenDeEquipos(DIA2), DIA2.incidentes)
    expect(carriles.flatMap((c) => c.bandas)).toHaveLength(DIA2.incidentes.length)
    for (const c of carriles)
      for (const a of c.bandas) for (const b of c.bandas) if (a !== b && a.fila === b.fila) expect(a.incidente.hasta < b.incidente.desde || b.incidente.hasta < a.incidente.desde).toBe(true)
    expect(alto).toBe(carriles.at(-1)!.y + carriles.at(-1)!.alto)
  })

  it('una conexión se elige por su número', () => {
    expect(leerConexion('con-12')).toBe(12)
    for (const mala of [null, 'con-', 'con-1234', 'camp-1']) expect(leerConexion(mala)).toBeUndefined()
  })
})

describe('la página', () => {
  const detalle = () => screen.findByRole('complementary', { name: 'Detalle' }, { timeout: 8000 })

  it('un incidente acerca su tramo, y la lista y el resumen lo siguen', async () => {
    const usuario = userEvent.setup()
    renderizarRutas('/cronologia')
    expect(await detalle()).toHaveTextContent('360 alertas en 38 min 32 s')
    await usuario.selectOptions(screen.getByRole('combobox', { name: 'Ir a un incidente' }), 'Movimiento lateral de UTICA a SCRANTON')
    expect(within(await detalle()).getByRole('heading', { name: 'Movimiento lateral de UTICA a SCRANTON' })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Alertas del tramo' })).getAllByRole('row').length).toBeLessThan(60)
    await usuario.click(within(await detalle()).getByRole('button', { name: 'Soltar lo elegido' }))
    expect(await detalle()).toHaveTextContent('alertas en')
  }, 20_000)

  it('una alerta de la lista se abre a la derecha, y si no queda nada se puede volver', async () => {
    const usuario = userEvent.setup()
    const { enrutador } = renderizarRutas('/cronologia')
    await detalle()
    await usuario.click(within(screen.getByRole('region', { name: 'Alertas del tramo' })).getAllByRole('button')[0])
    expect(enrutador.state.location.search).toContain('sel=')
    expect(within(await detalle()).getByRole('article', { name: 'Lo elegido' })).toHaveTextContent('Programa')
    await usuario.type(screen.getByRole('searchbox', { name: 'Buscar en la cronología' }), 'nada de nada')
    expect(await screen.findByText('Nada en este tramo')).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Verlo todo' }))
    expect(await screen.findByRole('region', { name: 'Alertas del tramo' })).toBeInTheDocument()
  }, 20_000)
})
