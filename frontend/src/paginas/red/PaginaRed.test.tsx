import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { renderizarRutas } from '@/pruebas/utilidades'

const red = (nombre: string | RegExp) => screen.findByRole('region', { name: nombre }, { timeout: 8000 })
const panel = () => screen.getByRole('complementary', { name: 'Qué pasa en la red' })
/** El equipo en la red: se busca allí porque en el panel se repite su nombre. */
const equipo = (lugar: HTMLElement, nombre: string) => within(lugar).getByRole('button', { name: new RegExp(`^${nombre}`) })

afterEach(() => localStorage.clear())

describe('un ataque real', () => {
  it('dice lo que tiene el atacante, a dónde puede llegar y qué hacer', async () => {
    renderizarRutas('/conciencia?t=08:05:52')
    const lienzo = await red('La red de APT29, día 2')
    expect(within(lienzo).getByRole('status')).toHaveTextContent('El atacante ha tomado el controlador de dominio y UTICA')
    expect(equipo(lienzo, 'NEWYORK')).toHaveAccessibleName(/, tomado/)
    expect(equipo(lienzo, 'SCRANTON')).toHaveAccessibleName(/, puede llegar/)
    expect(within(lienzo).getAllByRole('listitem').map((li) => li.textContent).join(' ')).toMatch(/UTICA.*NEWYORK/)
    expect(panel()).toHaveTextContent('Aislar NEWYORK')
    // Sin gráfica no se ofrece el 3D, aunque lo pida el enlace.
    expect(screen.queryByRole('radio', { name: '3D' })).not.toBeInTheDocument()
  }, 15_000)

  it('las medidas se prueban sobre la red y enseñan lo que se habría evitado', async () => {
    const usuario = userEvent.setup()
    const { enrutador } = renderizarRutas('/conciencia?t=08:04:25&vista=3d')
    const lienzo = await red('La red de APT29, día 2')
    await usuario.click(within(panel()).getByRole('radio', { name: 'Medidas' }))
    expect(within(panel()).getByRole('checkbox', { name: /^UTICA/ })).toBeChecked()
    expect(equipo(lienzo, 'NEWYORK')).toHaveAccessibleName(/, a salvo/)
    expect(within(panel()).getByRole('heading', { name: 'Si se hubiera hecho a las 08:04:25' })).toBeInTheDocument()
    expect(within(panel()).getByText('Evitado')).toBeInTheDocument()
    expect(within(panel()).getByText('Habría pasado igual')).toBeInTheDocument()

    await usuario.click(within(panel()).getByRole('radio', { name: 'Ninguna' }))
    expect(enrutador.state.location.search).toContain('medidas=ninguna')
    expect(equipo(lienzo, 'NEWYORK')).toHaveAccessibleName(/, puede llegar/)
    expect(within(panel()).queryByText('Evitado')).not.toBeInTheDocument()
  }, 15_000)

  it('la historia lleva la red al momento que se pulsa', async () => {
    const usuario = userEvent.setup()
    const { enrutador } = renderizarRutas('/conciencia?caso=dia1&ver=historia')
    const lienzo = await red('La red de APT29, día 1')
    await usuario.click(within(panel()).getByRole('button', { name: /^Una sesión remota abre la memoria de LSASS/ }))
    expect(enrutador.state.location.search).toContain('t=03%3A09%3A29')
    expect(equipo(lienzo, 'SCRANTON')).toHaveAccessibleName(/, tomado/)
    expect(within(lienzo).queryByRole('button', { name: /^NASHUA, tomado/ })).not.toBeInTheDocument()
  }, 15_000)

  it('un equipo abre su ficha y Escape la cierra', async () => {
    const usuario = userEvent.setup()
    renderizarRutas('/conciencia?t=08:05:52')
    const lienzo = await red('La red de APT29, día 2')
    await usuario.click(equipo(lienzo, 'NEWYORK'))
    expect(within(panel()).getByRole('heading', { name: 'NEWYORK' })).toBeInTheDocument()
    expect(within(panel()).getByRole('button', { name: 'Volver' })).toBeInTheDocument()
    await usuario.keyboard('{Escape}')
    await waitFor(() => expect(within(panel()).queryByRole('heading', { name: 'NEWYORK' })).not.toBeInTheDocument())
  }, 15_000)
})

