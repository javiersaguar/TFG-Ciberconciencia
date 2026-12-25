/** Cuánto hay detrás del titular: de todo lo que se registró a los equipos que cayeron. */
import { ChevronRight } from 'lucide-react'
import { Fragment, type CSSProperties } from 'react'
import { Link } from 'react-router'

import type { Actividad } from '@/dominio/actividad'
import type { Escenario } from '@/dominio/escenario'
import type { Incidente } from '@/dominio/incidente'
import { duracion, miles } from '@/dominio/texto'
import { useEnlace } from '@/estado/useCaso'

import { caidas } from './minutos'

export function Embudo({ e, actividad, incidentes, caso }: { e: Escenario; actividad: Actividad; incidentes: readonly Incidente[]; caso: string }) {
  const enlace = useEnlace()
  const eventos = actividad.minutos.reduce((s, m) => s + m.eventos, 0)
  const conIncidente = actividad.alertas.filter((a) => a.incidentes.length > 0).length
  const tomados = caidas(e).length
  const pasos = [
    { a: '/grafo', cifra: eventos, nombre: 'eventos', detalle: `en ${duracion(e.fin - e.inicio)}` },
    { a: '/alertas', cifra: actividad.alertas.length, nombre: 'alertas', detalle: `${miles(conIncidente)} son prueba de un incidente` },
    { a: '/incidentes', cifra: incidentes.length, nombre: 'incidentes', detalle: 'lo que hay que revisar' },
    { a: '/ataque', cifra: tomados, nombre: 'equipos tomados', detalle: `de ${e.equipos.filter((x) => x.interno && x.vigilado).length} vigilados` },
  ]
  return (
    <section aria-label="De los eventos a los equipos tomados" className="border-y border-borde py-1">
      <ol className="entrada-escalonada grid grid-cols-2 @min-[56rem]:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr] @min-[56rem]:items-center">
        {pasos.map((p, i) => (
          <Fragment key={p.nombre}>
            {i > 0 && (
              <li aria-hidden className="hidden @min-[56rem]:block">
                <ChevronRight className="size-5 text-borde-fuerte" />
              </li>
            )}
            <li style={{ '--i': i } as CSSProperties}>
              <Link to={enlace(p.a, { caso })} className="group block rounded-lg px-3 py-3 transition-colors duration-150 hover:bg-superficie/70">
                <span className="cifra text-2xl font-semibold tracking-tight">{miles(p.cifra)}</span> <span className="text-lg font-medium group-hover:text-acento @max-[34rem]:block">{p.nombre}</span>
                <span className="block text-sm text-texto-suave">{p.detalle}</span>
              </Link>
            </li>
          </Fragment>
        ))}
      </ol>
    </section>
  )
}
