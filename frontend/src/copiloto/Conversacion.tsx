/**
 * La conversación de un caso: las preguntas, las respuestas y el cuadro para escribir. Lo guardado se comprueba otra vez
 * al pintarlo: una cita que no exista no se enseña.
 */
import { ArrowUp, Square, X } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { useLocation } from 'react-router'

import { Boton } from '@/componentes/Boton'
import { useMovimientoReducido } from '@/componentes/datos/useMovimientoReducido'

import { useCopiloto } from './estado'
import { MAX_PREGUNTA } from './intenciones'
import { verificarFragmento, type Mensaje } from './nucleo'
import { Preguntas } from './Preguntas'
import { Respuesta } from './Respuesta'
import { resumenDelCaso, sugerencias, temas } from './respuestas'
import type { ContextoCopiloto } from './tipos'
import type { usePreguntar } from './usePreguntar'

interface Props {
  contexto: ContextoCopiloto
  charla: ReturnType<typeof usePreguntar>
  /** A página completa las preguntas van por temas: aquí al empezar y en la columna después. */
  amplia?: boolean
  /** Va antes de los mensajes. */
  children?: ReactNode
}

export function Conversacion({ contexto, charla, amplia = false, children }: Props) {
  const reducido = useMovimientoReducido()
  const { peticion, atenderPeticion, limpiarPeticion } = useCopiloto()
  const { pathname } = useLocation()
  const { mensajes, enCurso } = charla
  const lista = useRef<HTMLDivElement>(null)
  const escrita = peticion?.pregunta && !peticion.enviar ? peticion : undefined
  const [texto, setTexto] = useState(escrita?.pregunta ?? '')
  const [vista, setVista] = useState(escrita?.id)
  // La pregunta que otra página deja escrita, sin enviarla.
  if (escrita && escrita.id !== vista) {
    setVista(escrita.id)
    setTexto(escrita.pregunta)
  }
  // La que llega para contestarla.
  const atendida = useRef(0)
  const { enviar: mandar } = charla
  useEffect(() => {
    if (!peticion?.enviar || peticion.id === atendida.current) return
    atendida.current = peticion.id
    mandar(peticion.pregunta)
    atenderPeticion(peticion.id)
  }, [peticion, mandar, atenderPeticion])

  // La última pregunta sube arriba, y la respuesta se lee desde el principio: al preguntar y al volver a abrir.
  const ultima = mensajes.findLastIndex((m) => m.rol === 'usuario')
  const primeraVez = useRef(true)
  useEffect(() => {
    const suave = !primeraVez.current && !reducido
    primeraVez.current = false
    if (ultima >= 0) lista.current?.querySelector('[data-ultima]')?.scrollIntoView?.({ block: 'start', behavior: suave ? 'smooth' : 'auto' })
  }, [ultima, reducido])

  const enviar = (pregunta: string) => {
    charla.enviar(pregunta)
    setTexto('')
  }
  const alEnviar = (e: FormEvent) => {
    e.preventDefault()
    enviar(texto)
  }
  const alTeclear = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      enviar(texto)
    }
  }
  const ideas = sugerencias(contexto, pathname)
  const vacia = mensajes.length === 0
  const resumen = resumenDelCaso(contexto)

  const pintar = (m: Mensaje, n: number) =>
    m.rol === 'usuario' ? (
      <p key={n} className="entrada-mensaje ml-auto w-fit max-w-[85%] rounded-2xl bg-acento-suave px-3.5 py-2 text-sm break-words whitespace-pre-wrap">
        {m.texto}
      </p>
    ) : (
      <div key={n}>
        <Respuesta fragmentos={m.fragmentos.map((f) => verificarFragmento(f, contexto))} completa={m.completo || !enCurso || n < mensajes.length - 1} />
        {enCurso && n === mensajes.length - 1 && m.fragmentos.length === 0 && <p role="status" className="text-sm text-texto-suave">Buscando en los datos…</p>}
      </div>
    )

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={lista} role="log" aria-live="polite" aria-busy={enCurso} aria-label="Conversación" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 [container-type:size]">
        <div className="mx-auto grid max-w-3xl gap-6">
          {vacia && (
            <div className="entrada-pieza">
              <p className="text-lg font-semibold text-balance">{resumen.titulo}</p>
              {resumen.detalle && <p className="mt-1 max-w-[65ch] text-texto-suave">{resumen.detalle}</p>}
            </div>
          )}
          {children}
          {vacia &&
            (amplia ? (
              <Preguntas temas={temas(contexto)} alPreguntar={enviar} className="grid gap-x-8 gap-y-6 sm:grid-cols-2" />
            ) : (
              <ul aria-label="Preguntas sugeridas" className="entrada-escalonada grid justify-items-start gap-2">
                {ideas.map((s, n) => (
                  <li key={s} style={{ '--i': n } as CSSProperties}>
                    <Boton tamano="menor" onClick={() => enviar(s)}>{s}</Boton>
                  </li>
                ))}
              </ul>
            ))}
          {mensajes.slice(0, Math.max(ultima, 0)).map(pintar)}
          {ultima >= 0 && (
            // Tan alta como la lista, para que la pregunta pueda subir hasta arriba aunque la respuesta sea corta.
            <div data-ultima className="grid min-h-[calc(100cqh-2rem)] scroll-mt-4 content-start gap-6">
              {mensajes.slice(ultima).map((m, n) => pintar(m, ultima + n))}
            </div>
          )}
        </div>
      </div>
      <form onSubmit={alEnviar} className="border-t border-borde px-4 py-3">
        <div className="mx-auto max-w-3xl">
          {!vacia && !amplia && (
            <ul aria-label="Preguntas sugeridas" className="-mx-1 mb-2.5 flex gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]">
              {ideas.slice(0, 4).map((s) => (
                <li key={s}>
                  <Boton tamano="menor" onClick={() => enviar(s)} className="h-7 px-2 text-xs">{s}</Boton>
                </li>
              ))}
            </ul>
          )}
          {contexto.seleccion && (
            <p className="mb-1.5 flex items-center gap-1 text-xs text-texto-suave">
              <span className="truncate">Sobre «{contexto.seleccion.etiqueta}»</span>
              {peticion?.seleccion && (
                <button type="button" onClick={limpiarPeticion} aria-label="Dejar de hablar de lo elegido" className="grid size-5 shrink-0 cursor-pointer place-items-center rounded hover:bg-superficie-hundida hover:text-texto">
                  <X className="size-3.5" aria-hidden />
                </button>
              )}
            </p>
          )}
          <div className="flex items-end gap-2 rounded-lg border border-borde bg-superficie p-1 pl-3 focus-within:border-acento">
            <textarea
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={alTeclear}
              maxLength={MAX_PREGUNTA}
              rows={1}
              aria-label="Pregunta"
              placeholder="Escribe una pregunta"
              className="max-h-32 min-w-0 flex-1 resize-none bg-transparent py-1.5 text-sm outline-none [field-sizing:content] placeholder:text-texto-suave"
            />
            {enCurso ? (
              <Boton tamano="icono" aria-label="Detener" onClick={charla.parar} className="size-8 rounded-md"><Square aria-hidden /></Boton>
            ) : (
              <Boton type="submit" tono="principal" tamano="icono" aria-label="Enviar" disabled={!texto.trim()} className="size-8 rounded-md"><ArrowUp aria-hidden /></Boton>
            )}
          </div>
          <p className="mt-2 text-xs text-texto-suave">Consulta y avisa. No ejecuta nada.</p>
        </div>
      </form>
    </div>
  )
}
