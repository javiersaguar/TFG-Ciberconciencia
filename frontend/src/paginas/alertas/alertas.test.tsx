import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { renderizarRutas } from '@/pruebas/utilidades'

import { casiEmpatan, leerCaptura, opcionesDeCaptura } from './captura'

const leer = (consulta: string) => leerCaptura(new URLSearchParams(consulta))
const tabla = () => screen.findByRole('table', {}, { timeout: 8000 })

describe('qué captura se lista', () => {
  it('de entrada el día 2, y se admiten los enlaces de antes', () => {
    expect(leer('')).toEqual({ valor: 'dia2', captura: 'SDWIN-200502035409' })
    expect(leer('captura=SDWIN-200501225525')).toEqual({ valor: 'dia1', captura: 'SDWIN-200501225525' })
    expect(leer('caso=todas')).toEqual({ valor: 'todas', captura: undefined })
    expect(leer('caso=SDWIN-190518')).toEqual({ valor: 'SDWIN-190518', captura: 'SDWIN-190518' })
  })

  it('lo que no puede ser una captura no se usa', () => {
    for (const raro of ['caso=helios', `caso=${encodeURIComponent('<script>')}`, `caso=${'x'.repeat(200)}`]) expect(leer(raro).valor).toBe('dia2')
  })

  it('ofrece primero los dos días y no los repite después', () => {
    const c = (id: string, filas: number) => ({ id, nombre: id, filas, alertas: filas * 2 }) as Parameters<typeof opcionesDeCaptura>[0][number]
    const opciones = opcionesDeCaptura([c('SDWIN-200502035409', 74), c('LAB', 1)])
    expect(opciones.map((o) => o.id)).toEqual(['dia2', 'dia1', 'todas', 'LAB'])
    expect(opciones[3].detalle).toBe('1 fila, 2 alertas')
  })

  it('solo avisa del empate si las primeras son del mismo equipo', () => {
    const f = (equipo: string, variedad: number) => ({ equipo, variedad, captura: 'A' }) as Parameters<typeof casiEmpatan>[0][number]
    expect(casiEmpatan([f('UTICA', 44), f('UTICA', 43.9)])).toBe(true)
    expect(casiEmpatan([f('UTICA', 44), f('NEWYORK', 43.9)])).toBe(false)
    expect(casiEmpatan([f('UTICA', 44), f('UTICA', 30)])).toBe(false)
    expect(casiEmpatan([f('UTICA', 44)])).toBe(false)
  })
})

describe('la página de alertas', () => {
  it('ordena por variedad o por nivel, y explica el puesto de la fila elegida', async () => {
    const usuario = userEvent.setup()
    const { enrutador } = renderizarRutas('/alertas')
    const filas = () => screen.getAllByRole('row').slice(1)
    await tabla()
    expect(screen.getByRole('radio', { name: /^Todas\s*74/ })).toBeChecked()
    expect(screen.getByRole('columnheader', { name: 'Variedad' })).toHaveAttribute('aria-sort', 'descending')
    await usuario.click(screen.getByRole('button', { name: 'Nivel' }))
    expect(screen.getByRole('columnheader', { name: 'Nivel' })).toHaveAttribute('aria-sort', 'descending')
    expect(filas()[0]).toHaveTextContent('Alta')

    const regla = within(filas()[2]).getByRole('button')
    const nombre = regla.textContent!
    await usuario.click(regla)
    expect(enrutador.state.location.search).toContain('fila=')
    const ficha = screen.getByRole('article', { name: nombre })
    expect(within(ficha).getByRole('heading', { name: 'Por qué está en este puesto' })).toBeInTheDocument()
  }, 20_000)

  it('separa las que están en un incidente, y con un enlace enseña solo las suyas', async () => {
    const usuario = userEvent.setup()
    renderizarRutas('/alertas?incidente=e29e7a29b586626ae6b4680ad11a5651')
    await tabla()
    const suyas = screen.getAllByRole('row').length
    await usuario.click(await screen.findByRole('button', { name: /^Solo «Robo de credenciales en NEWYORK»/ }))
    expect(screen.getAllByRole('row').length).toBeGreaterThan(suyas)
    await usuario.click(screen.getByRole('radio', { name: /^Sin incidente\s*62/ }))
    await usuario.type(screen.getByRole('searchbox', { name: 'Buscar alertas' }), 'nada de nada')
    expect(await screen.findByText('Ninguna alerta coincide')).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Quitar filtros' }))
    expect(await tabla()).toBeInTheDocument()
  }, 20_000)
})
