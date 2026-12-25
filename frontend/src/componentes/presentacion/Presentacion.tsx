/**
 * Modo presentación: una tarjeta que recorre el guion (`guion.ts`) por el propio portal. Se activa con `?presentacion=1`
 * o desde Ctrl+K («Iniciar la presentación»); con las flechas se cambia de paso y con Esc se sale.
 *
 * No bloquea nada: la página se puede usar debajo. Resalta lo que cuenta el paso y lo trae a la vista; si no lo
 * encuentra, el paso se enseña sin resalte. En el del Copiloto abre el panel con una pregunta escrita, sin enviarla, y lo
 * cierra al salir de ese paso.
 */
import { ArrowLeft, ArrowRight, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'

import { Boton } from '@/componentes/Boton'
import { useCopiloto } from '@/copiloto/estado'
import { cn } from '@/lib/utils'

import { PARAMETRO, pasoDeUrl, PASOS, rutaDePaso } from './guion'

const CLASE_FOCO = 'presentacion-foco'
/** Lo que se resalta puede tardar en aparecer: la página y sus datos se descargan aparte. */
const ESPERA_MAXIMA_MS = 20_000
/** Alto aproximado de la tarjeta más su margen. */
const ALTO_TARJETA_PX = 240

/** Donde se escribe, las teclas son para escribir. Las flechas, además, mueven la barra del tiempo y los segmentos. */
const CAMPOS = 'input, textarea, select, [contenteditable="true"]'
const CON_FLECHAS = `${CAMPOS}, [role="slider"], [role="radiogroup"]`

export default function Presentacion() {
  const [parametros] = useSearchParams()
  const { pathname, search } = useLocation()
  const navegar = useNavigate()
  const { abrir, cerrar } = useCopiloto()
  const copilotoAbiertoAqui = useRef(false)
  // La tarjeta va abajo salvo que tape lo que se resalta: entonces, arriba.
  const [arriba, setArriba] = useState(false)

  const numero = pasoDeUrl(parametros.get(PARAMETRO), PASOS.length)
  const paso = numero ? PASOS[numero - 1] : null

  // Con solo `?presentacion=1` escrito a mano, la tarjeta hablaría de una página o de un ataque que no se están viendo.
  const suelta = paso !== null && numero !== null && parametros.size === 1 && rutaDePaso(paso, numero) !== `${pathname}${search}`
  useEffect(() => {
    if (suelta && paso && numero) navegar(rutaDePaso(paso, numero), { replace: true })
  }, [suelta, paso, numero, navegar])

  const ir = useCallback((n: number) => navegar(rutaDePaso(PASOS[n - 1], n)), [navegar])
  const salir = useCallback(() => {
    const resto = new URLSearchParams(search)
    resto.delete(PARAMETRO)
    const consulta = resto.toString()
    navegar(consulta ? `${pathname}?${consulta}` : pathname)
  }, [navegar, pathname, search])

  // El Copiloto se abre al entrar en su paso y se cierra al salir de él, solo si lo abrió la presentación.
  useEffect(() => {
    if (paso?.accion === 'abrir-copiloto') {
      abrir({ caso: 'dia1', pregunta: '¿Qué debería vigilar?', enviar: false })
      copilotoAbiertoAqui.current = true
    } else if (copilotoAbiertoAqui.current) {
      cerrar()
      copilotoAbiertoAqui.current = false
    }
  }, [paso, abrir, cerrar])
  useEffect(
    () => () => {
      if (copilotoAbiertoAqui.current) cerrar()
    },
    [cerrar],
  )

  useEffect(() => {
    if (!paso?.foco) return
    let elemento: Element | null = null
    const inicio = Date.now()
    // Al llegar los datos, la página cambia el esqueleto por la pieza de verdad: el resalte tiene que pasar a ella.
    const buscar = () => {
      const visto = document.querySelector(paso.foco!)
      if (!visto || (visto === elemento && visto.classList.contains(CLASE_FOCO))) return
      const yaColocado = visto === elemento
      elemento?.classList.remove(CLASE_FOCO)
      elemento = visto
      elemento.classList.add(CLASE_FOCO)
      if (yaColocado) return
      let caja = elemento.getBoundingClientRect()
      if (caja.top < 0 || caja.bottom > window.innerHeight) {
        // Lo que no cabe entero se enseña desde el principio, no por la mitad.
        const cabe = caja.height < window.innerHeight - ALTO_TARJETA_PX
        if (cabe || caja.top < 0 || caja.top > window.innerHeight / 2) elemento.scrollIntoView({ block: cabe ? 'center' : 'start', behavior: 'auto' })
        caja = elemento.getBoundingClientRect()
      }
      // Solo sube si lo que se resalta cabe por debajo de la tarjeta y se cruza con ella: un panel lateral no le estorba.
      const [izquierda, derecha] = [window.innerWidth / 2 - 304, window.innerWidth / 2 + 304]
      setArriba(caja.bottom > window.innerHeight - ALTO_TARJETA_PX && caja.top > ALTO_TARJETA_PX && caja.left < derecha && caja.right > izquierda)
    }
    // La primera búsqueda va en el siguiente turno, y luego cada 150 ms mientras la página puede seguir cargando.
    const id = window.setInterval(() => {
      buscar()
      if (Date.now() - inicio > ESPERA_MAXIMA_MS) window.clearInterval(id)
    }, 150)
    const primero = window.setTimeout(buscar, 0)
    return () => {
      window.clearInterval(id)
      window.clearTimeout(primero)
      elemento?.classList.remove(CLASE_FOCO)
      setArriba(false)
    }
  }, [paso, pathname])

  // Las flechas y Esc no estorban a lo que se escribe ni a un diálogo abierto (Ctrl+K).
  useEffect(() => {
    if (!numero) return
    const alPulsar = (e: KeyboardEvent) => {
      const suya = e.target instanceof Element && e.target.closest(e.key === 'Escape' ? CAMPOS : CON_FLECHAS)
      if (e.ctrlKey || e.metaKey || e.altKey || suya || document.querySelector('[role="dialog"]')) return
      if (e.key === 'ArrowRight' && numero < PASOS.length) ir(numero + 1)
      else if (e.key === 'ArrowLeft' && numero > 1) ir(numero - 1)
      else if (e.key === 'Escape') salir()
      else return
      // Ya está atendida: que el resto del portal no la use además para lo suyo.
      e.preventDefault()
      e.stopPropagation()
    }
    window.addEventListener('keydown', alPulsar, { capture: true })
    return () => window.removeEventListener('keydown', alPulsar, { capture: true })
  }, [numero, ir, salir])

  if (!paso || !numero) return null

  return (
    <section
      aria-label="Presentación"
      aria-roledescription="presentación guiada"
      className={cn('entrada-mensaje fixed left-1/2 z-50 w-[min(38rem,calc(100vw-1.5rem))] -translate-x-1/2 rounded-2xl border border-borde bg-superficie p-5 pt-3 shadow-flotante', arriba ? 'top-14' : 'bottom-4 max-md:bottom-[4.75rem]')}
    >
      <div className="flex items-center gap-3">
        <ol className="flex flex-1 gap-1" aria-label="Pasos">
          {PASOS.map((p, i) => (
            <li key={p.id} className="flex-1">
              <button type="button" onClick={() => ir(i + 1)} aria-label={`Paso ${i + 1}: ${p.titulo}`} title={p.titulo} aria-current={i + 1 === numero ? 'step' : undefined} className="group block w-full cursor-pointer py-3">
                <span className={cn('block h-1 rounded-full transition-colors duration-200', i < numero ? 'bg-acento' : 'bg-borde group-hover:bg-borde-fuerte')} />
              </button>
            </li>
          ))}
        </ol>
        <Boton tono="neutro" tamano="icono" onClick={salir} aria-label="Salir de la presentación" title="Salir (Esc)" className="-mr-2">
          <X aria-hidden />
        </Boton>
      </div>
      <div key={paso.id} aria-live="polite" className="entrada-pieza mt-1">
        <h2 className="text-lg text-balance">{paso.titulo}</h2>
        <p className="mt-1.5 text-pretty">{paso.texto}</p>
      </div>
      <div className="mt-4 flex items-center gap-2">
        <p className="mr-auto text-sm text-texto-suave">
          Paso {numero} de {PASOS.length}
        </p>
        <Boton disabled={numero === 1} onClick={() => ir(numero - 1)}>
          <ArrowLeft aria-hidden />
          Anterior
        </Boton>
        {numero < PASOS.length ? (
          <Boton tono="principal" onClick={() => ir(numero + 1)}>
            Siguiente
            <ArrowRight aria-hidden />
          </Boton>
        ) : (
          <Boton tono="principal" onClick={salir}>
            Terminar
          </Boton>
        )}
      </div>
    </section>
  )
}
