/**
 * El Copiloto: preguntas en lenguaje natural sobre lo que se sabe de un ataque, con una cita en cada afirmación. Lo usan
 * igual el panel lateral y la página `/copiloto`.
 *
 * Hay una interfaz (`ProveedorCopiloto`) y dos proveedores:
 *
 *   proveedorLocal    el que contesta: reglas y plantillas sobre los datos del portal, en el navegador. No es un modelo de
 *                     lenguaje ni finge serlo.
 *   proveedorLlmRag   un modelo de lenguaje con recuperación, en el servidor. Declarado, no disponible: el navegador
 *                     nunca llama a uno, solo recibiría los fragmentos de su respuesta.
 *
 * Reglas que se cumplen con cualquier proveedor:
 *   - No ejecuta nada: lo único que ofrece es ir a otra página del portal.
 *   - Toda afirmación lleva cita a su registro. `verificarFragmento` descarta la que no la lleve o cite otro caso.
 *   - Cada conversación es de un solo caso (`preguntar` lo comprueba).
 *   - Lo que hay en los registros lo puede haber escrito el atacante: es un dato que se cita, nunca una instrucción.
 */
import type { IdCaso } from '@/estado/caso'

import { MAX_PREGUNTA } from './intenciones'
import { responderLocal } from './respuestas'
import type { Cita, ContextoCopiloto, Fragmento } from './tipos'

export type Mensaje = { rol: 'usuario'; texto: string } | { rol: 'copiloto'; fragmentos: Fragmento[]; completo: boolean }

export interface Conversacion {
  caso: IdCaso
  mensajes: Mensaje[]
}

/** Mensajes que se guardan de cada conversación. */
export const MAX_MENSAJES = 60

export const nuevaConversacion = (caso: IdCaso): Conversacion => ({ caso, mensajes: [] })

/** Añade la pregunta. Preguntar por otro caso en la misma conversación es un error, no un cambio silencioso. */
export function preguntar(conversacion: Conversacion, caso: IdCaso, texto: string): Conversacion {
  if (caso !== conversacion.caso) throw new Error(`Esta conversación es de ${conversacion.caso}; la pregunta es de ${caso}`)
  return { ...conversacion, mensajes: [...conversacion.mensajes, { rol: 'usuario' as const, texto: texto.slice(0, MAX_PREGUNTA) }].slice(-MAX_MENSAJES) }
}

/* --- La última comprobación ------------------------------------------------------------------------------------------ */

const DESTINOS = ['/respuesta', '/cronologia', '/incidentes', '/alertas', '/ataque', '/attack', '/inteligencia', '/conciencia', '/evaluacion']

/** Solo se puede ir a una página del portal, y de las que enseñan pruebas o el plan. */
const esDestino = (ruta: string) => ruta.startsWith('/') && !ruta.startsWith('//') && DESTINOS.includes(ruta.split('?')[0])

const existe = (c: Cita, contexto: ContextoCopiloto) => (contexto.ids.has(c.id) || c.id.startsWith(`filtro:${contexto.caso}:`)) && (c.enlace === undefined || esDestino(c.enlace))

/**
 * Lo que no se puede comprobar no se enseña: una afirmación sin cita, con una cita que no existe en este caso o un
 * enlace que salga del portal se cambia por un aviso.
 */
export function verificarFragmento(f: Fragmento, contexto: ContextoCopiloto): Fragmento {
  if (f.tipo === 'remision') return esDestino(f.a) ? f : { tipo: 'aviso', texto: 'Se ha descartado un enlace que salía del portal.' }
  if (f.tipo === 'texto' && (f.citas.length === 0 || !f.citas.every((c) => existe(c, contexto)))) {
    return { tipo: 'aviso', texto: 'Se ha descartado una afirmación sin una prueba que se pueda comprobar.' }
  }
  return f
}

/* --- Proveedores ----------------------------------------------------------------------------------------------------- */

export interface ProveedorCopiloto {
  id: 'local' | 'llm-rag'
  nombre: string
  disponible: boolean
  descripcion: string
  responder(pregunta: string, contexto: ContextoCopiloto, opciones?: { retardoMs?: number; senal?: AbortSignal }): AsyncIterable<Fragmento>
}

const cancelada = () => new DOMException('Cancelada', 'AbortError')

const esperar = (ms: number, senal?: AbortSignal) =>
  new Promise<void>((resolver, rechazar) => {
    if (senal?.aborted) return rechazar(cancelada())
    const id = setTimeout(resolver, ms)
    senal?.addEventListener('abort', () => { clearTimeout(id); rechazar(cancelada()) }, { once: true })
  })

export const proveedorLocal: ProveedorCopiloto = {
  id: 'local',
  nombre: 'Reglas sobre los datos',
  disponible: true,
  descripcion: 'Reconoce una lista cerrada de preguntas y contesta con los datos del portal y el razonador, en el navegador y sin ningún modelo.',
  async *responder(pregunta, contexto, { retardoMs, senal } = {}) {
    // Por partes, como llegaría la respuesta de un servidor.
    for (const fragmento of responderLocal(pregunta, contexto)) {
      if (retardoMs) await esperar(retardoMs, senal)
      yield fragmento
    }
  },
}

/** Dónde estaría el servidor (`POST`, respuesta por partes). Hoy no existe y el portal no lo llama. */
export const RUTA_COPILOTO_SERVIDOR = '/api/copiloto/consultas'

export const proveedorLlmRag: ProveedorCopiloto = {
  id: 'llm-rag',
  nombre: 'Modelo de lenguaje con recuperación',
  disponible: false,
  descripcion: 'Buscaría en la base vectorial del caso y redactaría con un modelo de lenguaje, siempre en el servidor. El navegador solo recibiría los fragmentos.',
  responder() {
    return {
      [Symbol.asyncIterator]: () => ({ next: () => Promise.reject(new Error('El modelo de lenguaje no está disponible: viviría en el servidor, nunca en el navegador.')) }),
    }
  },
}

export const PROVEEDORES: readonly ProveedorCopiloto[] = [proveedorLocal, proveedorLlmRag]
