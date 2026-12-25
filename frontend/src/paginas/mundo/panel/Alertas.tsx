/** Las alertas del último minuto, con la última arriba. Mientras se leen, la lista no se mueve. */
import { useState } from 'react'

import { Boton } from '@/componentes/Boton'
import { NOMBRE_NIVEL } from '@/dominio/incidente'

import { Barrita } from '../Barrita'
import type { Alerta } from '../flujo'
import { horaLocal } from '../hora'

interface Props {
  alertas: readonly Alerta[]
  /** Qué hora era cuando el reloj valía cero. */
  origen: number
  alElegir: (a: Alerta) => void
  alQuitarFiltros?: () => void
}

export function Alertas({ alertas, origen, alElegir, alQuitarFiltros }: Props) {
  /** La lista tal como estaba al poner el ratón o el foco en ella. */
  const [parada, setParada] = useState<readonly Alerta[]>()
  const lista = parada ?? alertas

  if (lista.length === 0) {
    return (
      <div className="grid justify-items-start gap-3">
        <p className="text-pretty text-texto-suave">{alQuitarFiltros ? 'En el último minuto ninguna alerta coincide con los filtros.' : 'Todavía no ha llegado ninguna alerta.'}</p>
        {alQuitarFiltros && <Boton onClick={alQuitarFiltros}>Quitar filtros</Boton>}
      </div>
    )
  }
  return (
    <ul
      aria-label="Últimas alertas"
      className="-mx-2"
      onPointerEnter={() => setParada(lista)}
      onPointerLeave={() => setParada(undefined)}
      onFocus={() => setParada(lista)}
      onBlur={(ev) => !ev.currentTarget.contains(ev.relatedTarget) && setParada(undefined)}
    >
      {lista.map((a) => (
        <li key={a.id} className="entrada-pieza">
          <button type="button" onClick={() => alElegir(a)} className="flex w-full cursor-pointer gap-3 rounded-lg px-2 py-2 text-left hover:bg-superficie-alterna">
            <span className="flex h-9 shrink-0 items-end">
              <Barrita nivel={a.nivel} />
              <span className="sr-only">{NOMBRE_NIVEL[a.nivel]}</span>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium" title={a.titulo}>
                {a.titulo}
              </span>
              <span className="flex items-baseline justify-between gap-3 text-sm text-texto-suave">
                <span className="truncate">
                  De {a.desde.ciudad} a {a.hasta.ciudad}
                </span>
                <span className="cifra text-xs">{horaLocal(origen + a.sale)}</span>
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}
