import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { renderizarRutas } from '@/pruebas/utilidades'

const titulo = (nombre: RegExp) => screen.findByRole('heading', { level: 2, name: nombre })

afterEach(() => vi.unstubAllGlobals())

describe('observabilidad', () => {
  it('empieza por la salud: nada se pierde y se dice de cuándo es la medida', async () => {
    renderizarRutas('/observabilidad')
    await titulo(/Ningún registro se pierde/)
    const cargas = screen.getByRole('region', { name: 'Registros de cada carga' })
    expect(within(cargas).getAllByRole('row')).toHaveLength(11)
    expect(within(cargas).getByRole('row', { name: /APT29, día 2/ })).toHaveTextContent('587.286')
    expect(screen.getByRole('region', { name: 'Lo que hace la máquina' })).toHaveTextContent(/17 de diciembre de 2026, de 16:0\d a 16:50/)
  })

  it('los cuadros se cambian desde el segundo submenú y cada uno tiene su dirección', async () => {
    const { enrutador } = renderizarRutas('/observabilidad')
    await titulo(/Ningún registro/)
    await userEvent.click(screen.getByRole('radio', { name: 'Detección' }))
    await titulo(/300 reglas han saltado 6927 veces/)
    expect(enrutador.state.location.search).toBe('?cuadro=tfg-security-overview')
    await userEvent.click(screen.getByRole('radio', { name: 'Salud' }))
    await titulo(/Ningún registro/)
    expect(enrutador.state.location.search).toBe('')
  })

  it('cada regla lleva a sus alertas y se pueden ver las veinticinco', async () => {
    renderizarRutas('/observabilidad?cuadro=tfg-security-overview')
    const reglas = await screen.findByRole('region', { name: 'Las reglas que más saltan' })
    expect(within(reglas).getAllByRole('row')).toHaveLength(11)
    expect(within(reglas).getAllByRole('link')[0]).toHaveAttribute('href', expect.stringMatching(/^\/alertas\?caso=todas&buscar=Relevant%20Anti-Virus/))
    await userEvent.click(within(reglas).getByRole('button', { name: 'Ver las 25' }))
    expect(within(reglas).getAllByRole('row')).toHaveLength(26)
  })

  it('busca y filtra capturas, y avisa si no hay ninguna', async () => {
    renderizarRutas('/observabilidad?cuadro=tfg-data-quality')
    const capturas = await screen.findByRole('region', { name: 'Capturas' })
    expect(capturas).toHaveTextContent('245')
    await userEvent.type(within(capturas).getByRole('searchbox', { name: 'Buscar una captura' }), 'purplesharp')
    expect(await within(capturas).findByRole('row', { name: /PurpleSharp Active Directory/ })).toHaveTextContent('sin guardar')
    await userEvent.type(within(capturas).getByRole('searchbox', { name: 'Buscar una captura' }), ' nada')
    expect(await within(capturas).findByText('Ninguna captura coincide.')).toBeInTheDocument()
  })

  it('las conexiones siguen el ataque elegido', async () => {
    renderizarRutas('/observabilidad?cuadro=tfg-lateral-movement&caso=dia1')
    await titulo(/de las 39 conexiones entre equipos/)
    const origen = screen.getByRole('list', { name: 'Origen' })
    expect(within(origen).getAllByRole('button').length).toBeGreaterThan(1)
    expect(screen.getByRole('link', { name: 'cronología' })).toHaveAttribute('href', '/cronologia?caso=dia1')
  })
})
