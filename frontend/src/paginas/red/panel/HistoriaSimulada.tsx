/** Lo que ha ido pasando en la simulación, con lo último arriba: los pasos del atacante, los impedidos y las medidas. */
import { Ban, Crosshair, ShieldCheck, type LucideIcon } from 'lucide-react'

import { Plegable } from '@/componentes/Plegable'
import { cn } from '@/lib/utils'
import { NOMBRE_TACTICA, porId, type AccionAplicada, type Organizacion, type PasoAtaque } from '@/paginas/conciencia/modelo'
import type { Evaluacion } from '@/paginas/conciencia/simulacion'

import { paradosPorMedida, relojEscenario } from '../simulada'

interface Props {
  org: Organizacion
  ev: Evaluacion
  aplicadas: readonly AccionAplicada[]
  alIr: (t: number) => void
}

interface Entrada {
  clave: string
  t: number
  icono: LucideIcon
  tinta: string
  titulo: string
  impedido?: string
  detalle: string
  hora: string
}

export function HistoriaSimulada({ org, ev, aplicadas, alIr }: Props) {
  const activos = porId(org.activos)
  const de = (id: string) => (id === 'atacante' ? 'del atacante' : `de ${activos.get(id)?.nombre}`)
  const a = (id: string) => (id === 'atacante' ? 'al atacante' : `a ${activos.get(id)?.nombre}`)
  const contar = (p: PasoAtaque) =>
    `${NOMBRE_TACTICA[p.tactica] ?? p.tactica} (${p.tecnica})${p.desde === p.hasta ? ` en ${activos.get(p.hasta)?.nombre}` : `, ${de(p.desde)} ${a(p.hasta)}`}${p.patron ? `. Lo detecta el patrón ${p.patron}` : ''}`

  const parados = paradosPorMedida(ev)
  /** Los que ya no iban a pasar: su paso anterior está impedido. */
  const arrastrados = ev.bloqueados.filter(({ paso }) => !parados.has(paso.id))
  const entradas: Entrada[] = [
    ...aplicadas.map((m) => ({ clave: `medida ${m.clave}`, t: m.t, icono: ShieldCheck, tinta: 'text-ok', titulo: m.titulo, detalle: 'Medida aplicada', hora: relojEscenario(org, m.t) })),
    ...ev.pasos
      .filter(({ paso, ocurrido }) => ocurrido || parados.has(paso.id))
      .map(({ paso, ocurrido, motivo }) => ({
        clave: paso.id,
        t: paso.t,
        icono: ocurrido ? Crosshair : Ban,
        tinta: ocurrido ? 'text-peligro' : 'text-ok',
        titulo: paso.titulo,
        impedido: ocurrido ? undefined : motivo,
        detalle: contar(paso),
        hora: paso.hora,
      })),
  ].sort((x, y) => y.t - x.t)

  if (entradas.length === 0) return <p className="text-texto-suave">Todavía no ha pasado nada. Al simular el ataque, cada paso aparece aquí.</p>
  return (
    <>
      {arrastrados.length > 0 && (
        <Plegable titulo={arrastrados.length === 1 ? 'Un paso más que ya no pudo dar' : `${arrastrados.length} pasos más que ya no pudo dar`} className="mb-3">
          <ul className="grid gap-1.5">
            {arrastrados.toReversed().map(({ paso }) => (
              <li key={paso.id} className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-x-2">
                <span className="cifra text-texto-suave">{paso.hora}</span>
                {paso.titulo}
              </li>
            ))}
          </ul>
        </Plegable>
      )}
      <ol aria-label="Cronología del ataque" className="-mx-2">
        {entradas.map(({ clave, t, icono: Icono, tinta, titulo, impedido, detalle, hora }) => (
          <li key={clave} className="entrada-pieza">
            <button type="button" onClick={() => alIr(t)} className="grid w-full cursor-pointer grid-cols-[1.125rem_minmax(0,1fr)] gap-x-3 rounded-lg px-2 py-2 text-left hover:bg-superficie-alterna">
              <Icono className={cn('mt-[0.2rem] size-[1.125rem]', tinta)} strokeWidth={2} aria-hidden />
              <span className="min-w-0">
                <span className={cn('block font-medium', impedido && 'text-texto-suave line-through decoration-texto-suave/60')}>{titulo}</span>
                {impedido && <span className="block text-sm font-medium text-ok">Impedido: {impedido}</span>}
                <span className="block text-sm text-pretty text-texto-suave">
                  <span className="cifra">{hora}</span> {detalle}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </>
  )
}
