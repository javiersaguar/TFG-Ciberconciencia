/**
 * Lo más importante en una frase, con la red del ataque en 3D al lado.
 *
 * La maqueta llega cuando el navegador ha terminado con lo demás, porque pesa. La primera vez que se abre un ataque se
 * ve cómo se fue tomando la red, en el orden en que pasó; después sale ya como quedó. Sin gráfica se queda el texto.
 */
import { lazy, Suspense, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'

import { BotonEnlace } from '@/componentes/Boton'
import { useMovimientoReducido } from '@/componentes/datos/useMovimientoReducido'
import { cambios } from '@/componentes/tiempo/marcas'
import { useAncho } from '@/componentes/useAncho'
import type { Actividad } from '@/dominio/actividad'
import type { Escenario } from '@/dominio/escenario'
import type { Evidencia } from '@/dominio/incidente'
import { hitoEn, relato } from '@/dominio/relato'
import { useAnalisis } from '@/estado/useAnalisis'
import { useEnlace } from '@/estado/useCaso'
import { cn } from '@/lib/utils'
import { hayWebGL } from '@/paginas/conciencia/webgl'
import { vistaReal } from '@/paginas/red/vista'

import { portada } from './portada'

const Maqueta = lazy(() => import('@/paginas/red/escena/Maqueta'))

/** Desde este ancho (56rem) el texto va a la izquierda, encima del lienzo. Más abajo, el dibujo va después. */
const AL_LADO_DESDE = 896
const AL_LADO = { izquierda: 520, derecha: 20, arriba: 78, abajo: 34 }
const HOLGADO_DESDE = 544
const DEBAJO = { izquierda: 108, derecha: 20, arriba: 62, abajo: 30 }
const ESTRECHO = { izquierda: 64, derecha: 12, arriba: 46, abajo: 24 }
const SIN_CABLES = { alertas: false, conexiones: false, posibles: true }

interface Props {
  e: Escenario
  actividad: Actividad
  /** Mientras no llegan, la red espera. */
  evidencias: ReadonlyMap<string, Evidencia> | undefined
}

export function Portada({ e, actividad, evidencias }: Props) {
  const enlace = useEnlace()
  const [ref, ancho] = useAncho<HTMLElement>()
  const { punto, plan } = useAnalisis(e, e.fin)
  const { titulo, detalle, medidas } = portada(e, punto, plan)
  const [conRed, setConRed] = useState(hayWebGL)
  const listo = useOcioso(conRed)
  return (
    <section ref={ref} aria-labelledby="titular" className={cn('relative', conRed && '@min-[56rem]:min-h-[26rem]')}>
      <div className={cn('entrada-escalonada relative z-1 grid content-center gap-3 py-2', conRed && 'pointer-events-none @min-[56rem]:min-h-[26rem] @min-[56rem]:max-w-[27rem]')}>
        <h2 id="titular" style={{ '--i': 0 } as CSSProperties} className="text-3xl leading-[1.12] tracking-tight text-balance">
          {titulo}
        </h2>
        <p style={{ '--i': 1 } as CSSProperties} className="text-lg text-pretty text-texto-suave">
          {detalle}
        </p>
        {medidas && (
          <p style={{ '--i': 2 } as CSSProperties} className="text-lg text-pretty">
            {medidas}
          </p>
        )}
        <div style={{ '--i': 3 } as CSSProperties} className="pointer-events-auto mt-2 flex flex-wrap gap-2">
          <BotonEnlace tono="principal" to={enlace('/conciencia')}>
            Ver la red
          </BotonEnlace>
          <BotonEnlace to={enlace('/respuesta')}>Ver el plan</BotonEnlace>
        </div>
      </div>
      {conRed && (
        <div className="relative h-72 @min-[34rem]:h-88 @min-[56rem]:absolute @min-[56rem]:inset-x-0 @min-[56rem]:-inset-y-5 @min-[56rem]:h-auto">
          {listo && evidencias && (
            <Suspense fallback={null}>
              <Red e={e} actividad={actividad} evidencias={evidencias} ancho={ancho} alFallar={() => setConRed(false)} />
            </Suspense>
          )}
          {/* El botón ya lleva a la red: esto es la misma puerta para quien pulsa el dibujo. */}
          <Link to={enlace('/conciencia')} tabIndex={-1} aria-hidden className="absolute inset-0 @min-[56rem]:left-[27rem]" />
        </div>
      )}
    </section>
  )
}

interface PropsRed {
  e: Escenario
  actividad: Actividad
  evidencias: ReadonlyMap<string, Evidencia>
  ancho: number
  alFallar: () => void
}

function Red({ e, actividad, evidencias, ancho, alFallar }: PropsRed) {
  const { momento, contando } = useRelatoInicial(e)
  const { situacion } = useAnalisis(e, momento)
  const hitos = useMemo(() => relato(e, evidencias), [e, evidencias])
  const vista = useMemo(() => vistaReal({ escenario: e, situacion, momento, alertas: actividad.alertas, hito: hitoEn(hitos, momento) }), [e, situacion, momento, actividad, hitos])
  return (
    <div className="absolute inset-0 transition-opacity duration-500 ease-suave starting:opacity-0">
      <Maqueta vista={vista} capas={SIN_CABLES} camara={QUIETA} margen={ancho >= AL_LADO_DESDE ? AL_LADO : ancho >= HOLGADO_DESDE ? DEBAJO : ESTRECHO} breves={ancho < HOLGADO_DESDE} enMarcha={contando} alFallar={alFallar} />
    </div>
  )
}
const QUIETA = { seguir: false, girar: false }

/** Lo que tarda cada cambio al contar el ataque. */
const PASO_MS = 760

/** Recorre una vez los momentos en los que cambió lo que se sabía, y se queda en el final. */
function useRelatoInicial(e: Escenario): { momento: number; contando: boolean } {
  const quieto = useMovimientoReducido()
  const paradas = useMemo(() => [e.inicio, ...cambios(e)], [e])
  const [i, setI] = useState(() => (quieto || yaVisto(e.id) ? paradas.length - 1 : 0))
  const contando = i < paradas.length - 1
  useEffect(() => {
    if (!contando) return recordar(e.id)
    const reloj = window.setTimeout(() => setI((n) => n + 1), PASO_MS)
    return () => window.clearTimeout(reloj)
  }, [i, contando, e.id])
  return { momento: paradas[i], contando }
}

const CLAVE = 'tfg:portada:'
function yaVisto(id: string): boolean {
  try {
    return sessionStorage.getItem(CLAVE + id) !== null
  } catch {
    return false
  }
}
function recordar(id: string): void {
  try {
    sessionStorage.setItem(CLAVE + id, '1')
  } catch {
    // Sin almacén, se vuelve a contar: no pasa nada.
  }
}

/** Cierto cuando el navegador ha terminado de pintar lo que hace falta. */
function useOcioso(activo: boolean): boolean {
  const [listo, setListo] = useState(false)
  useEffect(() => {
    if (!activo) return
    const listar = () => setListo(true)
    if (typeof requestIdleCallback !== 'function') {
      const reloj = window.setTimeout(listar, 300)
      return () => window.clearTimeout(reloj)
    }
    const aviso = requestIdleCallback(listar, { timeout: 1200 })
    return () => cancelIdleCallback(aviso)
  }, [activo])
  return listo
}
