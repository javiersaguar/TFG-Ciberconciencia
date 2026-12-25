/** Las piezas por zonas, para las pantallas en las que el dibujo no se podría leer. */
import { ChevronRight } from 'lucide-react'

import { cifras, type Estado } from './cifras'
import { PIEZA, ZONAS, type IdPieza } from './piezas'

export function Lista({ estado, alElegir }: { estado: Estado; alElegir: (id: IdPieza) => void }) {
  const valores = cifras(estado)
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      {ZONAS.map((z) => (
        <section key={z.id}>
          <h2 className="px-1 text-sm font-medium text-texto-suave">{z.titulo}</h2>
          <ul className="mt-1.5 grid gap-1.5">
            {z.piezas.map((id) => {
              const p = PIEZA[id]
              const cifra = valores[id]
              const Icono = p.icono
              return (
                <li key={id}>
                  <button type="button" data-pieza={id} onClick={() => alElegir(id)} className="pulsable flex w-full cursor-pointer items-center gap-3 rounded-xl border border-borde bg-superficie px-3.5 py-3 text-left hover:border-borde-fuerte">
                    <Icono className={cifra ? 'size-4.5 shrink-0 text-acento' : 'size-4.5 shrink-0 text-texto-suave'} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{p.titulo}</span>
                      <span className="block text-sm text-texto-suave">{cifra?.texto ?? p.resumen}</span>
                    </span>
                    {cifra && <span className="cifra text-lg font-semibold tracking-tight">{cifra.valor}</span>}
                    <ChevronRight className="size-4 shrink-0 text-texto-suave" aria-hidden />
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
