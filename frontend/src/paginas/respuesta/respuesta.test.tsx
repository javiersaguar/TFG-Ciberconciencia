import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { olvidarHechas } from '@/estado/hechas'
import { olvidar } from '@/estado/triaje'
import { DIA2, EVIDENCIAS, INCIDENTES, ACTIVIDAD_DIA2 } from '@/pruebas/escenarios'
import { renderizarRutas } from '@/pruebas/utilidades'
import { organizacion } from '@/paginas/conciencia/organizaciones'

import { planDeAtaque, planEnMarkdown } from './planes'
import { leerInstante, planSimulado } from './simulado'

beforeEach(() => {
  localStorage.clear()
  olvidar()
  olvidarHechas()
})

const recomendaciones = () => screen.findByRole('region', { name: 'Recomendaciones' }, { timeout: 5000 })
const avance = () => screen.getByRole('region', { name: 'Avance del plan' })

describe('la página del plan', () => {
  it('sin elegir nada, el plan es para todo el ataque del día 2', async () => {
    renderizarRutas('/respuesta')
    await recomendaciones()
    expect(screen.getByRole('heading', { level: 2, name: 'El atacante ha tomado el controlador de dominio y 2 equipos más' })).toBeInTheDocument()
    expect(avance()).toHaveTextContent('Sin medidas puede llegar a NASHUA y 10.0.1.10 (sin vigilar)')
    expect(avance()).toHaveTextContent('0 de 16 hechas')
  })

  it('al marcar acciones dice qué le queda al atacante, y lo recuerda', async () => {
    const usuario = userEvent.setup()
    renderizarRutas('/respuesta')
    const lista = await recomendaciones()
    await usuario.click(within(lista).getByRole('checkbox', { name: 'Hecho: Aislar NEWYORK' }))
    expect(within(avance()).getByText('NEWYORK').closest('li')).toHaveTextContent('Tomado y aislado')
    await usuario.click(within(lista).getByRole('checkbox', { name: 'Hecho: Cambiar la contraseña de kmalone' }))
    expect(avance()).toHaveTextContent('Con estas medidas no puede avanzar más')
    expect(avance()).toHaveTextContent('2 de 16 hechas')
    expect(within(lista).getByText('Con «Aislar NEWYORK» ya no hace falta.')).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('tfg-plan')!)).toEqual({ 'apt29-day2': ['aislar-NEWYORK', 'cuenta-kmalone'] })
    expect(screen.getByRole('link', { name: 'Red en 3D' })).toHaveAttribute('href', expect.stringContaining('medidas=aislar:NEWYORK,cuenta:kmalone'))
    await usuario.click(within(avance()).getByRole('button', { name: 'Desmarcar todo' }))
    expect(avance()).toHaveTextContent('0 de 16 hechas')
  })

  it('un incidente de la URL tiene su propio plan', async () => {
    renderizarRutas('/respuesta?id=f87d452ee61d147fdc67c99124fd2396')
    await recomendaciones()
    expect(screen.getByRole('heading', { level: 2, name: 'Movimiento lateral de UTICA a SCRANTON' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Incidente' })).toHaveAttribute('href', '/incidentes?caso=dia2&id=f87d452ee61d147fdc67c99124fd2396')
  })

  it('sin mapa de la red hay plan, pero no dice a dónde llegaría', async () => {
    renderizarRutas('/respuesta?caso=todas&id=a69a98e8bee508c6cdbef2a687b83d6c')
    await recomendaciones()
    expect(avance()).toHaveTextContent('Marca lo que vayas haciendo.')
    expect(screen.queryByRole('link', { name: 'Red en 3D' })).not.toBeInTheDocument()
    expect(screen.getByText(/no se sabe a dónde podría llegar después/)).toBeInTheDocument()
  })

  it('la simulación se puede ver en cualquier momento, y los enlaces de antes siguen valiendo', async () => {
    const usuario = userEvent.setup()
    const { enrutador } = renderizarRutas('/respuesta?caso=helios&t=62')
    await recomendaciones()
    expect(screen.getByRole('heading', { level: 2, name: 'DCSync contra DC01' })).toBeInTheDocument()
    const momentos = screen.getByRole('navigation', { name: 'Momento del ataque' })
    await usuario.click(within(momentos).getByRole('button', { name: /Volcado de LSASS/ }))
    await waitFor(() => expect(enrutador.state.location.search).toBe('?caso=helios&t=28'))
    expect(screen.getByRole('heading', { level: 2, name: 'Volcado de LSASS en PC-MKT-07' })).toBeInTheDocument()
  })

  it('copia el plan con lo que ya está hecho', async () => {
    const usuario = userEvent.setup()
    const copiar = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
    renderizarRutas('/respuesta')
    await usuario.click(within(await recomendaciones()).getByRole('checkbox', { name: 'Hecho: Aislar NEWYORK' }))
    await usuario.click(screen.getByRole('button', { name: 'Copiar plan' }))
    const texto = copiar.mock.calls[0][0]
    expect(texto).toContain('- [x] **Aislar NEWYORK**.')
    expect(texto).toContain('- [ ] **Cambiar la contraseña de kmalone**.')
    expect(texto).toContain('nada de esto se ha ejecutado')
  })
})

it('lo que viene del registro no se cuela como formato en el plan copiado', () => {
  const plan = planDeAtaque({
    incidentes: INCIDENTES.filter((i) => i.captura === DIA2.captura),
    evidencias: new Map(EVIDENCIAS.map((x) => [x.incidente, x])),
    nombreCaptura: (id) => id,
    red: { escenario: DIA2, actividad: ACTIVIDAD_DIA2 },
  })
  const hostil = { ...plan, acciones: [{ ...plan.acciones[0], porque: [{ texto: 'Se deja [aquí](https://malo.example) en el disco' }] }] }
  expect(planEnMarkdown(hostil, new Set())).toContain('Se deja \\[aquí\\](https://malo.example) en el disco')
})

describe('la simulación', () => {
  const helios = organizacion('helios')

  it('no sabe lo que viene después', () => {
    const pronto = planSimulado(helios, 10)
    expect(pronto.visto.map((h) => h.texto)).toEqual(['Correo de phishing a Marketing', 'Se abre el adjunto con macro'])
    expect(pronto.acciones.some((a) => a.titulo.includes('krbtgt'))).toBe(false)
  })

  it('lo que se marca cambia lo que le queda al atacante', () => {
    const plan = planSimulado(helios, 62)
    expect(plan.efecto!(new Set()).parado).toBe(false)
    const todo = plan.efecto!(new Set(plan.acciones.map((a) => a.clave)))
    expect(todo.parado).toBe(true)
  })

  it('si ya lo ha tomado todo, no dice que está parado', () => {
    const plan = planSimulado(helios, 120)
    expect(plan.efecto!(new Set())).toMatchObject({ frase: 'Ya ha tomado todo lo que había que proteger', parado: false })
    expect(plan.detalle).toMatch(/^Son las 11:30\. El atacante controla 9 equipos \(.*El daño: propiedad intelectual de I\+D robada,/)
    expect(plan.efecto!(new Set(plan.acciones.map((a) => a.clave)))).toMatchObject({ frase: 'Ya no controla ningún equipo', parado: true })
  })

  it('un instante que no se entiende es el final', () => {
    expect(leerInstante('62', helios)).toBe(62)
    expect(leerInstante('9999', helios)).toBe(120)
    for (const v of [null, '', 'x', '-3']) expect(leerInstante(v, helios)).toBe(120)
  })
})