describe('la simulación de Helios', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] }))
  afterEach(() => vi.useRealTimers())
  const avanzar = (segundos: number) => act(() => vi.advanceTimersByTime(segundos * 1000))
  const abrir = async (ruta = '/conciencia?caso=helios') => {
    const usuario = userEvent.setup()
    const { enrutador } = renderizarRutas(ruta)
    return { usuario, enrutador, lienzo: await red('La red de Helios Farmacéutica') }
  }
  const titular = (lienzo: HTMLElement) => within(lienzo).getByRole('status')

  it('en calma: nada tomado y nada que hacer todavía', async () => {
    const { lienzo } = await abrir()
    expect(titular(lienzo)).toHaveTextContent('Helios Farmacéutica está en calma')
    expect(within(lienzo).queryByRole('button', { name: /, tomado/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Simular ciberataque' })).toBeInTheDocument()
  }, 15_000)

  it('el ataque avanza y aislar el equipo tomado lo contiene', async () => {
    const { usuario, lienzo } = await abrir()
    await usuario.click(screen.getByRole('button', { name: 'Simular ciberataque' }))
    avanzar(30)
    expect(equipo(lienzo, 'PC-MKT-07')).toHaveAccessibleName(/, tomado/)
    expect(panel()).toHaveTextContent('Marketing')

    await usuario.click(within(panel()).getByRole('radio', { name: 'Medidas' }))
    const medidas = within(within(panel()).getByRole('group', { name: 'Medidas recomendadas' })).getAllByRole('listitem')
    expect(medidas.length).toBeGreaterThan(2)
    expect(medidas[0]).toHaveTextContent(/^Urgencia inmediata/)
    await usuario.click(within(panel()).getByRole('button', { name: /Aplicar.*Aislar PC-MKT-07 de la red/ }))
    expect(within(panel()).getByRole('list', { name: 'Medidas aplicadas' })).toHaveTextContent('Aislar PC-MKT-07 de la red')
    expect(equipo(lienzo, 'PC-MKT-07')).toHaveAccessibleName(/aislado/i)

    await usuario.click(screen.getByRole('button', { name: /^Velocidad ×1/ }))
    await usuario.click(screen.getByRole('button', { name: /^Velocidad ×2/ }))
    avanzar(30)
    expect(titular(lienzo)).toHaveTextContent('Ataque contenido')
    expect(equipo(lienzo, 'DC01')).not.toHaveAccessibleName(/, tomado/)

    await usuario.click(within(panel()).getByRole('radio', { name: 'Historia' }))
    expect(within(panel()).getAllByText('Impedido: PC-MKT-07 está aislado').length).toBeGreaterThan(0)
    expect(within(panel()).getByText(/pasos más que ya no pudo dar$/)).toBeInTheDocument()
  }, 20_000)

  it('sin respuesta, el atacante consigue sus objetivos', async () => {
    const { usuario, lienzo } = await abrir('/conciencia?caso=helios&t=100')
    await usuario.click(screen.getByRole('button', { name: 'Reanudar' }))
    avanzar(25)
    expect(titular(lienzo)).toHaveTextContent(/^El atacante ha conseguido \d objetivos/)
  }, 15_000)

  it('un segundo en el enlace la abre parada ahí, y se quita de la dirección', async () => {
    const { usuario, enrutador, lienzo } = await abrir('/conciencia?caso=helios&t=62')
    expect(equipo(lienzo, 'DC01')).toHaveAccessibleName(/, tomado/)
    expect(screen.getByRole('button', { name: 'Reanudar' })).toBeInTheDocument()
    expect(enrutador.state.location.search).toBe('?caso=helios')
    await usuario.click(within(panel()).getByRole('radio', { name: 'Medidas' }))
    expect(within(panel()).getByRole('heading', { name: /Restablecer krbtgt dos veces/ })).toBeInTheDocument()
  }, 15_000)

  it('solo ofrece los niveles en los que decide una persona, y uno pide confirmar cada medida', async () => {
    const { usuario } = await abrir('/conciencia?caso=helios&t=30&ver=medidas')
    const nivel = within(panel()).getByRole('radiogroup', { name: 'Nivel de autonomía' })
    expect(within(nivel).getAllByRole('radio').map((r) => r.textContent)).toEqual(['Recomienda', 'Pide aprobación'])
    await usuario.click(within(nivel).getByRole('radio', { name: 'Pide aprobación' }))
    await usuario.click(within(panel()).getAllByRole('button', { name: /^Aplicar/ })[0])
    const dialogo = await screen.findByRole('dialog', { name: '¿Aplicar en la simulación?' })
    expect(screen.queryByRole('list', { name: 'Medidas aplicadas' })).not.toBeInTheDocument()
    await usuario.click(within(dialogo).getByRole('button', { name: 'Aplicar' }))
    expect(within(panel()).getByRole('list', { name: 'Medidas aplicadas' })).toBeInTheDocument()
  }, 15_000)

  it('enlaza al plan completo de ese momento', async () => {
    await abrir('/conciencia?caso=helios&t=30')
    expect(within(panel()).getByRole('link', { name: /Plan completo de este momento/ })).toHaveAttribute('href', '/respuesta?caso=helios&t=30')
  }, 15_000)
})
