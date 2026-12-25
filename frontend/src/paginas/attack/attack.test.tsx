import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { renderizarRutas } from '@/pruebas/utilidades'

const matriz = () => screen.findByRole('region', { name: 'Matriz por táctica' }, { timeout: 8000 })
const ficha = () => screen.findByRole('complementary', { name: 'Ficha de la técnica' })

/** jsdom no tiene `matchMedia`: se dice que la pantalla es ancha para ver la matriz por columnas. */
const pantallaAncha = () => vi.stubGlobal('matchMedia', (consulta: string) => ({ matches: consulta.includes('min-width'), addEventListener: () => {}, removeEventListener: () => {} }))

describe('la matriz ATT&CK', () => {
  it('enseña las 15 tácticas en el orden de ATT&CK y abre la ficha de una técnica', async () => {
    pantallaAncha()
    const usuario = userEvent.setup()
    const { enrutador } = renderizarRutas('/attack')
    const columnas = within(await matriz()).getAllByRole('region')
    expect(columnas).toHaveLength(15)
    expect(columnas[0]).toHaveAccessibleName('Reconocimiento')
    expect(within(screen.getByRole('navigation', { name: 'Ir a una táctica' })).getByRole('button', { name: 'Robo de credenciales: 7 de 17 técnicas vistas' })).toBeInTheDocument()

    const credenciales = within(await matriz()).getByRole('region', { name: 'Robo de credenciales' })
    await usuario.click(within(credenciales).getByRole('button', { name: /^OS Credential Dumping, T1003\. Vista en las capturas: 117 reglas, 412 alertas/ }))
    expect(await ficha()).toHaveTextContent('Se ha visto en 44 de las 128 capturas')
    expect(within(await ficha()).getByRole('link', { name: 'Ver sus alertas' })).toHaveAttribute('href', '/alertas?buscar=T1003&caso=todas')
    expect(within(await ficha()).getByRole('link', { name: /MITRE/ })).toHaveAttribute('rel', 'noopener noreferrer')
    await usuario.click(within(await ficha()).getByRole('button', { name: /LSASS Memory/ }))
    expect(enrutador.state.location.search).toBe('?tecnica=T1003.001')
    await usuario.keyboard('{Escape}')
    expect(screen.queryByRole('complementary', { name: 'Ficha de la técnica' })).not.toBeInTheDocument()
  }, 20_000)

  it('filtra por estado y por texto, y lo que no encuentra lo dice', async () => {
    pantallaAncha()
    const usuario = userEvent.setup()
    renderizarRutas('/attack')
    await matriz()
    await usuario.click(screen.getByRole('radio', { name: /Sin regla/ }))
    expect(within(await matriz()).queryByRole('button', { name: /OS Credential Dumping/ })).not.toBeInTheDocument()
    await usuario.type(screen.getByRole('searchbox', { name: 'Buscar técnicas' }), 'lsass')
    expect(screen.getByText('Ninguna técnica coincide')).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Quitar filtros' }))
    expect(within(await matriz()).getAllByRole('button', { name: /OS Credential Dumping/ }).length).toBeGreaterThan(0)
  }, 20_000)

  it('dice qué grupos usan la técnica y lleva a verlos', async () => {
    renderizarRutas('/attack?tecnica=T1003.001')
    const enlace = await within(await ficha()).findByRole('link', { name: /^\d+ de los \d+ grupos de ATT&CK$/ }, { timeout: 8000 })
    expect(enlace).toHaveAttribute('href', '/inteligencia?tecnica=T1003.001')
    expect(within(await ficha()).getByRole('link', { name: /^La cuentan? / }).getAttribute('href')).toBe('/informes?buscar=T1003')
  }, 20_000)

  it('con un ataque elegido, solo cuentan sus alertas', async () => {
    renderizarRutas('/attack?caso=dia2&tecnica=T1003.001')
    expect(await screen.findByText(/^Se ha visto en APT29, día 2, de 0/, {}, { timeout: 8000 })).toBeInTheDocument()
    expect(within(await ficha()).getByRole('heading', { name: 'Dónde' })).toBeInTheDocument()
    expect(within(await ficha()).getByRole('link', { name: 'Ver sus alertas' })).toHaveAttribute('href', '/alertas?caso=dia2&buscar=T1003.001')
  }, 20_000)
})
