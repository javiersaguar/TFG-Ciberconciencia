/** Cuándo saltaron las alertas y de qué nivel, con el momento en que cae cada equipo. */
import type { CSSProperties } from 'react'
import { Link } from 'react-router'

import { ENLACE, FONDO_NIVEL } from '@/componentes/clases'
import { Lamina } from '@/componentes/Lamina'
import { Pista } from '@/componentes/Pista'
import { porMinuto, repartoPorNivel, type AlertaSuelta, type Minuto } from '@/dominio/actividad'
import type { Escenario } from '@/dominio/escenario'
import { NIVELES, NOMBRE_NIVEL } from '@/dominio/incidente'
import { horaCorta, miles, porciento } from '@/dominio/texto'
import { useEnlace } from '@/estado/useCaso'
import { cn } from '@/lib/utils'

import { caidas, escalones } from './minutos'

const MINUTO = 60_000
const cuantas = (n: number) => (n === 1 ? '1 alerta' : `${miles(n)} alertas`)

export function Alertas({ e, alertas }: { e: Escenario; alertas: readonly AlertaSuelta[] }) {
  const enlace = useEnlace()
  const minutos = porMinuto(alertas, e.inicio, e.fin)
  const niveles = repartoPorNivel(alertas)
  const marcas = escalones(Math.max(...minutos.map((m) => m.total)))
  const tope = marcas[marcas.length - 1]
  const primero = minutos[0].en
  /** Dónde cae un momento, de 0 a 100. */
  const donde = (t: number) => ((t - primero) / (minutos.length * MINUTO)) * 100
  return (
    <Lamina
      titulo="Alertas por minuto"
      id="titulo-alertas-minuto"
      accion={
        <Link to={enlace('/cronologia')} className={ENLACE}>
          Ver la cronología
        </Link>
      }
    >
      <div className="@container">
        <div aria-hidden className="relative ml-8 pt-6">
          <div className="relative h-52">
            {marcas.map((n) => (
              <span key={n} className="absolute inset-x-0 border-t border-borde" style={{ bottom: `${(n / tope) * 100}%` }}>
                <span className="cifra absolute top-0 right-full -translate-y-1/2 pr-2 text-xs text-texto-suave">{miles(n)}</span>
              </span>
            ))}
            <div className="absolute inset-0 flex items-end">
              {minutos.map((m, i) => (
                <Columna key={m.en} m={m} i={i} tope={tope} a={enlace('/cronologia', { desde: horaCorta(m.en), hasta: horaCorta(m.en + MINUTO) })} />
              ))}
            </div>
            {caidas(e).map((c) => (
              <span key={c.equipo} className="pointer-events-none absolute -top-6 bottom-0 border-l border-peligro/70" style={{ left: `${donde(c.en)}%` }}>
                <span className={cn('absolute top-0 text-xs font-medium whitespace-nowrap text-peligro', donde(c.en) > 85 ? 'right-1.5' : 'left-1.5')}>
                  <span className="@max-md:hidden">{c.como} </span>
                  {c.equipo}
                </span>
              </span>
            ))}
          </div>
          <div className="relative h-6">
            {minutos.map((m) => {
              const minuto = new Date(m.en).getUTCMinutes()
              if (minuto % 5) return null
              return (
                <span key={m.en} className={cn('cifra absolute top-1.5 -translate-x-1/2 text-xs text-texto-suave', minuto % 10 && '@max-md:hidden')} style={{ left: `${donde(m.en)}%` }}>
                  {horaCorta(m.en)}
                </span>
              )
            })}
          </div>
        </div>
      </div>
      <table className="sr-only">
        <caption>Alertas de cada minuto por nivel</caption>
        <thead>
          <tr>
            <th scope="col">Hora</th>
            {niveles.map(({ nivel }) => (
              <th key={nivel} scope="col">
                {NOMBRE_NIVEL[nivel]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {minutos
            .filter((m) => m.total > 0)
            .map((m) => (
              <tr key={m.en}>
                <th scope="row">{horaCorta(m.en)}</th>
                {niveles.map(({ nivel }) => (
                  <td key={nivel}>{m.porNivel[nivel]}</td>
                ))}
              </tr>
            ))}
        </tbody>
      </table>
      <ul aria-label="Alertas de cada nivel" className="mt-4 flex flex-wrap gap-x-6 gap-y-1.5 text-sm">
        {niveles.map(({ nivel, alertas: n }) => (
          <li key={nivel} className="flex items-center gap-2">
            <span aria-hidden className={cn('size-3 shrink-0 rounded-[3px]', FONDO_NIVEL[nivel])} />
            {NOMBRE_NIVEL[nivel]}
            <span className="cifra font-medium">{miles(n)}</span>
            <span className="cifra text-texto-suave">{porciento(n / alertas.length)}</span>
          </li>
        ))}
      </ul>
    </Lamina>
  )
}

function Columna({ m, i, tope, a }: { m: Minuto; i: number; tope: number; a: string }) {
  // De abajo arriba, lo más grave primero: así se compara entre minutos sin que lo leve lo desplace.
  const tramos = NIVELES.filter((n) => m.porNivel[n] > 0)
  const columna = (
    <Link to={a} tabIndex={-1} className="group flex h-full min-w-0 flex-1 cursor-pointer flex-col justify-end px-px hover:bg-superficie-hundida/60">
      <span className="barra-crece flex flex-col-reverse gap-px overflow-hidden rounded-t-[3px]" style={{ height: `${(m.total / tope) * 100}%`, '--i': i } as CSSProperties}>
        {tramos.map((n) => (
          <span key={n} className={cn('block min-h-px w-full', FONDO_NIVEL[n])} style={{ flexGrow: m.porNivel[n] }} />
        ))}
      </span>
    </Link>
  )
  if (m.total === 0) return columna
  return (
    <Pista
      texto={
        <>
          <span className="cifra block">
            {horaCorta(m.en)}, {cuantas(m.total)}
          </span>
          {tramos.map((n) => (
            <span key={n} className="cifra flex justify-between gap-4 font-normal">
              {NOMBRE_NIVEL[n]} <span>{miles(m.porNivel[n])}</span>
            </span>
          ))}
        </>
      }
    >
      {columna}
    </Pista>
  )
}
