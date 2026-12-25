import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { renderizarRutas } from '@/pruebas/utilidades'

import { APARTADOS, lugarDe, SECCIONES, sentido } from './navegacion'

describe('AppShell y navegación', () => {
  it('las cinco secciones están en el menú y sus apartados en el submenú', async () => {
    renderizarRutas('/incidentes')
    expect(await screen.findByRole('heading', { level: 1, name: 'Incidentes' })).toBeInTheDocument()

    const [menu] = screen.getAllByRole('navigation', { name: 'Secciones' })
    for (const { titulo } of SECCIONES) expect(within(menu).getByRole('link', { name: titulo })).toBeInTheDocument()
    expect(within(menu).getByRole('link', { name: 'Investigación' })).toHaveAttribute('aria-current', 'true')

    const [submenu] = screen.getAllByRole('navigation', { name: 'Apartados de Investigación' })
    expect(within(submenu).getAllByRole('link').map((e) => e.textContent)).toEqual(['Incidentes', 'Alertas', 'Grafo', 'Cronología'])
    expect(within(submenu).getByRole('link', { name: 'Incidentes' })).toHaveAttribute('aria-current', 'page')
  })

  it('el submenú cambia de apartado sin salir de la sección y conserva el ataque elegido', async () => {
    const usuario = userEvent.setup()
    renderizarRutas('/incidentes?caso=dia1')
    const [submenu] = await screen.findAllByRole('navigation', { name: 'Apartados de Investigación' })
    expect(within(submenu).getByRole('link', { name: 'Alertas' })).toHaveAttribute('href', '/alertas?caso=dia1')
    await usuario.click(within(submenu).getByRole('link', { name: 'Alertas' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Alertas' })).toBeInTheDocument()
  })

  it('el menú se pliega, sigue siendo usable y lo recuerda', async () => {
    const usuario = userEvent.setup()
    renderizarRutas('/proyecto')
    await usuario.click(await screen.findByRole('button', { name: 'Plegar el menú' }))
    const boton = screen.getByRole('button', { name: 'Desplegar el menú' })
    // El mismo botón: el foco no se pierde.
    expect(boton).toHaveFocus()
    expect(boton).toHaveAttribute('aria-expanded', 'false')
    expect(within(screen.getAllByRole('navigation', { name: 'Secciones' })[0]).getByRole('link', { name: 'Respuesta' })).toBeInTheDocument()
    expect(localStorage.getItem('tfg-menu-abierto')).toBe('0')
    await usuario.click(boton)
    expect(localStorage.getItem('tfg-menu-abierto')).toBe('1')
  })
})

describe('lugarDe y sentido', () => {
  it('cada ruta pertenece a un solo apartado', () => {
    expect(new Set(APARTADOS.map((a) => a.ruta)).size).toBe(APARTADOS.length)
    for (const a of APARTADOS) expect(lugarDe(a.ruta)?.apartado).toBe(a)
  })

  it('distingue la portada de las demás y acepta rutas por debajo de un apartado', () => {
    expect(lugarDe('/')?.apartado.titulo).toBe('Resumen')
    expect(lugarDe('/attack/T1003')?.seccion.titulo).toBe('Amenazas')
    expect(lugarDe('/no-existe')).toBeUndefined()
  })

  it('la página entra desde el lado del apartado al que se va', () => {
    expect(sentido('/incidentes', '/cronologia')).toBe(1)
    expect(sentido('/cronologia', '/alertas')).toBe(-1)
    expect(sentido('/incidentes', '/respuesta')).toBe(0)
    expect(sentido('/incidentes', '/no-existe')).toBe(0)
  })
})
