/**
 * Todo lo que enseña la pantalla en un hito: el mapa, el texto y la hora son siempre del mismo momento. Elegir uno
 * anterior en la línea de tiempo es volver a leer la sesión hasta ahí.
 */
import type { Sesion } from '@/api/demo'

import { leerMapa, type Mapa } from './escena'
import { escenaDe, relatar, type Escena, type Relato } from './guion'
import { proyectar, type Proyeccion } from './proyeccion'

export interface Momento {
  /** La sesión hasta este hito, incluido. */
  vista: Sesion
  escena: Escena
  proyeccion: Proyeccion | null
  mapa: Mapa | null
  relato: Relato
  /** Última hora conocida: un hito sin hora no borra la anterior. */
  hora: string
}

export function leerMomento(s: Sesion, indice: number): Momento {
  const hasta = (n: number): Sesion => (n === s.steps.length ? s : { ...s, steps: s.steps.slice(0, n) })
  const vista = hasta(indice + 1)
  const proyeccion = proyectar(vista)
  const mapa = proyeccion && leerMapa(proyeccion, indice < 0 ? null : proyectar(hasta(indice)), vista.steps.at(-1))
  const areaDe = (equipo: string) => proyeccion?.org.activos.find((a) => a.nombre === equipo)?.area
  return {
    vista,
    escena: escenaDe(vista),
    proyeccion,
    mapa,
    relato: relatar(s, indice, areaDe),
    hora: vista.steps.findLast((h) => h.time)?.time ?? '',
  }
}
