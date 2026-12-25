/**
 * ¿Cómo de bien funciona Zenit? Seis preguntas con su cifra a la izquierda y, a la derecha, la respuesta entera: el
 * resultado, con qué se compara y qué falta por medir.
 */
import { ArrowLeft } from 'lucide-react'
import type { ComponentType } from 'react'
import { Link } from 'react-router'

import { useEvaluacion } from '@/api/evaluacion'
import { Fallo } from '@/componentes/Aviso'
import { BotonEnlace } from '@/componentes/Boton'
import { Huecos } from '@/componentes/Cargando'
import type { Evaluacion } from '@/dominio/evaluacion'
import { useEnlace, useParametros } from '@/estado/useCaso'
import { cn } from '@/lib/utils'

import { Deteccion } from './Deteccion'
import { Incidentes } from './Incidentes'
import { Modelos } from './Modelos'
import { leerVista, preguntas, type Vista } from './preguntas'
import { Prioridad } from './Prioridad'
import { Ritmo } from './Ritmo'
import { Rutas } from './Rutas'

const RESPUESTA: Record<Vista, ComponentType<{ evaluacion: Evaluacion }>> = { deteccion: Deteccion, incidentes: Incidentes, prioridad: Prioridad, rutas: Rutas, modelos: Modelos, ritmo: Ritmo }

export default function PaginaEvaluacion() {
  const consulta = useEvaluacion()
  if (consulta.isError) return <Fallo error={consulta.error} reintentar={() => void consulta.refetch()} />
  if (!consulta.data) {
    return (
      <div role="status" className="grid gap-6 lg:grid-cols-[19rem_minmax(0,1fr)]">
        <span className="sr-only">Cargando la evaluación</span>
        <Huecos alturas={[78, 78, 78, 78, 78, 78]} className="gap-1.5" />
        <Huecos alturas={[84, 640]} className="gap-6 max-lg:hidden" />
      </div>
    )
  }
  return <Contenido evaluacion={consulta.data} />
}

function Contenido({ evaluacion }: { evaluacion: Evaluacion }) {
  const [params] = useParametros()
  const enlace = useEnlace()
  const pedida = leerVista(params.get('ver'))
  // En el escritorio siempre hay una respuesta a la vista; en el móvil, primero la lista.
  const vista = pedida ?? 'deteccion'
  const Respuesta = RESPUESTA[vista]
  return (
    <div className="mx-auto grid max-w-[84rem] items-start gap-x-8 gap-y-6 lg:grid-cols-[19rem_minmax(0,1fr)]">
      <nav aria-label="Qué se ha medido" className={cn('lg:sticky lg:top-[4.5rem]', pedida && 'max-lg:hidden')}>
        <ul className="grid gap-1.5">
          {preguntas(evaluacion).map((p) => (
            <li key={p.vista}>
              <Link
                to={enlace(`/evaluacion?ver=${p.vista}`)}
                aria-current={p.vista === vista ? 'true' : undefined}
                className={cn(
                  'pulsable block rounded-xl border px-4 py-3',
                  p.vista === vista ? 'border-borde bg-superficie lg:shadow-tarjeta' : 'border-transparent hover:bg-superficie-hundida/70 max-lg:border-borde max-lg:bg-superficie',
                )}
              >
                <span className="block font-medium">{p.pregunta}</span>
                <span className="mt-0.5 block text-sm text-texto-suave">
                  <strong className={cn('cifra mr-1 text-xl font-semibold tracking-tight', p.vista === vista ? 'text-acento' : 'text-texto')}>{p.cifra}</strong> {p.texto}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <article key={vista} className={cn('entrada-pieza grid min-w-0 gap-6', !pedida && 'max-lg:hidden')}>
        <BotonEnlace to={enlace('/evaluacion')} tono="neutro" tamano="menor" className="-mb-2 -ml-2.5 justify-self-start lg:hidden">
          <ArrowLeft aria-hidden />
          Resultados
        </BotonEnlace>
        <Respuesta evaluacion={evaluacion} />
      </article>
    </div>
  )
}
