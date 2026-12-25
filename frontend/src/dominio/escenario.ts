/**
 * Un ataque completo tal como lo guarda el razonador (`graph/situacion.py`, `GET /api/scenarios/{id}`): la red, las
 * cuentas, los incidentes y todos los pasos que el atacante podría dar, cada uno con la hora desde la que es posible.
 *
 * Con esto el portal responde sin volver a preguntar qué se sabía en cualquier momento y qué pasaría con cada medida.
 * Las horas son milisegundos (UTC de los eventos).
 *
 * Los nombres (equipos, cuentas) son ENTRADA HOSTIL: se pintan siempre como texto.
 */
import type { Patron } from './patrones'

export interface Equipo {
  nombre: string
  papel: 'puesto' | 'controlador' | 'externo' | 'internet'
  /** De la red propia: solo estos se pueden aislar. */
  interno: boolean
  zona: string
  ips: string[]
  /** Envía eventos. Lo que pase en uno sin vigilar no se ve. */
  vigilado: boolean
  /** Del atacante, según el plan del ejercicio. Nadie lo sabe hasta que se conoce el primer incidente. */
  atacante: boolean
}

export interface Conexion {
  origen: string
  destino: string
  puerto: number
  servicio: string
  eventos: number
  desde: number
}

export interface Activo {
  nombre: string
  equipo: string
  criticidad: number
  privilegio: 'user' | 'admin'
  motivo: string
}

export interface Vulnerabilidad {
  cve: string
  nombre: string
  equipo: string
  motivo: string
}

export interface IncidenteEscenario {
  id: string
  patron: Patron
  desde: number
  /** Última evidencia: desde este momento el incidente se da por conocido. */
  hasta: number
  equipos: { nombre: string; papel: string }[]
}

export type Base = 'observado' | 'inferido' | 'sintetico'

export interface Paso {
  id: string
  regla: string
  /** Equipo en el que ocurre, si no es un salto. */
  en: string | null
  origen: string | null
  destino: string | null
  cuenta: string | null
  cve: string | null
  puerto: number | null
  /** Estados necesarios, todos a la vez (`exec:UTICA:user`, `creds:mscott`…). */
  requiere: string[]
  concluye: string
  desde: number
  bases: { desde: number; base: Base; detalle: string }[]
  confirmaciones: { desde: number; tipo: 'campana' | 'primer_contacto'; ref: string }[]
}

export interface Escenario {
  id: string
  titulo: string
  captura: string
  inicio: number
  fin: number
  equipos: Equipo[]
  conexiones: Conexion[]
  cuentas: { nombre: string; dominio: string; administradorIntegrado: boolean }[]
  activos: Activo[]
  vulnerabilidades: Vulnerabilidad[]
  incidentes: IncidenteEscenario[]
  pasos: Paso[]
}

/* --- Estados del razonador ------------------------------------------------------------------------------------- */

export type Privilegio = 'user' | 'admin'

export const ADVERSARIO = 'adversario'
export const DOMINIO = 'dominio'
export const ejecuta = (equipo: string, privilegio: Privilegio) => `exec:${equipo}:${privilegio}`
export const credenciales = (cuenta: string) => `creds:${cuenta}`

export type Estado =
  | { tipo: 'adversario' }
  | { tipo: 'dominio' }
  | { tipo: 'equipo'; equipo: string; privilegio: Privilegio }
  | { tipo: 'cuenta'; cuenta: string }

/** `exec:UTICA:admin` → `{ tipo: 'equipo', equipo: 'UTICA', privilegio: 'admin' }`. */
export function leerEstado(estado: string): Estado {
  if (estado === ADVERSARIO || estado === DOMINIO) return { tipo: estado }
  if (estado.startsWith('creds:')) return { tipo: 'cuenta', cuenta: estado.slice(6) }
  const corte = estado.lastIndexOf(':')
  return { tipo: 'equipo', equipo: estado.slice(5, corte), privilegio: estado.slice(corte + 1) === 'admin' ? 'admin' : 'user' }
}

export const esControlador = (e: Escenario, equipo: string) => e.equipos.some((x) => x.nombre === equipo && x.papel === 'controlador')

/** Los instantes en que cambia lo que se sabe del atacante, y el final de la captura. */
export function momentosClave(e: Escenario): number[] {
  const horas = [...e.incidentes.map((i) => i.hasta), ...e.pasos.flatMap((p) => p.confirmaciones.map((c) => c.desde)), e.fin]
  return [...new Set(horas)].sort((a, b) => a - b)
}
