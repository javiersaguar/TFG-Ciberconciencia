/** Cómo va el TFG: qué está cerrado y dónde verlo, qué queda y para cuándo, y de quién son los datos. */
import { ArrowRight, ArrowUpRight, Check, CircleDashed } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { ENLACE } from '@/componentes/clases'
import { Hallazgo } from '@/componentes/Hallazgo'
import { Lamina } from '@/componentes/Lamina'
import { dia, diaCorto } from '@/dominio/texto'
import { useEnlace } from '@/estado/useCaso'
import { cn } from '@/lib/utils'

import { calendario, CERRADAS, cuanto, diasHasta, EN_CURSO, ENTREGAS, FUENTES, PENDIENTES, type Hito, type Mes } from './fases'

const TOTAL = CERRADAS.length + EN_CURSO.length + PENDIENTES.filter((p) => !p.extra).length
const EN_LETRA = ['Ninguna', 'Una', 'Dos', 'Tres', 'Cuatro', 'Cinco', 'Seis', 'Siete', 'Ocho', 'Nueve', 'Diez']
const ms = (fecha: string) => Date.parse(`${fecha}T12:00:00Z`)

export default function PaginaProyecto() {
  const [hoy] = useState(() => new Date().toISOString().slice(0, 10))
  const siguiente = ENTREGAS.find((e) => diasHasta(e.fecha, hoy) >= 0)
  return (
    <div className="mx-auto grid max-w-[84rem] gap-6">
      <Hallazgo titulo={`${EN_LETRA[CERRADAS.length]} de las ${EN_LETRA[TOTAL].toLowerCase()} fases están cerradas`}>
        El sistema detecta, razona y ordena de principio a fin. Queda terminar de medirlo, este portal y parte de la memoria.
        {siguiente && ` La próxima entrega es ${cuanto(diasHasta(siguiente.fecha, hoy))}: ${siguiente.titulo}.`}
      </Hallazgo>
      <Lamina titulo="Calendario">
        <Calendario hoy={hoy} />
      </Lamina>
      <div className="grid gap-4 lg:grid-cols-3">
        {EN_CURSO.map((f) => (
          <Curso key={f.id} fase={f} />
        ))}
        <Lamina titulo="Por hacer">
          <ul className="grid gap-3.5 text-sm">
            {PENDIENTES.map((p) => (
              <li key={p.id}>
                <p className="font-medium">
                  {p.titulo}
                  {p.extra && <span className="ml-2 font-normal text-texto-suave">fuera del MVP</span>}
                </p>
                <p className="text-texto-suave">{p.detalle}</p>
              </li>
            ))}
          </ul>
        </Lamina>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Lamina titulo="Cerradas" detalle="Cada una se puede ver funcionando en el portal.">
          <Cerradas />
        </Lamina>
        <Lamina titulo="De quién son los datos">
          <Fuentes />
        </Lamina>
      </div>
    </div>
  )
}

const mesCorto = (clave: string) => new Date(`${clave}-01T12:00:00Z`).toLocaleDateString('es-ES', { month: 'short', timeZone: 'UTC' })
const mesLargo = (clave: string) => new Date(`${clave}-01T12:00:00Z`).toLocaleDateString('es-ES', { month: 'long', year: 'numeric', timeZone: 'UTC' })

/** Doce meses en una línea. En estrecho, solo los meses en los que pasa algo, uno debajo de otro. */
function Calendario({ hoy }: { hoy: string }) {
  const meses = calendario()
  const desde = ms(`${meses[0].clave}-01`)
  const hasta = ms('2027-07-01')
  const x = (fecha: string) => `${Math.min(100, Math.max(0, ((ms(fecha) - desde) / (hasta - desde)) * 100))}%`
  return (
    <>
      <div className="relative mx-1 mt-7 mb-3 h-1 max-lg:hidden" aria-hidden>
        <span className="absolute inset-0 rounded-full bg-superficie-hundida" />
        <span className="barra-ancha absolute inset-y-0 left-0 rounded-full bg-acento" style={{ width: x(hoy) }} />
        {meses
          .flatMap((m) => m.hitos)
          .map((h) => (
            <span
              key={h.titulo}
              className={cn('absolute top-1/2 size-3 -translate-1/2 rounded-full border-2 bg-superficie', ms(h.fecha) <= ms(hoy) ? 'border-acento' : 'border-borde-fuerte')}
              style={{ left: x(h.fecha) }}
            />
          ))}
        <span className="absolute bottom-3 -translate-x-1/2 text-xs font-semibold text-acento-fuerte" style={{ left: x(hoy) }}>
          hoy
        </span>
      </div>
      <ol className="grid gap-x-3 gap-y-4 text-sm lg:grid-cols-12">
        {meses.map((m) => (
          <MesDelCurso key={m.clave} mes={m} hoy={hoy} />
        ))}
      </ol>
    </>
  )
}

