/**
 * Qué se ve en el mapa en cada hito: en qué estado está cada equipo, qué saltos se han detectado y qué ruta queda
 * abierta. Se compara con el hito anterior para saber qué acaba de cambiar, que es lo único que se anima.
 *
 * Lo detectado y lo posible no se mezclan nunca: rojo es evidencia, ámbar es hipótesis. Lógica pura.
 */
import type { Hito } from '@/api/demo'

import type { Activo, Organizacion } from '../conciencia/modelo'
import { equipos, esPatron } from './guion'
import type { Proyeccion } from './proyeccion'

export type Estado = 'atacante' | 'normal' | 'detectado' | 'riesgo' | 'objetivo'

export const NOTA: Record<Estado, string> = {
  atacante: '',
  normal: '',
  detectado: 'Actividad detectada',
  riesgo: 'A un salto',
  objetivo: 'Objetivo posible',
}

/** Va siempre a la vista: ni las áreas ni parte de los equipos están en los datos. */
export const procedenciaMapa = (org: Organizacion) => (org.id === 'helios' ? 'Organización ficticia' : 'Topología ilustrativa')

export interface NodoMapa {
  activo: Activo
  estado: Estado
  /** El hito habla de este equipo (o de su área, en los ejercicios de negocio). */
  foco: boolean
  /** Su estado cambia con este hito. */
  cambia: boolean
}

export interface TramoMapa {
  clave: string
  desde: string
  hasta: string
  nuevo: boolean
}

export interface Mapa {
  nodos: NodoMapa[]
  /** Saltos detectados, en orden. */
  saltos: TramoMapa[]
  /** Ruta que el atacante podría seguir. Solo se dibuja cuando ya ha habido un salto. */
  ruta: TramoMapa[]
  /** Cuántas evidencias enseña el hito, y si la revisión las descarta. */
  evidencias: number
  descartadas: boolean
  /** Cómo se anima: un salto, una detección en un equipo o solo el texto. */
  compas: 'salto' | 'equipo' | 'texto'
}

const haySalto = (p: Proyeccion) => p.ev.ocurridos.some((x) => x.desde !== x.hasta)

function estadoEn(p: Proyeccion, activo: Activo): Estado {
  if (activo.tipo === 'atacante') return 'atacante'
  if (p.ev.estado.get(activo.id) === 'comprometido') return 'detectado'
  if (haySalto(p) && p.ruta?.joya === activo.id) return 'objetivo'
  return p.riesgo.has(activo.id) ? 'riesgo' : 'normal'
}

function tramosDeRuta(p: Proyeccion | null): string[] {
  if (!p?.ruta || !haySalto(p)) return []
  const { camino } = p.ruta
  return camino.slice(1).map((id, i) => `${camino[i]}>${id}`)
}

/** Los ejercicios de negocio no nombran un equipo, sino un área («I+D»): se señalan todos los suyos. */
function esDelArea(activo: Activo, nombre: string): boolean {
  return ` ${activo.area} `.includes(` ${nombre} `)
}

export function leerMapa(p: Proyeccion, previa: Proyeccion | null, h: Hito | undefined): Mapa {
  const nombrados = h ? equipos(h.hosts) : []
  const porNombre = new Set(nombrados.map((x) => x.toLowerCase()))
  const hayEquipos = p.org.activos.some((a) => porNombre.has(a.id))
  const enFoco = (a: Activo) => (hayEquipos ? porNombre.has(a.id) : nombrados.some((n) => esDelArea(a, n)))

  const antes = new Set(previa?.ev.ocurridos.map((x) => x.id))
  const saltos = p.ev.ocurridos
    .filter((x) => x.desde !== x.hasta)
    .map((x) => ({ clave: x.id, desde: x.desde, hasta: x.hasta, nuevo: !antes.has(x.id) }))
  const rutaPrevia = new Set(tramosDeRuta(previa))
  const ruta = tramosDeRuta(p).map((clave) => {
    const [desde, hasta] = clave.split('>')
    return { clave, desde, hasta, nuevo: !rutaPrevia.has(clave) }
  })

  const detecta = h !== undefined && esPatron(h.tag) && hayEquipos
  return {
    nodos: p.org.activos.map((activo) => {
      const estado = estadoEn(p, activo)
      return { activo, estado, foco: enFoco(activo), cambia: previa !== null && estadoEn(previa, activo) !== estado }
    }),
    saltos,
    ruta,
    evidencias: detecta ? (h.finding?.evidence_count ?? 0) : 0,
    descartadas: h?.finding?.exclude_from_automatic_response ?? false,
    compas: !detecta ? 'texto' : saltos.some((x) => x.nuevo) ? 'salto' : 'equipo',
  }
}
