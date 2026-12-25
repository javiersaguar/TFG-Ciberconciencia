import { fireEvent, screen, within } from '@testing-library/react'

import { renderizarRutas } from '@/pruebas/utilidades'

/** En jsdom no hay consultas de medios: sin esto se pinta la lista del móvil. */
const enEscritorio = () =>
  vi.stubGlobal('matchMedia', (consulta: string) => ({ matches: consulta.includes('min-width'), addEventListener: () => {}, removeEventListener: () => {} }))

afterEach(() => vi.unstubAllGlobals())

const mando = () => screen.getByRole('slider', { name: 'Momento que se mira' })

describe('/grafo', () => {
  it('enseña cada pieza con lo que ha pasado por ella en el ataque', async () => {
    enEscritorio()
    renderizarRutas('/grafo')
    const dibujo = await screen.findByRole('region', { name: 'Flujo de datos' })
    expect(within(dibujo).getAllByRole('button', { name: /^(?!Alejar|Acercar|Ver todo)/ })).toHaveLength(15)
    expect(within(dibujo).getByRole('button', { name: /^Normalización/ })).toHaveTextContent('585.479')
    expect(within(dibujo).getByRole('button', { name: /^Correlación/ })).toHaveTextContent('6incidentes')
  })

  it('las cifras siguen al momento que se mira', async () => {
    enEscritorio()
    const { enrutador } = renderizarRutas('/grafo?t=07:58:10')
    const correlacion = await screen.findByRole('button', { name: /^Correlación/ })
    expect(correlacion).toHaveTextContent('1incidente')
    fireEvent.click(screen.getByRole('button', { name: 'Ir al final' }))
    expect(correlacion).toHaveTextContent('6incidentes')
    expect(new URLSearchParams(enrutador.state.location.search).get('t')).toBeNull()
    expect(mando()).toHaveAttribute('aria-valuetext', '08:29:22')
  })

  it('la ficha cuenta qué hace la pieza, lleva a los incidentes y a las piezas vecinas', async () => {
    enEscritorio()
    const { enrutador } = renderizarRutas('/grafo?caso=dia1')
    fireEvent.click(await screen.findByRole('button', { name: /^Correlación/ }))
    const ficha = await screen.findByRole('region', { name: 'Correlación' })
    expect(within(ficha).getAllByRole('link', { name: /^(Robo|Movimiento|Escalada)/ })).toHaveLength(4)
    expect(within(ficha).getAllByRole('link', { name: /^Movimiento lateral/ })[0]).toHaveAttribute('href', expect.stringMatching(/^\/incidentes\?.*id=07c1426c/))
    fireEvent.click(within(ficha).getByRole('button', { name: /^Grafo de ataque/ }))
    expect(new URLSearchParams(enrutador.state.location.search).get('pieza')).toBe('grafo')
    fireEvent.keyDown(await screen.findByRole('region', { name: 'Grafo de ataque' }), { key: 'Escape' })
    expect(screen.queryByRole('region', { name: 'Grafo de ataque' })).toBeNull()
    expect(new URLSearchParams(enrutador.state.location.search).get('caso')).toBe('dia1')
  })

  it('en el móvil las mismas piezas van en una lista', async () => {
    renderizarRutas('/grafo')
    fireEvent.click(await screen.findByRole('button', { name: /^Normalización/ }))
    const ficha = await screen.findByRole('region', { name: 'Normalización' })
    expect(ficha).toHaveTextContent('Rechazados1807 (0,3 %)')
    fireEvent.click(within(ficha).getByRole('button', { name: 'Volver a las piezas' }))
    expect(await screen.findByRole('button', { name: /^Portal/ })).toBeInTheDocument()
  })

  it('una pieza inventada en la URL no rompe la página', async () => {
    enEscritorio()
    renderizarRutas('/grafo?pieza=<script>')
    expect(await screen.findByRole('region', { name: 'Flujo de datos' })).toBeInTheDocument()
    expect(screen.queryByRole('complementary', { name: 'Pieza elegida' })).toBeNull()
  })
})
