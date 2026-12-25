import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { renderizarRutas } from '@/pruebas/utilidades'

const caja = () => screen.findByRole('textbox', { name: 'Pregunta' }, { timeout: 8000 })
const conversacion = () => screen.getByRole('log', { name: 'Conversación' })

beforeEach(() => {
  sessionStorage.clear()
  localStorage.clear()
})

describe('la página del Copiloto', () => {
  it('contesta con las citas numeradas y la lista de fuentes', async () => {
    const usuario = userEvent.setup()
    renderizarRutas('/copiloto')
    await usuario.type(await caja(), '¿Cómo llegó a NEWYORK?{Enter}')
    expect(await within(conversacion()).findByText('Salta a NEWYORK con una contraseña robada')).toBeInTheDocument()
    expect(within(conversacion()).getByRole('region', { name: 'Se deduce' })).toBeInTheDocument()
    expect(within(conversacion()).getByRole('link', { name: '[1]' })).toHaveAttribute('href', expect.stringMatching(/^\/incidentes\?/))
    await usuario.click(await within(conversacion()).findByText('5 fuentes'))
    expect(within(within(conversacion()).getByRole('list', { name: 'Fuentes' })).getAllByRole('listitem')).toHaveLength(5)
    expect(screen.getByText('Consulta y avisa. No ejecuta nada.')).toBeInTheDocument()
  }, 20_000)

  it('cada caso tiene su conversación', async () => {
    const usuario = userEvent.setup()
    const { enrutador } = renderizarRutas('/copiloto?caso=dia1')
    await usuario.type(await caja(), '¿Qué cuentas tiene?{Enter}')
    expect(await within(conversacion()).findByText(/Tiene la contraseña de pbeesly/)).toBeInTheDocument()
    await enrutador.navigate('/copiloto?caso=dia2')
    await waitFor(() => expect(screen.queryByText(/Tiene la contraseña de pbeesly/)).not.toBeInTheDocument())
    await enrutador.navigate('/copiloto?caso=dia1')
    expect(await screen.findByText(/Tiene la contraseña de pbeesly/)).toBeInTheDocument()
  }, 20_000)

  it('una señal descartada no vuelve a salir', async () => {
    const usuario = userEvent.setup()
    renderizarRutas('/copiloto')
    await caja()
    const [primera] = within(conversacion()).getAllByRole('article')
    const titulo = primera.getAttribute('aria-label')!
    await usuario.click(within(primera).getByRole('button', { name: 'Descartar' }))
    expect(screen.queryByRole('article', { name: titulo })).not.toBeInTheDocument()
    expect(JSON.parse(sessionStorage.getItem('tfg:copiloto:descartadas:dia2')!)).toHaveLength(1)
  }, 20_000)
})

describe('el panel del Copiloto', () => {
  it('se abre con Ctrl+I, cambia de caso y se cierra con Esc', async () => {
    const usuario = userEvent.setup()
    renderizarRutas('/proyecto')
    await screen.findByRole('heading', { level: 1 })
    await usuario.keyboard('{Control>}i{/Control}')
    const panel = await screen.findByRole('complementary', { name: 'Copiloto' })
    await within(panel).findByRole('textbox', { name: 'Pregunta' }, { timeout: 8000 })
    await usuario.click(within(panel).getByRole('radio', { name: 'Día 1' }))
    expect(await within(panel).findByText('El atacante ha tomado NASHUA y SCRANTON')).toBeInTheDocument()
    await usuario.keyboard('{Escape}')
    expect(screen.queryByRole('complementary', { name: 'Copiloto' })).not.toBeInTheDocument()
  }, 20_000)
})
