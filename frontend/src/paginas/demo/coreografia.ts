/**
 * Los tiempos de la animación de un hito (milisegundos). El mapa y el texto van a la vez y en el mismo orden: primero
 * qué pasa, luego las evidencias y al final por qué importa. Todo ocurre una sola vez, cuando llega un hito nuevo: al
 * volver atrás, recargar o elegir uno anterior se ve directamente el resultado.
 *
 * Lo detectado se dibuja (ha ocurrido); la ruta posible solo aparece (es una hipótesis).
 */
import type { CSSProperties } from 'react'

import { repartir, type Plano, type Punto, type Trazo } from './plano'

export interface Compas {
  /** Separación entre una evidencia y la siguiente. */
  marca: number
  /** Empieza a dibujarse el salto. */
  trazo: number
  /** Los equipos cambian de estado. */
  estado: number
  /** Aparece la ruta posible. */
  ruta: number
  /** Entran en el texto «Cómo lo sabemos» y «Por qué importa». */
  prueba: number
  importa: number
}

/** Cuánto dura dibujar un salto y cuánto tarda una evidencia en reunirse con las demás. */
export const TRAZO = 750
export const MARCA = 800

/**
 * En un salto las evidencias marcan el camino entre los dos equipos; en uno solo, se juntan en una detección. «Quieto»
 * es volver a algo ya visto: cambia todo a la vez, con un fundido.
 */
export function compasDe(tipo: 'salto' | 'equipo' | 'texto' | 'quieto', evidencias = 0): Compas {
  if (tipo === 'quieto') return { marca: 0, trazo: 0, estado: 0, ruta: 0, prueba: 0, importa: 0 }
  if (tipo === 'texto') return { marca: 0, trazo: 0, estado: 0, ruta: 200, prueba: 120, importa: 200 }
  const marca = evidencias > 1 ? Math.min(60, 360 / (evidencias - 1)) : 0
  const trazo = evidencias ? 560 : 120
  const estado = tipo === 'salto' ? trazo + TRAZO - 60 : evidencias ? MARCA + 120 : 160
  return { marca, trazo, estado, ruta: estado + 300, prueba: 280, importa: estado + 60 }
}

/** El compás como variables CSS, para que las reglas de `portal.css` no repitan ninguna cifra. */
export function comoVariables(c: Compas): CSSProperties {
  const variables = Object.entries(c).map(([clave, ms]) => [`--en-${clave}`, `${Math.round(ms)}ms`])
  return Object.fromEntries([...variables, ['--dura-trazo', `${TRAZO}ms`], ['--dura-marca', `${MARCA}ms`]]) as CSSProperties
}

const ANGULO_AUREO = Math.PI * (3 - Math.sqrt(5))

/** Evidencias sueltas alrededor de una tarjeta: parecen al azar, pero caen siempre en el mismo sitio. */
export function alrededor(n: number, centro: Punto, nodo: Plano['nodo']): Punto[] {
  return Array.from({ length: n }, (_, i) => {
    const angulo = i * ANGULO_AUREO
    const lejos = 1.1 + 0.45 * ((i * 0.618) % 1)
    return { x: centro.x + Math.cos(angulo) * nodo.ancho * 0.62 * lejos, y: centro.y + Math.sin(angulo) * nodo.alto * 0.95 * lejos }
  })
}

export function porElCamino(n: number, trazo: Trazo): Punto[] {
  return repartir(trazo, n)
}
