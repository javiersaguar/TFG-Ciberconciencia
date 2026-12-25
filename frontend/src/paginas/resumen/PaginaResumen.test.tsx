import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'

import resumen from '@/api/datos/resumen.json'
import { olvidar } from '@/estado/triaje'
import { renderizarRutas } from '@/pruebas/utilidades'

const json = (cuerpo: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(cuerpo), { status, headers: { 'content-type': 'application/json' } }))
/** La API solo contesta al resumen; lo demás sale de la copia. */
const conResumen = (cuerpo: unknown) => vi.stubGlobal('fetch', (url: string) => (String(url).includes('/api/stats/overview') ? json(cuerpo) : json({}, 503)))
const region = (nombre: string) => screen.findByRole('region', { name: nombre })

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
  olvidar()
})

describe('Resumen', () => {
  it('dice qué pasa, qué hacer y a dónde ir, con el ataque elegido', async () => {
    renderizarRutas('/')
    const portada = await region('El atacante controla el dominio')
    expect(portada).toHaveTextContent('aislar NEWYORK y cambiar la contraseña de kmalone')
    expect(within(portada).getByRole('link', { name: 'Ver la red' })).toHaveAttribute('href', '/conciencia')
    const embudo = await region('De los eventos a los equipos tomados')
    expect(within(embudo).getAllByRole('link').map((a) => a.textContent)).toEqual([
      '585.479 eventosen 38 min 32 s',
      '360 alertas51 son prueba de un incidente',
      '6 incidenteslo que hay que revisar',
      '3 equipos tomadosde 4 vigilados',
    ])
  })

  it('cambia de ataque sin perderlo al ir a otra página', async () => {
    renderizarRutas('/?caso=dia1')
    const portada = await region('El atacante ha tomado NASHUA y SCRANTON')
    expect(within(portada).getByRole('link', { name: 'Ver el plan' })).toHaveAttribute('href', '/respuesta?caso=dia1')
    const cola = await region('Por dónde empezar')
    expect(within(cola).getAllByRole('listitem')).toHaveLength(4)
    expect(within(cola).getByRole('link', { name: 'Ver los 4' })).toHaveAttribute('href', '/incidentes?caso=dia1')
  })

  it('la cola deja fuera lo que ya se ha revisado', async () => {
    const id = 'e29e7a29b586626ae6b4680ad11a5651'
    localStorage.setItem('tfg-triaje', JSON.stringify({ [id]: { estado: 'confirmado', nota: '', cuando: 1 } }))
    olvidar()
    renderizarRutas('/')
    const cola = await region('Por dónde empezar')
    await waitFor(() => expect(within(cola).getAllByRole('link')).toHaveLength(6))
    expect(within(cola).queryByText('Robo de credenciales en NEWYORK')).not.toBeInTheDocument()
    expect(cola).toHaveTextContent('Has revisado uno.')
  })

  it('las alertas por minuto se pueden leer en una tabla y suman lo que dice la leyenda', async () => {
    renderizarRutas('/')
    const alertas = await region('Alertas por minuto')
    const filas = within(within(alertas).getByRole('table')).getAllByRole('row').slice(1)
    const suma = filas.flatMap((f) => within(f).getAllByRole('cell')).reduce((s, c) => s + Number(c.textContent), 0)
    expect(suma).toBe(360)
    expect(within(alertas).getByRole('list', { name: 'Alertas de cada nivel' })).toHaveTextContent('Alta14540 %Media18451 %')
  })

  it('las tácticas llevan a sus alertas en la cronología', async () => {
    const usuario = userEvent.setup()
    const { enrutador } = renderizarRutas('/')
    const tacticas = await region('Qué intentaba en cada equipo')
    await usuario.click(within(tacticas).getByRole('link', { name: 'Robo de credenciales en NEWYORK: 6' }))
    expect(enrutador.state.location.pathname).toBe('/cronologia')
    expect(new URLSearchParams(enrutador.state.location.search).get('buscar')).toBe('Robo de credenciales')
    expect(await screen.findByText(/^6 alertas/)).toBeInTheDocument()
  })

  it('el conjunto sale de la API, y no mezcla alertas con eventos que no se guardaron', async () => {
    conResumen({ ...resumen, incidents: 71, datasets: 1, alerts: 8000, alerts_in_incidents: 2000, events: 1234567, by_severity: { 4: 1 }, by_pattern: { P1: 60, P3: 11 } })
    renderizarRutas('/')
    const todas = await region('En todas las capturas')
    expect(await within(todas).findByText('1.234.567')).toBeInTheDocument()
    expect(todas).toHaveTextContent('sin contar los de las pruebas de una sola técnica')
    expect(todas).toHaveTextContent('2000 son prueba de algún incidente, el 25,0 %')
    expect(within(todas).getByRole('link', { name: 'Ver los 71' })).toHaveAttribute('href', '/incidentes?caso=todas')
    const tipos = within(todas).getByRole('list', { name: 'Incidentes de cada tipo' })
    expect(within(tipos).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Robo de credenciales60', 'Escalada y persistencia11', 'Movimiento lateral0'])
  })

  it('una respuesta que no cumple el contrato es un error, y lo demás se sigue viendo', async () => {
    conResumen({ ...resumen, alerts: null })
    renderizarRutas('/')
    const todas = await region('En todas las capturas')
    expect(await within(todas).findByRole('alert')).toBeInTheDocument()
    expect(await region('Por dónde empezar')).toBeInTheDocument()
  })
})
