import { describe, expect, it } from 'vitest'

import { FLUJO_HELIOS as flujo } from './ejemplo'
import { alertasEnVentana, detalleFlujo, filtrar, INICIO_MS, leerNivel, leerPais, paisesDe, RASTRO_MS, resumir, titularFlujo, ultimoCambio, VENTANA_MS, vistaFlujo, VUELO_MS } from './flujo'

describe('la ventana del último minuto', () => {
  it('al avanzar el reloj entra una alerta nueva y las demás siguen siendo las mismas, en orden', () => {
    const antes = alertasEnVentana(flujo, INICIO_MS)
    const despues = alertasEnVentana(flujo, INICIO_MS + flujo.cada)
    expect(despues.slice(1, antes.length)).toEqual(antes.slice(0, despues.length - 1))
    expect(new Set(despues.map((a) => a.id)).size).toBe(despues.length)
    expect(despues.every((a, i) => i === 0 || a.sale < despues[i - 1].sale)).toBe(true)
  })

  it('nunca pasa de un minuto de alertas, por mucho que lleve en marcha', () => {
    for (const tiempo of [0, INICIO_MS, VENTANA_MS, 72 * 3_600_000]) {
      const alertas = alertasEnVentana(flujo, tiempo)
      expect(alertas.length).toBeLessThanOrEqual(Math.ceil(VENTANA_MS / flujo.cada))
      expect(alertas.every((a) => a.sale <= tiempo && a.sale > tiempo - VENTANA_MS)).toBe(true)
    }
    expect(alertasEnVentana(flujo, Number.POSITIVE_INFINITY)).toEqual([])
    expect(alertasEnVentana(flujo, -1)).toEqual([])
  })

  it('pasa por todas las rutas antes de repetir una', () => {
    const titulos = alertasEnVentana(flujo, INICIO_MS).slice(0, flujo.rutas.length).map((a) => a.titulo)
    expect(new Set(titulos).size).toBe(new Set(flujo.rutas.map((r) => r.titulo)).size)
  })

  it('solo hay algo que repintar cuando sale o llega una alerta', () => {
    const salida = 10 * flujo.cada
    expect(ultimoCambio(flujo.cada, salida)).toBe(salida)
    expect(ultimoCambio(flujo.cada, salida + 1)).toBe(salida)
    const llegada = 8 * flujo.cada + VUELO_MS
    expect(ultimoCambio(flujo.cada, llegada)).toBe(Math.max(llegada, Math.floor(llegada / flujo.cada) * flujo.cada))
    expect(ultimoCambio(flujo.cada, 100)).toBe(0)
  })
})

describe('los filtros', () => {
  it('por gravedad y por país, a cualquiera de los dos lados, y las cifras salen de lo que queda', () => {
    const elegidas = filtrar(alertasEnVentana(flujo, 60_000), 'critical', 'ESP')
    expect(elegidas.length).toBeGreaterThan(0)
    expect(elegidas.every((a) => a.nivel === 'critical' && [a.desde.codigoPais, a.hasta.codigoPais].includes('ESP'))).toBe(true)
    expect(resumir(elegidas)).toEqual({ total: elegidas.length, graves: elegidas.length, origenes: 1, destinos: 2 })
    expect(filtrar(alertasEnVentana(flujo, 60_000), 'todos', 'XXX')).toEqual([])
  })

  it('la URL solo elige entre lo que hay', () => {
    expect(leerNivel('critical')).toBe('critical')
    expect(leerNivel('<script>')).toBe('todos')
    expect(leerNivel(null)).toBe('todos')
    expect(leerPais(flujo, 'JPN')).toBe('JPN')
    expect(leerPais(flujo, 'ATA')).toBe('')
    expect(paisesDe(flujo).map(([, nombre]) => nombre)).toEqual(paisesDe(flujo).map(([, nombre]) => nombre).toSorted((a, b) => a.localeCompare(b, 'es')))
  })
})

describe('el titular', () => {
  it('cuenta en singular y en plural', () => {
    expect(titularFlujo({ total: 44, graves: 0, origenes: 0, destinos: 0 }, 'todos')).toBe('44 alertas en el último minuto')
    expect(titularFlujo({ total: 1, graves: 0, origenes: 0, destinos: 0 }, 'critical')).toBe('1 alerta crítica en el último minuto')
    expect(titularFlujo({ total: 0, graves: 0, origenes: 0, destinos: 0 }, 'low')).toBe('Ninguna alerta baja en el último minuto')
  })

  it('dice cuántas son graves y entre cuántos países', () => {
    expect(detalleFlujo({ total: 44, graves: 21, origenes: 11, destinos: 8 }, 'todos')).toBe('21 son altas o críticas. Salen de 11 países y llegan a 8.')
    expect(detalleFlujo({ total: 3, graves: 3, origenes: 1, destinos: 2 }, 'todos')).toBe('Todas son altas o críticas. Salen de 1 país y llegan a 2 países.')
    expect(detalleFlujo({ total: 3, graves: 0, origenes: 2, destinos: 1 }, 'low')).toBe('Salen de 2 países y llegan a 1 país.')
    expect(detalleFlujo({ total: 0, graves: 0, origenes: 0, destinos: 0 }, 'low')).toBe('Nada coincide con los filtros.')
  })
})

describe('lo que se dibuja del flujo', () => {
  const alertas = alertasEnVentana(flujo, INICIO_MS)

  it('las trazas de los últimos segundos y, en cada destino, las que ya han llegado', () => {
    const vista = vistaFlujo(flujo, alertas, INICIO_MS)
    expect(vista.trazas.every((t) => INICIO_MS - t.sale! < RASTRO_MS)).toBe(true)
    const llegadas = vista.sitios.flatMap((s) => Object.values(s.llegadas ?? {})).reduce((a, n) => a + n, 0)
    expect(llegadas).toBe(alertas.filter((a) => a.sale + VUELO_MS <= INICIO_MS).length)
    expect(vista.iluminados).toEqual([])
  })

  it('llevan nombre los tres destinos con más, de más a menos', () => {
    const nombrados = vistaFlujo(flujo, alertas, INICIO_MS).sitios.filter((s) => s.rotulo).toSorted((a, b) => a.rotulo!.orden - b.rotulo!.orden)
    expect(nombrados).toHaveLength(3)
    const cifras = nombrados.map((s) => s.rotulo!.cifra!)
    expect(cifras).toEqual(cifras.toSorted((a, b) => b - a))
  })

  it('la elegida se queda quieta, con sus dos países iluminados y sus dos nombres a los lados de fuera', () => {
    const elegida = alertas.find((a) => a.desde.id === 'madrid' && a.hasta.id === 'singapur')!
    const vista = vistaFlujo(flujo, alertas, INICIO_MS, elegida)
    expect(vista.trazas.find((t) => t.id === elegida.id)).toMatchObject({ sale: undefined, ultima: true, tono: 'critical' })
    expect(vista.trazas.filter((t) => t.id === elegida.id)).toHaveLength(1)
    expect(vista.iluminados).toEqual(['ESP', 'SGP'])
    expect(vista.sitios.find((s) => s.id === 'madrid')?.rotulo?.lado).toBe('izquierda')
    expect(vista.sitios.find((s) => s.id === 'singapur')?.rotulo?.lado).toBe('derecha')
  })
})
