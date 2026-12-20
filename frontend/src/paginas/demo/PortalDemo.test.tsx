import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Sesion } from '@/api/demo'

import { c01, ciegas } from './muestras'
import PortalDemo from './PortalDemo'

const pantalla = () => document.querySelector<HTMLElement>('main.demo')!
/** El relato que se ve, sin el que se está apagando detrás. */
const relato = () => within(document.querySelector<HTMLElement>('.demo-banda [data-sale="false"]')!)
const pasa = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const siguiente = () => fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('ensayo sin mando', () => {
  it('avanza y retrocede con los botones y con las teclas de un pasador de diapositivas', () => {
    render(<PortalDemo />)
    expect(screen.getByText('Ensayo local')).toBeInTheDocument()
    expect(screen.getByText('Hito 0 de 7')).toBeInTheDocument()
    siguiente()
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    fireEvent.keyDown(window, { key: 'PageDown' })
    expect(screen.getByText('Hito 3 de 7')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'PageUp' })
    expect(screen.getByText('Hito 2 de 7')).toBeInTheDocument()
  })

  it('un hito nuevo se anima una vez; al volver atrás se ve directamente el resultado', async () => {
    render(<PortalDemo />)
    expect(pantalla()).toHaveAttribute('data-anima', 'false')
    siguiente()
    expect(pantalla()).toHaveAttribute('data-anima', 'true')
    await pasa(4000)
    expect(pantalla()).toHaveAttribute('data-anima', 'false')
    siguiente()
    fireEvent.click(screen.getByRole('button', { name: 'Anterior' }))
    expect(pantalla()).toHaveAttribute('data-anima', 'false')
  })

  it('con movimiento reducido no se anima nada', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (media) => ({ media, matches: media.includes('reduced-motion'), addEventListener: () => {}, removeEventListener: () => {} }) as unknown as MediaQueryList,
    )
    render(<PortalDemo />)
    for (let i = 0; i < 4; i++) siguiente()
    expect(pantalla()).toHaveAttribute('data-anima', 'false')
    expect(document.querySelector('.demo-evidencias')).toBeNull()
    expect(relato().getByRole('heading', { name: 'Movimiento lateral' })).toBeInTheDocument()
  })

  it('para responder a una pregunta se vuelve a un hito anterior, y de ahí al directo', async () => {
    render(<PortalDemo />)
    for (let i = 0; i < 4; i++) siguiente()
    expect(document.querySelectorAll('[data-paso]')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: /^Escalada de privilegios/ }))
    expect(relato().getByRole('heading', { name: 'Escalada de privilegios' })).toBeInTheDocument()
    expect(screen.getByText('Viendo un hito anterior')).toBeInTheDocument()
    expect(document.querySelector('.demo-reloj strong')).toHaveTextContent('02:58:30')
    expect(document.querySelector('[data-paso]')).toHaveAttribute('data-sale', 'true')
    await pasa(200)
    expect(document.querySelector('[data-paso]')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Siguiente' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Volver al directo' }))
    expect(relato().getByRole('heading', { name: 'Movimiento lateral' })).toBeInTheDocument()
  })

  it('al pulsar un equipo se abre su ficha', () => {
    render(<PortalDemo />)
    fireEvent.click(screen.getByRole('button', { name: 'NASHUA, Finanzas' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('NASHUA')
  })

  it('las notas dicen de dónde sale cada dato y que la pantalla no ejecuta nada', () => {
    render(<PortalDemo />)
    for (let i = 0; i < 4; i++) siguiente()
    fireEvent.click(screen.getByRole('button', { name: 'Notas' }))
    const notas = within(screen.getByRole('dialog', { name: 'Notas del caso' }))
    expect(notas.getByText(/SCRANTON → NEWYORK → ERP-DB\. Esta hipótesis no acredita acceso/)).toBeInTheDocument()
    expect(notas.getByText(/No ejecuta ninguna acción sobre la red/)).toBeInTheDocument()
    // con las notas abiertas, las teclas no mueven lo que hay detrás
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(screen.getByText('Hito 4 de 7')).toBeInTheDocument()
  })
})

describe('con el mando', () => {
  let sirve: () => Response | Promise<Response>
  const manda = (s: Sesion, revision: number) => {
    sirve = () => Response.json({ ...s, revision })
  }
  beforeEach(() => {
    sessionStorage.setItem('d3-screen', 'clave-de-prueba')
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => sirve())
  })

  it('sigue al mando y solo anima el hito que llega', async () => {
    manda(c01(3), 1)
    render(<PortalDemo />)
    expect(screen.getByRole('heading', { name: 'Conectando con el mando' })).toBeInTheDocument()
    await pasa(0)
    expect(screen.getByText('Conectado')).toBeInTheDocument()
    expect(screen.getByText('Hito 3 de 7')).toBeInTheDocument()
    expect(pantalla()).toHaveAttribute('data-anima', 'false')
    manda(c01(4), 2)
    await pasa(600)
    expect(screen.getByText('Hito 4 de 7')).toBeInTheDocument()
    expect(pantalla()).toHaveAttribute('data-anima', 'true')
    expect(screen.queryByRole('button', { name: 'Siguiente' })).toBeNull()
  })

  it('la clave va en la cabecera, nunca en la dirección', async () => {
    manda(c01(1), 1)
    render(<PortalDemo />)
    await pasa(0)
    const [url, opciones] = vi.mocked(fetch).mock.calls[0]
    expect(url).toBe('/demo-state')
    expect(opciones?.headers).toEqual({ Authorization: 'Bearer clave-de-prueba' })
    expect(document.body.textContent).not.toContain('clave-de-prueba')
  })

  it('si se corta, la vista se queda como estaba y vuelve sola', async () => {
    manda(c01(4), 1)
    render(<PortalDemo />)
    await pasa(0)
    sirve = () => Promise.reject(new TypeError('sin red'))
    await pasa(600)
    expect(screen.getByRole('status', { name: '' })).toHaveTextContent('Sin conexiónVista congelada')
    expect(relato().getByRole('heading', { name: 'Movimiento lateral' })).toBeInTheDocument()
    manda(c01(4), 1)
    await pasa(600)
    expect(screen.getByText('Conectado')).toBeInTheDocument()
  })

  it('un enlace caducado se dice y deja de preguntar', async () => {
    sirve = () => new Response(null, { status: 403 })
    render(<PortalDemo />)
    await pasa(0)
    expect(screen.getByRole('heading', { name: 'Este enlace ha caducado' })).toBeInTheDocument()
    await pasa(5000)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('a ciegas no se cuenta nada que delate el caso, y al revelarlo la vista empieza de cero', async () => {
    manda(ciegas(), 1)
    render(<PortalDemo />)
    await pasa(0)
    expect(screen.getByRole('region', { name: 'Pistas del caso' })).toBeInTheDocument()
    expect(document.querySelector('.demo-prioridad')).toBeNull()
    expect(pantalla().textContent).not.toMatch(/Movimiento lateral|De Ventas a Finanzas/)
    manda(c01(7), 2)
    await pasa(600)
    expect(screen.getByRole('heading', { name: 'De Ventas a Finanzas' })).toBeInTheDocument()
    expect(pantalla()).toHaveAttribute('data-anima', 'false')
  })
})
