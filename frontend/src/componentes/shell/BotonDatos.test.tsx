import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'

import resumen from '@/api/datos/resumen.json'
import { renderizarRutas } from '@/pruebas/utilidades'

const json = (cuerpo: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(cuerpo), { status, headers: { 'content-type': 'application/json' } }))

afterEach(() => vi.unstubAllGlobals())

describe('de dónde salen los datos', () => {
  it('sin la API dice que es una copia, con su fecha, y deja volver a probar', async () => {
    const usuario = userEvent.setup()
    vi.stubGlobal('fetch', () => json({ detail: 'ClickHouse no está disponible' }, 503))
    renderizarRutas('/')
    await usuario.click(await screen.findByRole('button', { name: 'Copia guardada' }))
    const ficha = await screen.findByRole('dialog')
    expect(ficha).toHaveTextContent(/Se usa la copia que viaja con el portal, del \d/)
    vi.stubGlobal('fetch', (url: string) => (String(url).includes('/api/stats/overview') ? json({ ...resumen, incidents: 70 }) : json({}, 503)))
    await usuario.click(within(ficha).getByRole('button', { name: 'Probar la API' }))
    expect(await screen.findByRole('link', { name: 'Ver los 70' })).toBeInTheDocument()
  })

  it('lo inventado se dice a la vista', async () => {
    const usuario = userEvent.setup()
    renderizarRutas('/conciencia?caso=helios')
    await usuario.click(await screen.findByRole('button', { name: 'Ejemplo' }))
    expect(await screen.findByRole('dialog')).toHaveTextContent('Helios es una organización inventada')
  })
})
