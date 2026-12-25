import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { renderizarRutas } from '@/pruebas/utilidades'

const mundo = () => screen.findByRole('region', { name: 'El mundo' }, { timeout: 8000 })
const panel = (nombre = 'Alertas del flujo') => screen.getByRole('complementary', { name: nombre })
const alertas = () => within(panel()).getByRole('list', { name: 'Últimas alertas' })

async function abrir(ruta = '/mapa') {
  const usuario = userEvent.setup()
  const { enrutador } = renderizarRutas(ruta)
  return { usuario, enrutador, lienzo: await mundo() }
}

afterEach(() => localStorage.clear())

describe('el flujo de alertas', () => {
  it('se para, sigue y vuelve a empezar', async () => {
    const { usuario, lienzo } = await abrir()
    expect(within(lienzo).getByText(/^\d+ alertas en el último minuto$/)).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Pausar' }))
    const parado = alertas().textContent
    expect(screen.getByRole('button', { name: 'Reanudar' })).toBeInTheDocument()
    await new Promise((seguir) => setTimeout(seguir, 120))
    expect(alertas().textContent).toBe(parado)

    await usuario.click(screen.getByRole('button', { name: 'Reiniciar' }))
    expect(within(lienzo).getByText('1 alerta en el último minuto')).toBeInTheDocument()
    expect(within(alertas()).getAllByRole('listitem')).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Reanudar' })).toBeInTheDocument()
  }, 15_000)

  it('una alerta abre su ficha, se dibuja sola en el mapa y Escape la suelta', async () => {
    const { usuario, lienzo } = await abrir()
    await usuario.click(screen.getByRole('button', { name: 'Pausar' }))
    const primera = within(alertas()).getAllByRole('button')[0]
    const titulo = primera.querySelector('[title]')!.textContent!
    await usuario.click(primera)
    expect(within(panel()).getByRole('heading', { name: titulo })).toBeInTheDocument()
    for (const dato of ['Hora', 'Sensor', 'Categoría']) expect(within(panel()).getByText(dato)).toBeInTheDocument()
    expect(within(lienzo).getByRole('button', { name: new RegExp(`^${titulo}, de `) })).toHaveAttribute('aria-pressed', 'true')
    await usuario.keyboard('{Escape}')
    await waitFor(() => expect(alertas()).toBeInTheDocument())
  }, 15_000)

  it('se filtra por gravedad y país, y si no queda nada lo dice y deja quitar los filtros', async () => {
    const { usuario, enrutador, lienzo } = await abrir()
    await usuario.click(screen.getByRole('button', { name: 'Pausar' }))
    await usuario.selectOptions(within(panel()).getByRole('combobox', { name: 'Gravedad' }), 'critical')
    expect(enrutador.state.location.search).toBe('?nivel=critical')
    expect(within(lienzo).getByText(/alertas? críticas? en el último minuto/)).toBeInTheDocument()
    expect(within(alertas()).queryByText('Baja')).not.toBeInTheDocument()

    // Toronto solo aparece en alertas informativas
    await usuario.selectOptions(within(panel()).getByRole('combobox', { name: 'País' }), 'CAN')
    expect(within(lienzo).getByText('Nada coincide con los filtros.')).toBeInTheDocument()
    await usuario.click(within(panel()).getByRole('button', { name: 'Quitar filtros' }))
    expect(enrutador.state.location.search).toBe('')
    expect(within(alertas()).getAllByRole('listitem').length).toBeGreaterThan(20)
  }, 15_000)

  it('un filtro inventado en la dirección no cuenta', async () => {
    await abrir('/mapa?nivel=<script>&pais=Narnia')
    expect(within(panel()).getByRole('combobox', { name: 'Gravedad' })).toHaveValue('todos')
    expect(within(panel()).getByRole('combobox', { name: 'País' })).toHaveValue('')
  }, 15_000)

  it('sin gráfica no se ofrece el globo, aunque lo pida el enlace', async () => {
    const { lienzo } = await abrir('/mapa?vista=3d')
    expect(within(lienzo).getByRole('group', { name: /^El flujo de alertas/ })).toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: 'Globo' })).not.toBeInTheDocument()
  }, 15_000)
})

describe('un ataque', () => {
  it('cuenta lo que ha cruzado la frontera, y cada conexión lleva a la red por dentro', async () => {
    const { usuario, enrutador, lienzo } = await abrir('/mapa?ver=ataque&t=90')
    // el segundo se usa una vez: el reloj de la simulación es de todo el portal
    expect(enrutador.state.location.search).toBe('?ver=ataque')
    expect(within(lienzo).getByRole('status')).toHaveTextContent('Propiedad intelectual de I+D robada')
    const conexiones = within(panel('Conexiones del ataque')).getByRole('list', { name: 'Conexiones con el exterior' })
    expect(within(conexiones).getAllByRole('button').map((b) => b.textContent)).toEqual([
      expect.stringContaining('Hacia Ashburn (Virginia)'),
      expect.stringContaining('Hacia Fráncfort'),
      expect.stringContaining('Desde Ámsterdam'),
    ])
    await usuario.click(within(conexiones).getByRole('button', { name: /^Correo de phishing/ }))
    expect(within(panel('Conexiones del ataque')).getByRole('link', { name: 'Ver este paso en la red' })).toHaveAttribute('href', '/conciencia?caso=helios&t=2&equipo=pc-mkt')
    await usuario.click(within(panel('Conexiones del ataque')).getByRole('button', { name: 'Volver' }))
    expect(screen.getByRole('button', { name: 'Reanudar' })).toBeInTheDocument()
  }, 15_000)

  it('sin empezar invita a simularlo, y al volver al flujo la alerta elegida sigue ahí', async () => {
    const { usuario, lienzo } = await abrir()
    await usuario.click(screen.getByRole('button', { name: 'Pausar' }))
    await usuario.click(within(alertas()).getAllByRole('button')[0])
    const elegida = within(panel()).getByRole('heading').textContent!
    await usuario.click(screen.getByRole('radio', { name: 'Un ataque' }))
    expect(within(lienzo).getByRole('status')).toHaveTextContent('Nada ha cruzado la frontera')
    expect(screen.getByRole('button', { name: 'Simular ciberataque' })).toBeInTheDocument()
    await usuario.click(screen.getByRole('radio', { name: 'Flujo de alertas' }))
    expect(within(panel()).getByRole('heading', { name: elegida })).toBeInTheDocument()
  }, 15_000)
})
