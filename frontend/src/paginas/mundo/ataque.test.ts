import { describe, expect, it } from 'vitest'

import type { AccionAplicada } from '@/paginas/conciencia/modelo'
import { DMEVALS } from '@/paginas/conciencia/organizaciones/dmevals'
import { HELIOS } from '@/paginas/conciencia/organizaciones/helios'
import { duracionEscenario, evaluar } from '@/paginas/conciencia/simulacion'

import { conexiones, titularAtaque, vistaAtaque } from './ataque'

const todo = evaluar(HELIOS, duracionEscenario(HELIOS))
const AISLAR: AccionAplicada = { clave: 'aislar:pc-mkt', titulo: 'Aislar PC-MKT-07 de la red', efecto: { tipo: 'aislar', activo: 'pc-mkt' }, t: 14 }

describe('lo que cruza la frontera', () => {
  it('en Helios: entra el correo desde Ámsterdam, el implante llama a Fráncfort y los datos salen a Virginia', () => {
    const cs = conexiones(HELIOS, todo)
    expect(cs.map((c) => [c.paso.id, c.sentido, c.fuera.nombre])).toEqual([
      ['h1', 'entrada', 'Ámsterdam'],
      ['h3', 'salida', 'Fráncfort'],
      ['h12', 'salida', 'Ashburn (Virginia)'],
    ])
    expect(cs.filter((c) => c.ultima).map((c) => c.paso.id)).toEqual(['h12'])
  })

  it('antes del ataque no hay nada, y solo sale lo que ya ha pasado', () => {
    expect(conexiones(HELIOS, evaluar(HELIOS, 0))).toEqual([])
    expect(conexiones(HELIOS, evaluar(HELIOS, 14)).map((c) => c.paso.id)).toEqual(['h1', 'h3'])
  })

  it('los datos que salen por el propio implante (T1041) van a su servidor, no al otro destino', () => {
    const cs = conexiones(DMEVALS, evaluar(DMEVALS, duracionEscenario(DMEVALS)))
    const de = (id: string) => cs.find((c) => c.paso.id === id)?.fuera.nombre
    expect(de('d1')).toBe('Estocolmo')
    expect(de('d5')).toBe('Estocolmo')
    expect(de('d14')).toBe('Singapur')
  })

  it('una organización sin sitios en el mundo no tiene conexiones que enseñar', () => {
    expect(conexiones({ ...HELIOS, geografia: undefined }, todo)).toEqual([])
  })
})

describe('el titular del ataque', () => {
  it('dice lo último que ha cruzado, a qué hora y hacia dónde', () => {
    expect(titularAtaque(todo, conexiones(HELIOS, todo))).toEqual({ titulo: 'Propiedad intelectual de I+D robada', detalle: '10:55, sale hacia Ashburn (Virginia).' })
    const alEmpezar = evaluar(HELIOS, 3)
    expect(titularAtaque(alEmpezar, conexiones(HELIOS, alEmpezar))).toEqual({ titulo: 'Correo de phishing a Marketing', detalle: '09:12, entra desde Ámsterdam.' })
  })

  it('sin empezar invita a simularlo, y si se ha parado lo cuenta', () => {
    expect(titularAtaque(evaluar(HELIOS, 0), [])).toMatchObject({ titulo: 'Nada ha cruzado la frontera' })
    const parado = evaluar(HELIOS, duracionEscenario(HELIOS), [AISLAR])
    expect(titularAtaque(parado, conexiones(HELIOS, parado))).toEqual({ titulo: 'Ataque contenido', detalle: 'Cruzó la frontera 2 veces antes de que lo pararan.' })
  })
})

describe('lo que se dibuja del ataque', () => {
  it('la sede y los sitios de fuera, con el nombre donde no tapa las trazas', () => {
    const vista = vistaAtaque(HELIOS, conexiones(HELIOS, todo))
    const lados = Object.fromEntries(vista.sitios.map((s) => [s.nombre, s.rotulo!.lado]))
    expect(lados['Ashburn (Virginia)']).toBe('izquierda')
    expect(lados['Ámsterdam']).not.toBe(lados['Fráncfort'])
    expect(vista.sitios.filter((s) => s.clase === 'sede').map((s) => s.codigoPais)).toEqual(['ESP'])
  })

  it('ilumina los dos países de lo que se mira: lo elegido o lo último', () => {
    const cs = conexiones(HELIOS, todo)
    expect(vistaAtaque(HELIOS, cs).iluminados).toEqual(['ESP', 'USA'])
    expect(vistaAtaque(HELIOS, cs, 'h3').iluminados).toEqual(['ESP', 'DEU'])
    expect(vistaAtaque(HELIOS, []).iluminados).toEqual(['ESP'])
  })

  it('si faltan nombres por espacio, los primeros en quedarse son la sede y lo que se mira', () => {
    const cs = conexiones(HELIOS, todo)
    const orden = (elegida?: string) => vistaAtaque(HELIOS, cs, elegida).sitios.toSorted((a, b) => a.rotulo!.orden - b.rotulo!.orden).map((s) => s.nombre)
    expect(orden()).toEqual(['Tres Cantos (Madrid)', 'Ashburn (Virginia)', 'Fráncfort', 'Ámsterdam'])
    expect(orden('h1').slice(0, 2)).toEqual(['Tres Cantos (Madrid)', 'Ámsterdam'])
  })

  it('una conexión que la respuesta impidió se dibuja cortada', () => {
    const cs = conexiones(HELIOS, todo).map((c, i) => (i === 2 ? { ...c, ocurrida: false, ultima: false } : c))
    expect(vistaAtaque(HELIOS, cs).trazas.map((t) => t.tono)).toEqual(['ataque', 'ataque', 'cortada'])
  })
})
