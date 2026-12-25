import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { APARTADOS } from '@/componentes/shell/navegacion'
import { renderizarRutas } from '@/pruebas/utilidades'

import { calendario, CERRADAS, cuanto, diasHasta, EN_CURSO, ENTREGAS } from './fases'

describe('las fases', () => {
  it('el calendario va de julio a junio y no pierde ningún hito', () => {
    const meses = calendario()
    expect(meses.map((m) => m.clave)).toEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06'])
    expect(meses.flatMap((m) => m.hitos)).toHaveLength(CERRADAS.length + ENTREGAS.length)
  })

  it('cuenta los días que faltan', () => {
    expect(diasHasta('2027-02-05', '2026-12-24')).toBe(43)
    expect([cuanto(0), cuanto(1), cuanto(43), cuanto(-3)]).toEqual(['hoy', 'mañana', 'dentro de 43 días', 'hace 3 días'])
  })

  it('cada enlace lleva a una pantalla que existe', () => {
    const rutas = APARTADOS.map((a) => a.ruta)
    for (const f of [...CERRADAS, ...EN_CURSO]) if (f.ver) expect(rutas, f.titulo).toContain(f.ver.a)
  })
})

describe('página del proyecto', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-24T10:00:00Z') }))
  afterEach(() => vi.useRealTimers())

  it('dice cuántas fases están cerradas y cuándo es la próxima entrega', async () => {
    renderizarRutas('/proyecto')
    expect(await screen.findByRole('heading', { level: 2, name: 'Siete de las diez fases están cerradas' })).toBeInTheDocument()
    expect(screen.getByText(/La próxima entrega es dentro de 43 días: MVP\./)).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Evaluación' })).toHaveTextContent('Cuánto tarda cada alerta con el ataque a su velocidad real')
    expect(within(screen.getByRole('region', { name: 'Cerradas' })).getAllByRole('listitem')).toHaveLength(7)
  })

  it('reconoce de quién son los datos, con la frase que pide MITRE', async () => {
    renderizarRutas('/proyecto')
    const datos = await screen.findByRole('region', { name: 'De quién son los datos' })
    expect(datos).toHaveTextContent('© 2026 The MITRE Corporation. This work is reproduced and distributed with the permission of The MITRE Corporation.')
    for (const enlace of within(datos).getAllByRole('link')) expect(enlace).toHaveAttribute('rel', 'noopener noreferrer')
  })
})
