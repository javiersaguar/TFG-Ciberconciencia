import type { Escenario } from '@/dominio/escenario'
import { nombreMedida } from '@/dominio/pasos'
import type { Medida } from '@/dominio/razonador'

import { ICONO_MEDIDA } from './medidas'

export function ListaMedidas({ escenario, medidas }: { escenario: Escenario; medidas: readonly Medida[] }) {
  return (
    <ul className="grid gap-2">
      {medidas.map((m) => {
        const Icono = ICONO_MEDIDA[m.tipo]
        return (
          <li key={`${m.tipo}:${m.valor}`} className="flex items-start gap-2.5 font-medium">
            <Icono className="mt-[0.2rem] size-4 shrink-0 text-acento" aria-hidden />
            {nombreMedida(escenario, m)}
          </li>
        )
      })}
    </ul>
  )
}
