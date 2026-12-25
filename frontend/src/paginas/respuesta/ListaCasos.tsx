/** Para qué se quiere el plan: todo el ataque, uno de sus incidentes o un instante de la simulación. */
import { Desplegable } from '@/componentes/Desplegable'
import { cn } from '@/lib/utils'

export interface OpcionPlan {
  id: string
  titulo: string
  detalle: string
}

interface Props {
  etiqueta: string
  grupos: readonly { titulo?: string; opciones: readonly OpcionPlan[] }[]
  valor: string
  alElegir: (id: string) => void
}

/** En el móvil no cabe la lista al lado del plan: es un desplegable. */
export function ListaCasos({ etiqueta, grupos, valor, alElegir }: Props) {
  const todas = grupos.flatMap((g) => g.opciones)
  return (
    <>
      <div className="lg:hidden">
        <Desplegable etiqueta={etiqueta} valor={valor} opciones={todas.map((o) => [o.id, `${o.titulo}, ${o.detalle}`])} alElegir={alElegir} className="w-full" />
      </div>
      <nav aria-label={etiqueta} className="grid grid-cols-[minmax(0,1fr)] gap-5 max-lg:hidden">
        {grupos.map((g, n) => (
          <div key={g.titulo ?? n}>
            {g.titulo && <h2 className="mb-1.5 px-3 text-sm font-medium text-texto-suave">{g.titulo}</h2>}
            <ul className="grid gap-0.5">
              {g.opciones.map((o) => (
                <li key={o.id}>
                  <button
                    type="button"
                    aria-current={o.id === valor || undefined}
                    onClick={() => alElegir(o.id)}
                    className={cn(
                      'w-full cursor-pointer rounded-xl border px-3 py-2 text-left transition-[background-color,border-color] duration-150',
                      o.id === valor ? 'border-borde bg-superficie shadow-tarjeta' : 'border-transparent hover:bg-superficie/70',
                    )}
                  >
                    <span className="block font-medium">{o.titulo}</span>
                    <span className="cifra block truncate text-sm text-texto-suave">{o.detalle}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
    </>
  )
}
