import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { LineaTiempo } from './LineaTiempo'
import { c01, ciegas } from './muestras'
import { Relevo } from './Relevo'
import { Reloj } from './Reloj'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('Relevo', () => {
  const pinta = (clave: string, dato: string) => (
    <Relevo clave={clave} dato={dato}>
      {(d) => <p>{d}</p>}
    </Relevo>
  )

  it('el que sale convive un instante, sin poder usarse, y luego desaparece', () => {
    const { rerender } = render(pinta('1', 'Antes'))
    rerender(pinta('2', 'Después'))
    expect(screen.getByText('Después')).toBeInTheDocument()
    expect(screen.getByText('Antes').parentElement).toHaveAttribute('inert')
    act(() => vi.advanceTimersByTime(300))
    expect(screen.queryByText('Antes')).toBeNull()
  })

  it('si solo cambian los datos no hay relevo: se actualiza en su sitio', () => {
    const { rerender } = render(pinta('1', 'Dos equipos'))
    const bloque = screen.getByText('Dos equipos')
    rerender(pinta('1', 'Tres equipos'))
    expect(bloque).toHaveTextContent('Tres equipos')
  })
})

describe('Reloj', () => {
  const cifras = () => document.querySelector('.demo-reloj strong')!

  it('recorre el tiempo entre los dos hitos y acaba en la hora exacta', () => {
    const { rerender } = render(<Reloj hora="03:00:29" anima={false} />)
    rerender(<Reloj hora="03:09:23" anima />)
    expect(cifras()).toHaveTextContent('03:00:29')
    act(() => vi.advanceTimersByTime(300))
    expect(cifras().textContent! > '03:00:29' && cifras().textContent! < '03:09:23').toBe(true)
    act(() => vi.advanceTimersByTime(1000))
    expect(cifras()).toHaveTextContent('03:09:23')
  })

  it('hacia atrás, o sin animación, salta directamente', () => {
    const { rerender } = render(<Reloj hora="03:09:23" anima={false} />)
    rerender(<Reloj hora="03:00:29" anima />)
    expect(cifras()).toHaveTextContent('03:00:29')
    rerender(<Reloj hora="03:09:23" anima={false} />)
    expect(cifras()).toHaveTextContent('03:09:23')
  })
})

describe('LineaTiempo', () => {
  it('se ve cuántos hitos quedan, pero no cuáles', () => {
    render(<LineaTiempo s={c01(2)} indice={1} directo alElegir={() => {}} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(7)
    expect(screen.getAllByRole('button')).toHaveLength(2)
    expect(screen.getAllByText('Pendiente')).toHaveLength(5)
    expect(screen.getByRole('button', { name: /^Escalada de privilegios/ })).toHaveAttribute('aria-current', 'step')
  })

  it('elegir el último es volver al directo', () => {
    const alElegir = vi.fn()
    render(<LineaTiempo s={c01(3)} indice={1} directo={false} alElegir={alElegir} />)
    const hitos = screen.getAllByRole('listitem').slice(0, 3).map((li) => li.querySelector('button')!)
    fireEvent.click(hitos[0])
    fireEvent.click(hitos[2])
    expect(alElegir.mock.calls).toEqual([[0], [null]])
  })

  it('a ciegas cada hito se distingue por sus equipos, no por un nombre que delate el caso', () => {
    render(<LineaTiempo s={ciegas()} indice={1} directo alElegir={() => {}} />)
    expect(screen.getByRole('button', { name: 'SCRANTON y NASHUA' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^SCRANTON → NASHUA/ })).toBeInTheDocument()
  })
})
