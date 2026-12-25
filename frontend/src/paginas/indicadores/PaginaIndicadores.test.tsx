import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'

import { miles } from '@/dominio/texto'
import { AMENAZAS } from '@/pruebas/amenazas'
import { renderizarRutas } from '@/pruebas/utilidades'

const json = (cuerpo: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(cuerpo), { status, headers: { 'content-type': 'application/json' } }))
/** Una API que solo contesta por los indicadores: lo demás se lee de la copia. */
const conIndicadores = (tabla: Record<string, unknown[]>) =>
  vi.stubGlobal('fetch', (url: string) => {
    const { pathname, searchParams } = new URL(url, 'http://portal')
    return pathname === '/api/indicators' ? json(tabla[searchParams.get('value')!] ?? []) : json({}, 503)
  })
const aviso = (mas: object = {}) => ({ value: '49.232.202.134:443', type: 'ip:port', family: 'Cobalt Strike', software_id: 'S0154', confidence: 75, first_seen: '2026-11-06T00:00:00Z', valid_until: '2026-12-23T00:00:00Z', expired: true, ...mas })

const campo = () => screen.findByRole('textbox', { name: '¿Alguien ha avisado de este valor?' })
const respuesta = async (titulo: string) => within((await screen.findByRole('heading', { name: titulo })).closest('section')!)

async function abrir(ruta = '/indicadores') {
  const usuario = userEvent.setup()
  const { enrutador } = renderizarRutas(ruta)
  return { usuario, caja: await campo(), donde: () => enrutador.state.location.search }
}

afterEach(() => vi.unstubAllGlobals())

describe('comprobar un indicador', () => {
  it('avisado y caducado: dice de qué es, hasta cuándo valía y quién lo usa', async () => {
    conIndicadores({ '49.232.202.134': [aviso(), aviso({ value: '49.232.202.134:80' })] })
    const { usuario, caja, donde } = await abrir()
    await usuario.type(caja, '49.232.202[[.]134')
    await usuario.click(screen.getByRole('button', { name: 'Comprobar' }))
    expect(donde()).toBe('?buscar=49.232.202.134')
    const r = await respuesta('Avisado, pero el aviso ha caducado')
    expect(r.getByText(/Valía hasta el 23 dic 2026/)).toHaveTextContent('Es de Cobalt Strike')
    expect(r.getByText(/Valía hasta/)).toHaveTextContent('en los puertos 443 y 80')
    expect(r.getAllByRole('link')).toHaveLength(5)
    // Nunca se enseña de forma que se pueda abrir sin querer.
    expect(r.getByText('49[.]232[.]202[.]134')).toBeInTheDocument()
  })

  it('de una URL que no está mira también la máquina', async () => {
    conIndicadores({ 'malo.example': [aviso({ value: 'malo.example', type: 'domain', valid_until: '2027-09-01T00:00:00Z', expired: false })] })
    await abrir('/indicadores?buscar=https%3A%2F%2Fmalo.example%2Fa.exe')
    const r = await respuesta('Avisado, y el aviso sigue valiendo')
    expect(r.getByText(/No está entero, pero sí malo\[\.\]example/)).toBeInTheDocument()
  })

  it('que no esté no quiere decir que sea de fiar', async () => {
    conIndicadores({})
    await abrir('/indicadores?buscar=8.8.8.8')
    expect((await respuesta('No está en la lista')).getByText(/No quiere decir que la dirección sea de fiar/)).toBeInTheDocument()
  })

  it('una dirección privada no se pregunta a nadie', async () => {
    const red = vi.fn(() => json({}, 503))
    vi.stubGlobal('fetch', red)
    await abrir('/indicadores?buscar=192.168.0.4')
    await respuesta('Es una dirección privada')
    expect(red.mock.calls.map((c) => String((c as unknown[])[0])).filter((u) => u.includes('/api/indicators'))).toEqual([])
  })

  it('sin la API lo dice y deja reintentar', async () => {
    await abrir('/indicadores?buscar=8.8.8.8')
    const r = await respuesta('Ahora no se puede comprobar')
    expect(r.getByText(/hace falta la API/)).toBeInTheDocument()
    expect(r.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument()
  })

  it('lo que no es un indicador se avisa junto al campo', async () => {
    const { usuario, caja } = await abrir()
    await usuario.type(caja, 'hola{Enter}')
    expect(screen.getByRole('alert')).toHaveTextContent('Eso no parece una dirección')
    expect(caja).toBeInvalid()
    expect(caja).toHaveAccessibleDescription(/no parece una dirección/)
  })
})

describe('cuánto duran', () => {
  it('la fecha se mueve y las cifras la siguen', async () => {
    await abrir()
    expect(screen.getByRole('heading', { name: 'En 47 días han caducado todas las direcciones y URL' })).toBeInTheDocument()
    const fecha = screen.getByRole('slider', { name: 'Fecha' })
    expect(fecha).toHaveAttribute('aria-valuetext', expect.stringMatching(/^\d+ \w+ 2026: [\d.]+ siguen valiendo$/))
    fireEvent.change(fecha, { target: { value: '0' } })
    // De los 135.737 de la lista, unos cuantos ya habían caducado el día que se descargó.
    const alDescargar = AMENAZAS.indicadores.tipos.reduce((n, t) => n + t.vivos[0], 0)
    await waitFor(() => expect(fecha).toHaveAttribute('aria-valuetext', `6 nov 2026: ${miles(alDescargar)} siguen valiendo`))
    fireEvent.change(fecha, { target: { value: fecha.getAttribute('max') } })
    await waitFor(() => expect(fecha).toHaveAttribute('aria-valuetext', expect.stringMatching(/2028: 0 siguen valiendo$/)))
  })

  it('dice que no ha salido ninguno y con cuántos se ha comparado', async () => {
    await abrir()
    const lamina = screen.getByRole('heading', { name: 'En nuestros eventos no ha salido ninguno' }).closest('section')!
    expect(within(lamina).getByText(/15\.555 hashes/)).toBeInTheDocument()
  })
})
