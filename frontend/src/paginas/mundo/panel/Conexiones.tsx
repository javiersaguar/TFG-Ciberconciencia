/** Lo que ha cruzado la frontera en el ataque, o lo ha intentado, con lo último arriba. */
import { ArrowDownLeft, ArrowUpRight, Ban } from 'lucide-react'

import { cn } from '@/lib/utils'

import type { Conexion } from '../ataque'

export function Conexiones({ conexiones, alElegir }: { conexiones: readonly Conexion[]; alElegir: (id: string) => void }) {
  if (conexiones.length === 0) return <p className="text-pretty text-texto-suave">Al simular el ataque, aquí aparece cada conexión con el exterior: por dónde entra, a quién obedece y a dónde se lleva los datos.</p>
  return (
    <>
      <ol aria-label="Conexiones con el exterior" className="-mx-2">
        {conexiones.toReversed().map(({ paso, sentido, fuera, ocurrida }) => {
          const Icono = !ocurrida ? Ban : sentido === 'entrada' ? ArrowDownLeft : ArrowUpRight
          return (
            <li key={paso.id} className="entrada-pieza">
              <button type="button" onClick={() => alElegir(paso.id)} className="grid w-full cursor-pointer grid-cols-[1.125rem_minmax(0,1fr)_auto] gap-x-3 rounded-lg px-2 py-2 text-left hover:bg-superficie-alterna">
                <Icono className={cn('mt-[0.2rem] size-[1.125rem]', ocurrida ? 'text-peligro' : 'text-ok')} strokeWidth={2} aria-hidden />
                <span className="min-w-0">
                  <span className={cn('block font-medium', !ocurrida && 'text-texto-suave line-through decoration-texto-suave/60')}>{paso.titulo}</span>
                  {!ocurrida && <span className="block text-sm font-medium text-ok">Impedida</span>}
                  <span className="block text-sm text-texto-suave">
                    {sentido === 'entrada' ? 'Desde' : 'Hacia'} {fuera.nombre}
                  </span>
                </span>
                <span className="cifra pt-0.5 text-xs text-texto-suave">{paso.hora}</span>
              </button>
            </li>
          )
        })}
      </ol>
      <p className="mt-5 text-sm text-pretty text-texto-suave">Se sitúa cada dirección, no a quien ataca, que puede estar en cualquier otra parte.</p>
    </>
  )
}
