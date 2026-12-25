/** Todo lo que se puede preguntar, por temas y con los nombres del caso. */
import { cn } from '@/lib/utils'

import type { Tema } from './respuestas'

interface Props {
  temas: readonly Tema[]
  alPreguntar: (pregunta: string) => void
  ocupado?: boolean
  className?: string
}

export function Preguntas({ temas, alPreguntar, ocupado = false, className }: Props) {
  return (
    <div className={cn(className)}>
      {temas.map(({ tema, preguntas }) => (
        <section key={tema} aria-label={tema}>
          <h3 className="text-xs font-medium text-texto-suave">{tema}</h3>
          <ul className="-mx-2 mt-1">
            {preguntas.map((p) => (
              <li key={p}>
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={() => alPreguntar(p)}
                  className="pulsable w-full cursor-pointer rounded-lg px-2 py-1.5 text-left text-sm hover:bg-superficie-alterna disabled:cursor-default disabled:opacity-50"
                >
                  {p}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
