import { act, fireEvent, screen } from '@testing-library/react'
import { useState } from 'react'

import { ACTIVIDAD_DIA2, DIA2, hora } from '@/pruebas/escenarios'
import { renderizarConProveedores } from '@/pruebas/utilidades'

import { LineaTiempo } from './LineaTiempo'
import { marcas } from './marcas'
import { useReproductor } from './useReproductor'

const PARADAS = marcas(DIA2).map((m) => m.en)

function Prueba({ alFijar }: { alFijar?: (t: number) => void }) {
  const [momento, setMomento] = useState(DIA2.fin)
  const fijar = (t: number) => {
    setMomento(t)
    alFijar?.(t)
  }
  const reproductor = useReproductor({ inicio: DIA2.inicio, fin: DIA2.fin, momento, alMover: setMomento, alFijar: fijar, paradas: PARADAS })
  return <LineaTiempo escenario={DIA2} alertas={ACTIVIDAD_DIA2.alertas} momento={momento} alMover={setMomento} alFijar={fijar} reproductor={reproductor} principal />
}

const mando = () => screen.getByRole('slider', { name: 'Momento que se mira' })

describe('LineaTiempo', () => {
  it('las flechas saltan de un cambio al siguiente', () => {
    const alFijar = vi.fn()
    renderizarConProveedores(<Prueba alFijar={alFijar} />)
    expect(mando()).toHaveAttribute('aria-valuetext', '08:29:22')
    fireEvent.keyDown(mando(), { key: 'ArrowLeft' })
    fireEvent.keyDown(mando(), { key: 'ArrowLeft' })
    const [ultimo, anterior] = [alFijar.mock.calls[0][0], alFijar.mock.calls[1][0]]
    expect(anterior).toBeLessThan(ultimo)
    fireEvent.keyDown(mando(), { key: 'ArrowRight' })
    expect(alFijar.mock.calls[2][0]).toBe(ultimo)
  })

  it('cada marca lleva a su incidente', () => {
    renderizarConProveedores(<Prueba />)
    fireEvent.click(screen.getByRole('button', { name: /^Ir a las 07:58:07: / }))
    expect(mando()).toHaveAttribute('aria-valuetext', '07:58:07')
    // Las que aún no han pasado se distinguen de las que sí.
    expect(document.querySelectorAll('.marca-pasada')).toHaveLength(1)
  })

  it('reproduce desde el principio, se para en cada incidente y se detiene al moverlo a mano', () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    try {
      renderizarConProveedores(<Prueba />)
      fireEvent.click(screen.getByRole('button', { name: 'Reproducir' }))
      expect(mando()).toHaveAttribute('aria-valuetext', '07:50:50')
      act(() => void vi.advanceTimersByTime(5200))
      expect(Number(mando().getAttribute('value'))).toBe(PARADAS[0])
      act(() => void vi.advanceTimersByTime(2400))
      expect(Number(mando().getAttribute('value'))).toBeGreaterThan(PARADAS[0])
      fireEvent.change(mando(), { target: { value: String(hora('08:10:00')) } })
      expect(screen.getByRole('button', { name: 'Reproducir' })).toBeInTheDocument()
      act(() => void vi.advanceTimersByTime(1000))
      expect(mando()).toHaveAttribute('aria-valuetext', '08:10:00')
    } finally {
      vi.useRealTimers()
    }
  })

  it('cambia de velocidad', () => {
    renderizarConProveedores(<Prueba />)
    fireEvent.click(screen.getByRole('button', { name: 'Velocidad ×1. Cambiar' }))
    expect(screen.getByRole('button', { name: 'Velocidad ×2. Cambiar' })).toHaveTextContent('×2')
  })
})
