import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { INCIDENTES } from '@/pruebas/escenarios'
import { renderizarRutas } from '@/pruebas/utilidades'

import { filtrarIncidentes, porCobertura } from './filtro'

const NEWYORK = 'e29e7a29b586626ae6b4680ad11a5651'
const nombre = (id: string) => (id === 'SDWIN-200502035409' ? 'APT29, día 2' : id)
const titulo = (t: string) => screen.findByRole('heading', { level: 2, name: t }, { timeout: 8000 })

describe('filtrar incidentes', () => {
  it('busca sin tildes en el equipo, la técnica, la captura y lo que se vio', () => {
    const cuantos = (texto: string) => filtrarIncidentes(INCIDENTES, { texto }, nombre).length
    expect(cuantos('')).toBe(69)
    expect(cuantos('newyork')).toBeGreaterThan(0)
    expect(cuantos('apt29 dia 2')).toBe(6)
    expect(cuantos('T1003')).toBeGreaterThan(cuantos('T1003 newyork'))
    expect(cuantos('nada que se parezca')).toBe(0)
  })

  it('por tipo salen los 41, 9 y 19 de cada patrón', () => {
    expect((['P1', 'P2', 'P3'] as const).map((patron) => filtrarIncidentes(INCIDENTES, { texto: '', patron }, nombre).length)).toEqual([41, 9, 19])
  })

  it('no mezcla los que tienen mapa de la red con los que no', () => {
    const grupos = porCobertura(INCIDENTES)
    expect(grupos.map((g) => [g.cobertura, g.incidentes.length])).toEqual([[1, 10], [0.4, 59]])
    for (const g of grupos) expect(g.incidentes.map((i) => i.puntuacion)).toEqual(g.incidentes.map((i) => i.puntuacion).toSorted((a, b) => b - a))
  })
})

describe('la página de incidentes', () => {
  it('abre el primero sin que haya que elegirlo, y al elegir otro cambia la URL', async () => {
    const usuario = userEvent.setup()
    const { enrutador } = renderizarRutas('/incidentes')
    await titulo('Robo de credenciales en NEWYORK')
    await usuario.click(screen.getByRole('link', { name: /Movimiento lateral de UTICA a NEWYORK/ }))
    await titulo('Movimiento lateral de UTICA a NEWYORK')
    expect(enrutador.state.location.search).toContain('id=ce92a0d6cd9658e6eca16b01c92b2cdb')
  }, 20_000)

  it('las cuatro preguntas tienen su pestaña, y la decisión se guarda y se puede quitar', async () => {
    const usuario = userEvent.setup()
    const { enrutador } = renderizarRutas(`/incidentes?id=${NEWYORK}`)
    await titulo('Robo de credenciales en NEWYORK')
    const pestañas = screen.getByRole('radiogroup', { name: 'Qué se quiere saber' })
    for (const [texto, vista] of [['Indicios', 'indicios'], ['Prioridad', 'prioridad'], ['Hasta dónde llega', 'rutas']]) {
      await usuario.click(within(pestañas).getByRole('radio', { name: texto }))
      expect(enrutador.state.location.search).toContain(`vista=${vista}`)
    }
    const boton = screen.getByRole('button', { name: 'Es un ataque' })
    await usuario.click(boton)
    expect(boton).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText(/Lo has confirmado como ataque/)).toBeInTheDocument()
    await usuario.click(boton)
    expect(screen.queryByText(/Lo has confirmado como ataque/)).not.toBeInTheDocument()
  }, 20_000)

  it('un filtro sin resultados lo dice y se quita con un botón', async () => {
    const usuario = userEvent.setup()
    renderizarRutas('/incidentes?buscar=nada+de+nada')
    expect(await screen.findByText('Ningún incidente coincide', {}, { timeout: 8000 })).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Quitar filtros' }))
    await titulo('Robo de credenciales en NEWYORK')
  }, 20_000)

  it('lleva a las otras vistas del mismo ataque, en el momento en que acaba', async () => {
    renderizarRutas(`/incidentes?id=${NEWYORK}`)
    await titulo('Robo de credenciales en NEWYORK')
    const enlaces = within(await screen.findByRole('navigation', { name: 'Ver este incidente en' }))
    const red = await enlaces.findByRole('link', { name: 'Red en 3D' })
    await expect.poll(() => red.getAttribute('href'), { timeout: 8000 }).toMatch(/^\/conciencia\?.*t=08/)
    expect(enlaces.getByRole('link', { name: 'Alertas' }).getAttribute('href')).toContain(`incidente=${NEWYORK}`)
    expect(enlaces.getByRole('link', { name: 'Grafo' }).getAttribute('href')).toContain(`sel=camp-${NEWYORK}`)
    expect(screen.getByRole('link', { name: 'Plan de respuesta' }).getAttribute('href')).toContain('/respuesta?')
  }, 20_000)
})
