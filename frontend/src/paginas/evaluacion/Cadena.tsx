/** De la acción del atacante al incidente: cuántas llegan a cada punto. Al elegir uno se resaltan en el mapa. */
import type { CSSProperties } from 'react'

import type { Eslabon } from '@/dominio/evaluacion'
import { cn } from '@/lib/utils'

interface Props {
  eslabones: readonly Eslabon[]
  elegido: Eslabon | undefined
  alElegir: (clave: Eslabon['clave'] | undefined) => void
}

const COLOR: Record<Eslabon['clave'], string> = {
  ejercicio: 'bg-calor-1 dark:bg-calor-2',
  prueba: 'bg-calor-2 dark:bg-calor-3',
  guardada: 'bg-calor-3 dark:bg-calor-4',
  alerta: 'bg-acento',
  incidente: 'bg-acento-fuerte',
}

export function Cadena({ eslabones, elegido, alElegir }: Props) {
  const mayor = eslabones[0].cuantas
  return (
    <div>
      <div role="group" aria-label="De la acción al incidente" className="grid grid-cols-5 gap-1 sm:gap-2">
        {eslabones.map((e, i) => (
          <button
            key={e.clave}
            type="button"
            aria-pressed={elegido?.clave === e.clave}
            onClick={() => alElegir(elegido?.clave === e.clave ? undefined : e.clave)}
            className="pulsable group flex min-w-0 cursor-pointer flex-col rounded-lg px-1.5 pt-1.5 pb-2 text-left hover:bg-superficie-alterna aria-pressed:bg-acento-suave sm:px-2.5"
          >
            <span className="flex h-24 items-end" aria-hidden>
              <span
                className={cn('barra-crece w-full rounded-t-[4px]', COLOR[e.clave])}
                style={{ height: `max(3px, ${(e.cuantas / mayor) * 100}%)`, '--i': i * 6 } as CSSProperties}
              />
            </span>
            <span className="cifra mt-2 text-2xl leading-none font-semibold tracking-tight">{e.cuantas}</span>
            <span className="mt-1 text-sm leading-tight text-texto-suave">{e.titulo}</span>
          </button>
        ))}
      </div>
      <p className="mt-3 min-h-[2lh] max-w-[72ch] text-texto-suave" aria-live="polite">
        {elegido ? elegido.explica : 'La pérdida más grande está al principio: la mayoría de las acciones no deja una prueba clara en los registros de Windows y Sysmon.'}
      </p>
    </div>
  )
}
