/**
 * Hacia dónde mira el globo. Gira solo salvo que haya algo que mirar: una traza elegida, lo último que ha cruzado la
 * frontera o el país por el que se filtra.
 */
import { encuadrarTraza } from '@/componentes/tierra/camara'
import { aEsfera, direccionDeVista, type Coordenadas, type Vec3 } from '@/componentes/tierra/esfera'
import type { NivelRegla } from '@/dominio/incidente'

import type { Alerta } from './flujo'
import { ALTO, ANCHO, centroDePais, enPlano, recorrido } from './paises'
import type { VistaMundo } from './vista'

export interface Encuadre {
  /** Cambia cuando hay que mover la cámara. */
  clave: string
  direccion: Vec3
  /** Al centro del globo, en radios, para un globo que se ve entero a `DISTANCIA_MUNDO`. */
  distancia: number
}

export const DISTANCIA_MUNDO = 4.4

/** Lo que ocupa lo que va encima del dibujo, en píxeles: el mundo se ajusta al hueco que queda. */
export interface Margen {
  izquierda: number
  derecha: number
  arriba: number
  abajo: number
}

/** El titular va arriba y la leyenda abajo. En un lienzo estrecho la leyenda va fuera y los botones tapan la derecha. */
const MARGEN: Margen = { izquierda: 16, derecha: 16, arriba: 84, abajo: 44 }
const MARGEN_ESTRECHO: Margen = { izquierda: 8, derecha: 52, arriba: 128, abajo: 14 }
export const margenDe = (ancho: number) => (ancho < 640 ? MARGEN_ESTRECHO : MARGEN)

/** Más cerca, las fronteras se ven a trazos gruesos: el mapamundi es de 1:110 millones. */
const CERCA_Y_LEJOS: [number, number] = [2.8, DISTANCIA_MUNDO]

export const encuadreTraza = ({ id, desde, hasta }: { id: string; desde: Coordenadas; hasta: Coordenadas }): Encuadre => ({ clave: `traza ${id}`, ...encuadrarTraza(desde, hasta, 30, CERCA_Y_LEJOS) })

/** Las bajas y las informativas no mueven el globo. */
const RECOLOCAN: readonly NivelRegla[] = ['medium', 'high', 'critical']

/** Con un país elegido se mira a él, y a cada alerta suya que llegue después, si importa. */
export function encuadrePais(codigo: string, alertas: readonly Alerta[], desdeCuando: number): Encuadre | undefined {
  const nueva = alertas.find((a) => a.sale > desdeCuando && RECOLOCAN.includes(a.nivel))
  if (nueva) return encuadreTraza(nueva)
  const ciudad = alertas.flatMap((a) => [a.desde, a.hasta]).find((u) => u.codigoPais === codigo)
  const centro = centroDePais(codigo) ?? ciudad
  return centro && { clave: `país ${codigo}`, direccion: direccionDeVista([centro]), distancia: 3.9 }
}

export type Sentido = 'arriba' | 'abajo' | 'izquierda' | 'derecha'

/** Grados que da cada pulsación, y hasta dónde: más allá, el globo se vería de canto sobre el polo. */
const PASO = 20
const LATITUD_MAXIMA = 75

/** Dónde queda la cámara tras una flecha, a la misma distancia. */
export function girarVista(posicion: Vec3, sentido: Sentido): Vec3 {
  const r = Math.hypot(...posicion)
  if (r < 1e-9) return posicion
  const lat = (Math.asin(Math.max(-1, Math.min(1, posicion[1] / r))) * 180) / Math.PI
  const lon = (Math.atan2(posicion[0], posicion[2]) * 180) / Math.PI
  const norte = sentido === 'arriba' ? PASO : sentido === 'abajo' ? -PASO : 0
  const este = sentido === 'derecha' ? PASO : sentido === 'izquierda' ? -PASO : 0
  return aEsfera(Math.max(-LATITUD_MAXIMA, Math.min(LATITUD_MAXIMA, lat + norte)), lon + este, r)
}

/** Dónde está el mapa en plano: su centro respecto al del lienzo, en píxeles, y lo que mide cada unidad suya. */
export interface VistaPlano {
  x: number
  y: number
  escala: number
}

/** Lo que ocupan los rótulos a los lados de lo que se mira; en un lienzo estrecho van abreviados. */
const AIRE = { ancho: 300, alto: 90 }
/** Más cerca no se reconoce qué parte del mundo es. */
const ACERCAR = 4.5

/** El mapa entero, en el hueco que queda libre. */
export function mundoEntero(hueco: { ancho: number; alto: number }, margen: Margen): VistaPlano {
  return {
    escala: Math.max(0.2, Math.min((hueco.ancho - margen.izquierda - margen.derecha) / ANCHO, (hueco.alto - margen.arriba - margen.abajo) / ALTO)),
    x: (margen.izquierda - margen.derecha) / 2,
    y: (margen.arriba - margen.abajo) / 2,
  }
}

/**
 * El mapa entero o, si hay algo que mirar, lo justo para que quepa: la traza elegida; sin ella, todo lo que ha cruzado un
 * ataque; y si solo se filtra por un país, ese país.
 */
export function encuadrePlano(vista: VistaMundo, elegida: string | undefined, hueco: { ancho: number; alto: number }, margen: Margen): VistaPlano & { clave: string } {
  const libre = { ancho: hueco.ancho - margen.izquierda - margen.derecha, alto: hueco.alto - margen.arriba - margen.abajo }
  const todo = mundoEntero(hueco, margen)
  const { escala: entero, ...centro } = todo
  const una = vista.trazas.find((t) => t.id === elegida)
  const miradas = una ? [una] : vista.trazas.filter((t) => t.tono === 'ataque' || t.tono === 'cortada')
  // Los países que no caben en el mapa a esta escala (Singapur) no tienen polígono: se mira a su ciudad.
  const pais = miradas.length === 0 && vista.pais ? (centroDePais(vista.pais) ?? vista.sitios.find((s) => s.codigoPais === vista.pais)) : null
  const puntos = pais ? [enPlano(pais)] : miradas.flatMap(({ desde, hasta }) => [0, 0.25, 0.5, 0.75, 1].map(recorrido(desde, hasta)))
  if (puntos.length === 0) return { clave: 'mundo', ...todo }
  const [xs, ys] = [puntos.map((p) => p[0]), puntos.map((p) => p[1])]
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const cabe = pais ? entero * 2.4 : Math.min((libre.ancho - Math.min(AIRE.ancho, libre.ancho * 0.56)) / Math.max(1, x1 - x0), (libre.alto - AIRE.alto) / Math.max(1, y1 - y0))
  const escala = Math.max(entero, Math.min(entero * ACERCAR, cabe))
  return {
    clave: pais ? `país ${vista.pais}` : miradas.map((t) => t.id).join(' '),
    escala,
    x: centro.x - ((x0 + x1) / 2 - ANCHO / 2) * escala,
    // Si el mapa es más alto que el lienzo, lo llena: nunca asoma el borde del mundo.
    y: acotar(centro.y - ((y0 + y1) / 2 - ALTO / 2) * escala, (ALTO * escala - hueco.alto) / 2),
  }
}

const acotar = (v: number, tope: number) => (tope <= 0 ? v : Math.max(-tope, Math.min(tope, v)))
