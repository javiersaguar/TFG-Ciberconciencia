import type { Paso } from '@/dominio/escenario'
import { detallePaso, POSIBLE, tituloPaso } from '@/dominio/pasos'
import { baseEn } from '@/dominio/razonador'

interface Props {
  pasos: readonly Paso[]
  momento: number
  /** Ningún incidente los demuestra: se dice en qué se apoya cada uno. */
  posibles?: boolean
}

/** Un recorrido del atacante, en orden. */
export function Pasos({ pasos, momento, posibles }: Props) {
  return (
    <ol className="grid gap-2.5">
      {pasos.map((p) => {
        const detalle = detallePaso(p, momento)
        const { base } = baseEn(p, momento)
        return (
          <li key={p.id} className="grid grid-cols-[0.5rem_1fr] gap-x-2.5">
            <span className="mt-[0.55rem] size-1.5 rounded-full bg-borde-fuerte" aria-hidden />
            <div className="min-w-0">
              <p className="font-medium">{tituloPaso(p)}</p>
              {detalle && <p className="text-sm break-words text-texto-suave">{detalle}</p>}
              {posibles && base !== 'observado' && <p className="text-sm text-texto-suave">{POSIBLE[base]}</p>}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
