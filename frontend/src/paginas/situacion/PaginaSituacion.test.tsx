import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import resumen from '@/api/datos/resumen.json'
import { renderizarRutas } from '@/pruebas/utilidades'

const json = (cuerpo: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(cuerpo), { status, headers: { 'content-type': 'application/json' } }))
const region = (nombre: string) => screen.findByRole('region', { name: nombre })

describe('Situación: indicadores de toda la detección', () => {
  it('salen de la API, no de la copia ni de las cifras de octubre', async () => {
    const pedidos: string[] = []
    vi.stubGlobal('fetch', (url: string) => {
      pedidos.push(new URL(url, 'http://x').pathname)
      return json({ ...resumen, incidents: 71, datasets: 1, alerts: 8000, alerts_in_incidents: 2000, events: 1234567, by_severity: { 4: 1 }, by_pattern: { P1: 60, P3: 11 } })
    })
    renderizarRutas('/')
    const incidentes = await region('Incidentes')
    expect(await within(incidentes).findByText('71')).toBeInTheDocument()
    expect(incidentes).toHaveTextContent('en 1 captura')
    expect(within(incidentes).getByRole('link', { name: 'Incidentes' })).toHaveAttribute('href', '/incidentes')
    expect(await region('Alertas')).toHaveTextContent('2.000 son evidencia de algún incidente (25,0 %)')
    expect(await within(await region('Eventos guardados')).findByText('1.234.567')).toBeInTheDocument()
    expect(await region('Severidad alta o crítica')).toHaveTextContent('1 de 71')
    expect(await region('Por patrón')).toHaveTextContent('P1 60, P2 0, P3 11')
    expect(screen.getByText('Datos de la API')).toBeInTheDocument()
    expect(screen.queryByText('Datos simulados · sin backend')).not.toBeInTheDocument()
    expect(pedidos).toEqual(['/api/stats/overview'])
  })

  it('sin la API enseña la copia, lo dice y permite volver a probar', async () => {
    vi.stubGlobal('fetch', () => json({ detail: 'ClickHouse no está disponible' }, 503))
    renderizarRutas('/')
    expect(await within(await region('Incidentes')).findByText('69')).toBeInTheDocument()
    expect(await within(await region('Alertas')).findByText('6.927')).toBeInTheDocument()
    expect(await region('Severidad alta o crítica')).toHaveTextContent('63 de 69')
    expect(await region('Con grafo de ataque')).toHaveTextContent('10 de 69')
    expect(screen.getByText(/API no disponible · copia del \d{4}-\d{2}-\d{2}/)).toBeInTheDocument()
    vi.stubGlobal('fetch', () => json({ ...resumen, incidents: 70 }))
    await userEvent.click(screen.getByRole('button', { name: 'Probar la API' }))
    expect(await within(await region('Incidentes')).findByText('70')).toBeInTheDocument()
  })

  it('avisa de que alertas y eventos no cubren lo mismo', async () => {
    renderizarRutas('/')
    expect(within(await region('Eventos guardados')).getByRole('button', { name: /no se pueden dividir las alertas entre los eventos/ })).toBeInTheDocument()
  })

  it('una respuesta que no cumple el contrato es un error, y APT29 day1 se sigue viendo', async () => {
    vi.stubGlobal('fetch', () => json({ ...resumen, alerts: null }))
    renderizarRutas('/')
    expect(await screen.findByRole('alert')).toHaveTextContent('alerts')
    expect(await region('Reparto por severidad')).toBeInTheDocument()
  })
})

describe('Situación: APT29 day1', () => {
  it('actividad por minuto (28 minutos), severidad real, tácticas por host y campañas de day1 con enlace', async () => {
    renderizarRutas('/')
    const actividad = await screen.findByRole('region', { name: 'Actividad de APT29 day1 por minuto' })
    // tabla accesible: cabecera + un minuto por fila, de 02:56 a 03:23
    expect(within(actividad).getAllByRole('row', { hidden: true })).toHaveLength(29)
    const severidad = screen.getByRole('region', { name: 'Reparto por severidad' })
    for (const n of ['263', '413', '55', '10']) expect(within(severidad).getByText(n)).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Tácticas por host' })).getByText('(sin táctica)')).toBeInTheDocument()
    const campanas = screen.getByRole('region', { name: 'Campañas de APT29 day1 · octubre' })
    expect(within(campanas).getByRole('link', { name: 'SCRANTON → NASHUA' })).toHaveAttribute('href', '/incidentes?id=p2-scranton-nashua')
    expect(within(campanas).getAllByRole('row')).toHaveLength(5)
  })

  it('el avance del proyecto vive en /proyecto, no en la portada', async () => {
    renderizarRutas('/proyecto')
    expect(await screen.findByText('Pilar A — detección multi-etapa (CEP)')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: /Estado del pipeline/ })).toBeInTheDocument()
  })
})
