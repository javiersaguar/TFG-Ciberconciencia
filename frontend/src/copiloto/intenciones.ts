/**
 * Qué se le está pidiendo al Copiloto. Es una lista CERRADA: reconoce unas formas de preguntar y los nombres de equipos,
 * cuentas, técnicas y grupos. Lo que no encaja se dice, no se adivina.
 *
 * Solo se mira la pregunta de quien la escribe: el texto de los registros, que puede haberlo escrito el atacante, nunca
 * decide nada.
 */
import { entender, simplificar, type Peticion } from '@/dominio/preguntas'

import type { ContextoCopiloto } from './tipos'

export const MAX_PREGUNTA = 300

export type Intencion =
  | { id: 'ayuda' | 'senales' | 'activos' | 'explicar' | 'desconocida' }
  | { id: 'incidentes' | 'lateral'; equipo?: string }
  /** Cómo se llegó a un equipo: antes la ruta que los hechos sueltos. */
  | { id: 'camino'; equipo: string }
  /** `desde` y `hasta`, en milisegundos del día. */
  | { id: 'rango'; equipo?: string; desde: number; hasta: number }
  /** A qué grupo conocido se parece, o cuánto se parece a uno. */
  | { id: 'atacante'; grupo?: string }
  | { id: 'razonar'; peticion: Peticion }

const AYUDA = /^(ayuda|help|que (sabes|puedes)( hacer| responder| contestar)?|que (te )?(puedo )?pregunt\w*)\b/
const SENALES = /\b(vigil\w*|sospech\w*|raro|rara|inusual\w*|anomal\w*|rafagas?|senal(es)?|patron(es)?)\b/
const ACTIVOS = /\b(mas activ\w*|mas actividad|mas ruido\w*|mas alertas)\b/
const EXPLICAR = /\b(explica\w*|cuentame|resume\w*)\b/
const INCIDENTES = /\b(incidentes|campanas)\b/
const LATERAL = /\b(laterales|lateral|saltos?|salto|winrm|psexec|movimientos?)\b/
const CAMINO = /\bcomo (llego|entro|salto|ha (llegado|entrado|saltado))\b/
const ATACANTE = /\b(se parecen?|parecid[oa]s?|atribu\w*|(que|cual|a que) (grupo|actor|banda)|quien (nos|me|ha|hay|esta|ataca|atacan|ataco|fue|podria ser)|quien es( el (atacante|responsable|culpable))?$)/
const HORA = /\b(\d{1,2}):(\d{2})(?::(\d{2}))?\b/g

/** Peticiones tan concretas que mandan sobre cualquier otra lectura de la pregunta. */
const CONCRETAS: ReadonlySet<Peticion['tipo']> = new Set(['no_veo', 'fiabilidad', 'proteger', 'medidas', 'si_cae', 'plan', 'podria', 'hasta_donde', 'primero'])

const enPalabras = (texto: string) => ` ${simplificar(texto).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `

/** El grupo de ATT&CK que se nombra, por cualquiera de sus nombres. La captura se llama como uno: su nombre no cuenta. */
function grupoNombrado(pregunta: string, c: ContextoCopiloto): string | undefined {
  const q = enPalabras(pregunta).replaceAll(enPalabras(c.nombre), ' ')
  return c.amenazas?.grupos.find((g) => [g.nombre, ...g.alias].some((n) => q.includes(enPalabras(n))))?.id
}

const enElDia = ([, h, m, s = '0']: RegExpMatchArray) => ((Number(h) * 60 + Number(m)) * 60 + Number(s)) * 1000

export function reconocer(texto: string, c: ContextoCopiloto): Intencion {
  const pregunta = texto.slice(0, MAX_PREGUNTA)
  const q = simplificar(pregunta)
  if (AYUDA.test(q)) return { id: 'ayuda' }

  const peticion = entender(pregunta, { ...c.razonador, equipos: c.equipos })
  const equipo = peticion && 'equipo' in peticion ? peticion.equipo : undefined
  const horas = [...pregunta.matchAll(HORA)].map(enElDia)
  if (horas.length >= 2) return { id: 'rango', equipo, desde: Math.min(horas[0], horas[1]), hasta: Math.max(horas[0], horas[1]) }

  const explicar = EXPLICAR.test(q)
  if (explicar && /\b(incidente|campana)\b/.test(q)) return { id: 'explicar' }
  if (peticion && CONCRETAS.has(peticion.tipo)) return { id: 'razonar', peticion }
  if (explicar && c.seleccion?.tipo === 'incidente' && !equipo) return { id: 'explicar' }
  const grupo = grupoNombrado(pregunta, c)
  if (grupo || ATACANTE.test(q)) return { id: 'atacante', grupo }
  if (SENALES.test(q)) return { id: 'senales' }
  if (ACTIVOS.test(q)) return { id: 'activos' }
  if (INCIDENTES.test(q)) return { id: 'incidentes', equipo }
  if (CAMINO.test(q) && equipo) return { id: 'camino', equipo }
  if (LATERAL.test(q)) return { id: 'lateral', equipo }
  return peticion ? { id: 'razonar', peticion } : { id: 'desconocida' }
}
