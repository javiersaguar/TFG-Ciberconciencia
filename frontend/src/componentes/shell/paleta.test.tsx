import { act, renderHook, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import crudoCatalogo from '@/api/datos/attack-catalogo-v19.json'
import crudaCobertura from '@/api/datos/cobertura.json'
import { normalizarCatalogo, normalizarCobertura } from '@/api/cobertura'
import { leerSesion, useEstadoSesion } from '@/componentes/datos/useEstadoSesion'
import { AMENAZAS } from '@/pruebas/amenazas'
import { INCIDENTES } from '@/pruebas/escenarios'
import { renderizarRutas } from '@/pruebas/utilidades'

import { buscarComandos, comandosBase, comandosGrupos, comandosIncidentes, comandosTecnicas } from './comandos'
import { APARTADOS } from './navegacion'

const catalogo = normalizarCatalogo(crudoCatalogo)
const indice = [...comandosBase(), ...comandosIncidentes(INCIDENTES, (id) => `Captura ${id}`), ...comandosGrupos(AMENAZAS.grupos), ...comandosTecnicas(catalogo, normalizarCobertura(crudaCobertura))]
const buscar = (texto: string) => buscarComandos(indice, texto)

describe('índice de la búsqueda', () => {
  it('reúne los apartados, los equipos, todos los incidentes y todos los grupos y técnicas de ATT&CK', () => {
    const por = (tipo: string) => indice.filter((c) => c.tipo === tipo)
    expect(por('seccion').map((c) => c.ruta)).toEqual(APARTADOS.map((a) => a.ruta))
    expect(por('equipo').map((c) => c.titulo).sort()).toEqual(['NASHUA', 'NEWYORK', 'SCRANTON', 'UTICA'])
    expect(por('incidente')).toHaveLength(INCIDENTES.length)
    expect(por('grupo')).toHaveLength(173)
    expect(por('tecnica')).toHaveLength(Object.keys(catalogo.tecnicas).length)
  })

  it('busca sin tildes ni mayúsculas y con todas las palabras', () => {
    expect(buscar('linea temporal')[0]).toMatchObject({ ruta: '/cronologia' })
    expect(buscar('MOVIMIENTO nashua')[0]).toMatchObject({ tipo: 'incidente', titulo: 'Movimiento lateral de SCRANTON a NASHUA' })
    // Lo que se llama así va antes que los incidentes que solo lo mencionan.
    expect(buscar('lsass memory')[0]).toMatchObject({ tipo: 'tecnica', ruta: '/attack', extra: { tecnica: 'T1003.001' } })
    expect(buscar('conciencia situacional')[0]).toMatchObject({ ruta: '/conciencia' })
  })

  it('dice si una técnica se ve, tiene regla o no la tiene', () => {
    const detalle = (id: string) => indice.find((c) => c.id === `tecnica:${id}`)?.detalle
    expect(detalle('T1003.001')).toMatch(/alertas$/)
    expect(new Set(indice.filter((c) => c.tipo === 'tecnica').map((c) => c.detalle?.replace(/^[\d.\s]+/, '')))).toEqual(new Set(['alertas', 'alerta', 'Con regla, sin alertas', 'Sin regla']))
  })

  it('sin consulta enseña las acciones, los apartados y los equipos', () => {
    expect(new Set(buscar('').map((c) => c.tipo))).toEqual(new Set(['accion', 'seccion', 'equipo']))
  })

  it('un grupo se encuentra por cualquiera de sus nombres', () => {
    expect(buscar('cozy bear')[0]).toMatchObject({ titulo: 'APT29', ruta: '/inteligencia', extra: { actor: 'G0016' } })
  })

  it('una dirección, un dominio o un hash se pueden comprobar, y se enseñan sin que se puedan abrir', () => {
    expect(buscar('hxxps://malo[.]example/a')[0]).toMatchObject({ tipo: 'accion', ruta: '/indicadores', extra: { buscar: 'https://malo.example/a' } })
    expect(buscar('49.232.202.134')[0]).toMatchObject({ titulo: 'Comprobar el indicador', detalle: '49[.]232[.]202[.]134' })
    expect(buscar('T1003.001').some((c) => c.id === 'accion:indicador')).toBe(false)
  })

  it('no llena la lista con un solo tipo', () => {
    const lista = buscar('credenciales')
    expect(lista.filter((c) => c.tipo === 'incidente').length).toBeLessThanOrEqual(8)
  })

  it('una pregunta, o lo que no se encuentra, se le puede pasar al Copiloto', () => {
    expect(buscar('¿Cómo llegó a NEWYORK?')[0]).toMatchObject({ accion: 'copiloto', pregunta: '¿Cómo llegó a NEWYORK?' })
    expect(buscar('zzzz')).toEqual([expect.objectContaining({ accion: 'copiloto', pregunta: 'zzzz' })])
    expect(buscar('utica').some((c) => c.pregunta)).toBe(false)
  })
})

describe('la búsqueda', () => {
  it('se abre con Ctrl+K, se recorre con las flechas y lleva al destino con Intro sin perder el caso', async () => {
    const usuario = userEvent.setup()
    const { enrutador } = renderizarRutas('/proyecto?caso=dia1')
    await screen.findByRole('heading', { level: 1 })
    await usuario.keyboard('{Control>}k{/Control}')
    const caja = await screen.findByRole('combobox', { name: 'Buscar en el portal' })
    await usuario.type(caja, 'cronolog')
    const lista = screen.getByRole('listbox', { name: 'Resultados' })
    expect(within(lista).getAllByRole('option')[0]).toHaveAttribute('aria-selected', 'true')
    await usuario.keyboard('{Enter}')
    expect(enrutador.state.location.pathname + enrutador.state.location.search).toBe('/cronologia?caso=dia1')
    expect(screen.queryByRole('combobox', { name: 'Buscar en el portal' })).not.toBeInTheDocument()
  }, 15_000)

  it('una pregunta abre el Copiloto y la contesta', async () => {
    const usuario = userEvent.setup()
    renderizarRutas('/proyecto')
    await screen.findAllByRole('heading', { level: 1 })
    await usuario.keyboard('{Control>}k{/Control}')
    await usuario.type(await screen.findByRole('combobox', { name: 'Buscar en el portal' }), '¿Qué cuentas tiene?{Enter}')
    const panel = await screen.findByRole('complementary', { name: 'Copiloto' })
    expect(await within(panel).findByText(/Tiene la contraseña de dschrute, kmalone y mscott/, {}, { timeout: 8000 })).toBeInTheDocument()
  }, 20_000)
})

describe('estado de sesión', () => {
  it('guarda, recupera y descarta lo inválido', () => {
    const esNumero = (v: unknown): v is number => typeof v === 'number'
    const { result, unmount } = renderHook(() => useEstadoSesion('prueba', 1, esNumero))
    act(() => result.current[1](5))
    unmount()
    expect(renderHook(() => useEstadoSesion('prueba', 1, esNumero)).result.current[0]).toBe(5)
    sessionStorage.setItem('tfg:prueba', '"no es un número"')
    expect(leerSesion('prueba', esNumero)).toBeUndefined()
    sessionStorage.setItem('tfg:prueba', '{roto')
    expect(leerSesion('prueba', esNumero)).toBeUndefined()
  })

  it('sigue funcionando si el almacenamiento lanza', () => {
    const espia = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('bloqueado') })
    const { result } = renderHook(() => useEstadoSesion('otra', 'a', (v): v is string => typeof v === 'string'))
    act(() => result.current[1]('b'))
    expect(result.current[0]).toBe('b')
    espia.mockRestore()
  })
})
