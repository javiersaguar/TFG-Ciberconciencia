/**
 * Pregunta y va recibiendo la respuesta por partes. La conversación es de un solo caso y se guarda en esta pestaña.
 */
import { useEffect, useRef, useState } from 'react'

import { esObjeto, useEstadoSesion } from '@/componentes/datos/useEstadoSesion'
import { useMovimientoReducido } from '@/componentes/datos/useMovimientoReducido'
import type { IdCaso } from '@/estado/caso'

import { MAX_PREGUNTA } from './intenciones'
import { MAX_MENSAJES, nuevaConversacion, preguntar, proveedorLocal, verificarFragmento, type Conversacion } from './nucleo'
import type { ContextoCopiloto, Fragmento } from './tipos'

const esConversacionDe = (caso: IdCaso) => (v: unknown): v is Conversacion =>
  esObjeto(v) && v.caso === caso && Array.isArray(v.mensajes) && v.mensajes.length <= MAX_MENSAJES &&
  v.mensajes.every((m) => esObjeto(m) && ((m.rol === 'usuario' && typeof m.texto === 'string') || (m.rol === 'copiloto' && Array.isArray(m.fragmentos))))

const TIEMPO_ENTRE_PARTES = 110

export function usePreguntar(contexto: ContextoCopiloto) {
  const { caso } = contexto
  const reducido = useMovimientoReducido()
  const [conversacion, setConversacion] = useEstadoSesion(`copiloto:conversacion:${caso}`, () => nuevaConversacion(caso), esConversacionDe(caso))
  const [enCurso, setEnCurso] = useState(false)
  const controlador = useRef<AbortController | null>(null)
  // Si se cierra el panel a mitad de una respuesta, se deja de escribir.
  useEffect(() => () => controlador.current?.abort(), [])

  async function enviar(pregunta: string) {
    const limpia = pregunta.trim().slice(0, MAX_PREGUNTA)
    if (!limpia || enCurso) return
    setConversacion((c) => {
      const con = preguntar(c, caso, limpia)
      return { ...con, mensajes: [...con.mensajes, { rol: 'copiloto' as const, fragmentos: [], completo: false }].slice(-MAX_MENSAJES) }
    })
    const anadir = (f?: Fragmento) =>
      setConversacion((c) => {
        const ultimo = c.mensajes.at(-1)
        if (ultimo?.rol !== 'copiloto') return c
        return { ...c, mensajes: [...c.mensajes.slice(0, -1), f ? { ...ultimo, fragmentos: [...ultimo.fragmentos, f] } : { ...ultimo, completo: true }] }
      })
    setEnCurso(true)
    const { signal } = (controlador.current = new AbortController())
    try {
      for await (const f of proveedorLocal.responder(limpia, contexto, { retardoMs: reducido ? 0 : TIEMPO_ENTRE_PARTES, senal: signal })) anadir(verificarFragmento(f, contexto))
    } catch {
      anadir({ tipo: 'aviso', texto: signal.aborted ? 'Respuesta detenida.' : 'No se ha podido contestar.' })
    }
    anadir()
    setEnCurso(false)
  }
  return {
    mensajes: conversacion.mensajes,
    enCurso,
    enviar: (pregunta: string) => void enviar(pregunta),
    parar: () => controlador.current?.abort(),
    borrar: () => setConversacion(nuevaConversacion(caso)),
  }
}