function MesDelCurso({ mes: m, hoy }: { mes: Mes; hoy: string }) {
  const actual = hoy.startsWith(m.clave)
  return (
    <li className={cn('min-w-0', m.hitos.length === 0 && 'max-lg:hidden')} aria-current={actual ? 'date' : undefined}>
      <p className={cn('text-xs', actual ? 'font-semibold text-acento-fuerte' : 'text-texto-suave')}>
        <span className="lg:hidden">{mesLargo(m.clave)}</span>
        <span className="max-lg:hidden" aria-hidden>
          {mesCorto(m.clave)}
          {(m.clave.endsWith('-01') || m.clave === '2026-07') && ` ${m.clave.slice(0, 4)}`}
        </span>
      </p>
      <ul className="mt-1 grid gap-1">
        {m.hitos.map((h) => (
          <Punto key={h.titulo} hito={h} pasado={ms(h.fecha) <= ms(hoy)} />
        ))}
      </ul>
    </li>
  )
}

function Punto({ hito: h, pasado }: { hito: Hito; pasado: boolean }) {
  return (
    <li className={cn('leading-snug [overflow-wrap:anywhere]', h.entrega && 'font-medium')} title={dia(ms(h.fecha))}>
      {h.titulo}
      <span className="sr-only">, {pasado ? `cerrado el ${dia(ms(h.fecha))}` : `para el ${dia(ms(h.fecha))}`}</span>
    </li>
  )
}

function Curso({ fase: f }: { fase: (typeof EN_CURSO)[number] }) {
  return (
    <Lamina titulo={f.titulo} accion={<IrA a={f.ver.a} texto="Ver" titulo={f.ver.texto} />}>
      <div className="grid gap-x-8 gap-y-4 text-sm sm:max-lg:grid-cols-2">
        <div>
          <h4 className="text-xs text-texto-suave">Hecho</h4>
          <ul className="mt-2 grid gap-2">
            {f.hecho.map((h) => (
              <li key={h} className="flex gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-ok" aria-hidden />
                {h}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h4 className="text-xs text-texto-suave">Falta</h4>
          <ul className="mt-2 grid gap-2">
            {f.falta.map((h) => (
              <li key={h} className="flex gap-2">
                <CircleDashed className="mt-0.5 size-4 shrink-0 text-texto-suave" aria-hidden />
                {h}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Lamina>
  )
}

function IrA({ a, texto, titulo }: { a: string; texto: string; titulo: string }) {
  const enlace = useEnlace()
  return (
    <Link to={enlace(a)} className={cn(ENLACE, 'inline-flex shrink-0 items-center gap-1 text-sm')} aria-label={texto === titulo ? undefined : `${texto} ${titulo}`}>
      {texto}
      <ArrowRight className="size-3.5" aria-hidden />
    </Link>
  )
}

function Cerradas() {
  return (
    <ol className="grid gap-4 text-sm">
      {[...CERRADAS].reverse().map((c) => (
        <li key={c.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 gap-y-0.5">
          <h4 className="font-medium">{c.titulo}</h4>
          <time dateTime={c.fecha} className="cifra text-right text-texto-suave">
            {diaCorto(ms(c.fecha))}
          </time>
          <p className="text-pretty text-texto-suave">{c.logro}</p>
          {c.ver && (
            <span className="text-right whitespace-nowrap">
              <IrA a={c.ver.a} texto={c.ver.texto} titulo={c.ver.texto} />
            </span>
          )}
        </li>
      ))}
    </ol>
  )
}

function Fuentes() {
  return (
    <>
      <ul className="grid gap-3 text-sm">
        {FUENTES.map((f) => (
          <li key={f.nombre}>
            <a href={f.url} target="_blank" rel="noopener noreferrer" className={cn(ENLACE, 'inline-flex items-center gap-1 text-texto')}>
              {f.nombre}
              <ArrowUpRight className="size-3.5 text-texto-suave" aria-hidden />
            </a>
            <p className="text-texto-suave">
              {f.uso}. {f.licencia}.
            </p>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-texto-suave" lang="en">
        © 2026 The MITRE Corporation. This work is reproduced and distributed with the permission of The MITRE Corporation.
      </p>
    </>
  )
}
