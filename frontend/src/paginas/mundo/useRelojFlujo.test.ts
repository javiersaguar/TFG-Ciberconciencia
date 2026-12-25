import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { INICIO_MS } from './flujo'
import { useRelojFlujo } from './useRelojFlujo'

const CADA = 1350
const pasar = (ms: number) => act(() => vi.advanceTimersByTime(ms))

describe('el reloj del flujo', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('avanza, se para sin perder el sitio y sigue más deprisa', () => {
    const { result } = renderHook(() => useRelojFlujo(CADA, true))
    pasar(1000)
    expect(result.current.reloj.current).toBeGreaterThan(INICIO_MS + 900)
    act(() => result.current.alternar())
    const parado = result.current.reloj.current
    pasar(1000)
    expect(result.current.reloj.current).toBe(parado)
    act(() => result.current.cambiarVelocidad())
    act(() => result.current.cambiarVelocidad())
    expect(result.current.velocidad).toBe(4)
    act(() => result.current.alternar())
    pasar(1000)
    expect(result.current.reloj.current - parado).toBeGreaterThan(3500)
  })

  it('al reiniciar empieza de cero, sin alertas', () => {
    const { result } = renderHook(() => useRelojFlujo(CADA, true))
    pasar(500)
    act(() => result.current.reiniciar())
    expect(result.current.reloj.current).toBe(0)
    expect(result.current.tiempo).toBe(0)
  })

  it('se para mientras se mira otra cosa y al desmontar', () => {
    const { result, rerender, unmount } = renderHook(({ activo }) => useRelojFlujo(CADA, activo), { initialProps: { activo: true } })
    pasar(500)
    rerender({ activo: false })
    const parado = result.current.reloj.current
    pasar(2000)
    expect(result.current.reloj.current).toBe(parado)
    expect(result.current.enMarcha).toBe(false)
    rerender({ activo: true })
    pasar(500)
    expect(result.current.reloj.current).toBeGreaterThan(parado)
    const { reloj } = result.current
    unmount()
    const alSalir = reloj.current
    pasar(1000)
    expect(reloj.current).toBe(alSalir)
  })

  it('tras un rato sin fotogramas (la pestaña escondida) no da un salto', () => {
    const cuadros: FrameRequestCallback[] = []
    const pedir = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((f) => cuadros.push(f))
    const { result } = renderHook(() => useRelojFlujo(CADA, true))
    act(() => cuadros.shift()!(0))
    act(() => cuadros.shift()!(60_000))
    expect(result.current.reloj.current).toBe(INICIO_MS + 250)
    pedir.mockRestore()
  })
})
