/** Qué intentaba el atacante en cada equipo: las alertas por táctica de ATT&CK, en el orden de un ataque. */
import { Link } from 'react-router'

import { ENLACE } from '@/componentes/clases'
import { Lamina } from '@/componentes/Lamina'
import { porTacticaYEquipo, type AlertaSuelta } from '@/dominio/actividad'
import { TACTICA_ES } from '@/dominio/cobertura'
import type { Escenario } from '@/dominio/escenario'
import { miles } from '@/dominio/texto'
import { useEnlace } from '@/estado/useCaso'
import { cn } from '@/lib/utils'

const CALOR = ['', 'bg-calor-1', 'bg-calor-2', 'bg-calor-3', 'bg-calor-4', 'bg-calor-5 text-sobre-acento'] as const
/** De uno a cinco. En escala logarítmica: si no, un equipo con cientos apaga a los demás. */
const calor = (n: number, maximo: number) => CALOR[Math.max(1, Math.ceil((5 * Math.log1p(n)) / Math.log1p(maximo)))]

const ORDEN = Object.keys(TACTICA_ES)

export function Tacticas({ e, alertas, caso }: { e: Escenario; alertas: readonly AlertaSuelta[]; caso: string }) {
  const enlace = useEnlace()
  const cuantas = (equipo: string) => alertas.filter((a) => a.equipo === equipo).length
  const equipos = e.equipos
    .filter((x) => x.vigilado)
    .map((x) => x.nombre)
    .sort((a, b) => cuantas(b) - cuantas(a))
  const mapa = porTacticaYEquipo(alertas, equipos)
  const filas = mapa.tacticas.map((t, i) => ({ nombre: TACTICA_ES[t] ?? t, orden: ORDEN.indexOf(t), celdas: mapa.celdas[i], a: true })).sort((a, b) => a.orden - b.orden)
  if (mapa.sinTactica.some((n) => n > 0)) filas.push({ nombre: 'Sin táctica', orden: Infinity, celdas: mapa.sinTactica, a: false })
  return (
    <Lamina
      titulo="Qué intentaba en cada equipo"
      detalle="Alertas por táctica de ATT&CK. Las que tienen varias cuentan en cada una."
      accion={
        <Link to={enlace('/attack', { caso })} className={cn(ENLACE, 'whitespace-nowrap')}>
          Ver la matriz
        </Link>
      }
    >
      <div className="-mx-1 overflow-x-auto px-1">
        <table className="w-full min-w-[25rem] table-fixed border-separate border-spacing-[3px] text-sm">
          <colgroup>
            <col className="w-[34%]" />
          </colgroup>
          <thead>
            <tr>
              <td />
              {equipos.map((x) => (
                <th key={x} scope="col" className="truncate pb-1 font-medium text-texto-suave">
                  {x}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.nombre}>
                <th scope="row" className={cn('sticky left-0 z-1 truncate bg-superficie pr-2 text-left font-medium', !f.a && 'text-texto-suave')}>
                  {f.nombre}
                </th>
                {f.celdas.map((n, j) => (
                  <td key={equipos[j]} className="p-0">
                    {n === 0 ? (
                      <span className="block h-7 rounded-md bg-superficie-alterna">
                        <span className="sr-only">0</span>
                      </span>
                    ) : f.a ? (
                      <Link
                        to={enlace('/cronologia', { equipo: equipos[j], buscar: f.nombre })}
                        aria-label={`${f.nombre} en ${equipos[j]}: ${miles(n)}`}
                        className={cn('cifra grid h-7 place-items-center rounded-md font-medium outline-offset-1 hover:outline-2 hover:outline-acento', calor(n, mapa.maximo))}
                      >
                        {miles(n)}
                      </Link>
                    ) : (
                      <span className={cn('cifra grid h-7 place-items-center rounded-md font-medium', calor(n, mapa.maximo))}>{miles(n)}</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Lamina>
  )
}
