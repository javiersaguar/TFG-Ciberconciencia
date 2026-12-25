import { render } from '@testing-library/react'
import { useRef } from 'react'
import { vi } from 'vitest'

import { useReordenar } from './useReordenar'

function Lista({ orden }: { orden: string[] }) {
  const ref = useRef<HTMLOListElement>(null)
  useReordenar(ref, orden.join())
  return (
    <ol ref={ref}>
      {orden.map((id) => (
        <li key={id} data-fila={id}>
          {id}
        </li>
      ))}
    </ol>
  )
}

const animar = vi.fn()

beforeEach(() => {
  animar.mockClear()
  // jsdom no maqueta: cada fila mide 40 px y está donde le toca.
  vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) {
    return [...(this.parentElement?.children ?? [])].indexOf(this) * 40
  })
  Element.prototype.animate = function (this: Element, fotogramas) {
    animar(this.textContent, fotogramas)
    return {} as Animation
  }
  Element.prototype.getAnimations = () => []
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  // @ts-expect-error jsdom no los tiene: se quitan para dejarlo como estaba.
  delete Element.prototype.animate
  // @ts-expect-error Como el de arriba.
  delete Element.prototype.getAnimations
})

describe('una lista que cambia de orden', () => {
  it('cada fila sale de donde estaba; la nueva aparece y la que no se mueve no se toca', () => {
    const { rerender } = render(<Lista orden={['A', 'B', 'C']} />)
    expect(animar).not.toHaveBeenCalled()
    rerender(<Lista orden={['B', 'A', 'C', 'D']} />)
    expect(Object.fromEntries(animar.mock.calls.map(([quien, f]) => [quien, f[0]]))).toEqual({
      A: { transform: 'translateY(-40px)' },
      B: { transform: 'translateY(40px)' },
      D: { opacity: 0 },
    })
  })

  it('con movimiento reducido no se desliza nada', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }))
    const { rerender } = render(<Lista orden={['A', 'B']} />)
    rerender(<Lista orden={['B', 'A']} />)
    expect(animar).not.toHaveBeenCalled()
  })
})
