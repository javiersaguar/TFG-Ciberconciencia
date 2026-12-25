/** Lo que hay a favor y en contra de que sea un ataque, sin dar un veredicto: decide quien investiga. */
import { CircleHelp, CircleMinus, CirclePlus, type LucideIcon } from 'lucide-react'

import type { Juicio, Razon } from '@/dominio/juicio'
import { cn } from '@/lib/utils'

const GRUPOS: { clave: keyof Juicio; titulo: string; icono: LucideIcon; tinta: string }[] = [
  { clave: 'aFavor', titulo: 'A favor de que sea un ataque', icono: CirclePlus, tinta: 'text-peligro' },
  { clave: 'enContra', titulo: 'En contra', icono: CircleMinus, tinta: 'text-ok' },
  { clave: 'noSeSabe', titulo: 'No se sabe', icono: CircleHelp, tinta: 'text-texto-suave' },
]

export function Indicios({ juicio }: { juicio: Juicio }) {
  return (
    <div className="grid gap-6 xl:grid-cols-2 xl:gap-x-10">
      {GRUPOS.filter((g) => juicio[g.clave].length > 0).map(({ clave, titulo, icono: Icono, tinta }) => (
        <section key={clave}>
          <h3 className={cn('flex items-center gap-2', tinta)}>
            <Icono className="size-4 shrink-0" aria-hidden />
            {titulo}
          </h3>
          <ul className="mt-2 grid gap-2.5 pl-6">
            {juicio[clave].map((r: Razon) => (
              <li key={r.texto} className="break-words">
                {r.texto}
                {r.nota && <span className="block text-sm text-texto-suave">{r.nota}</span>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
