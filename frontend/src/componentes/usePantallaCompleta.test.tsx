import { fireEvent, render, screen } from '@testing-library/react'

import { usePantallaCompleta } from './usePantallaCompleta'

function Lienzo() {
  const { ampliada, alternar } = usePantallaCompleta()
  return (
    <button type="button" onClick={alternar}>
      {ampliada ? 'Salir' : 'Ampliar'}
    </button>
  )
}

it('quita el marco de la página y Esc lo devuelve, aunque el navegador no tenga pantalla completa', () => {
  render(<Lienzo />)
  fireEvent.click(screen.getByRole('button', { name: 'Ampliar' }))
  expect(document.documentElement).toHaveAttribute('data-ampliada')
  fireEvent.keyDown(document.body, { key: 'Escape' })
  expect(screen.getByRole('button', { name: 'Ampliar' })).toBeInTheDocument()
  expect(document.documentElement).not.toHaveAttribute('data-ampliada')
})
