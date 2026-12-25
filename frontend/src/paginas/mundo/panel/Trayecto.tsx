import { cn } from '@/lib/utils'

interface Extremo {
  nombre: string
  detalle: string
}

/** De un sitio a otro, uno encima del otro y unidos por una línea. `cortado` si no se llegó a pasar. */
export function Trayecto({ desde, hasta, cortado }: { desde: Extremo; hasta: Extremo; cortado?: boolean }) {
  return (
    <ol aria-label="De dónde a dónde" className="my-5 grid gap-4">
      {[desde, hasta].map((s, i) => (
        <li key={s.nombre} className="relative grid grid-cols-[1.125rem_minmax(0,1fr)] gap-x-3">
          {i === 0 && <span className={cn('absolute top-5 bottom-[-1.25rem] left-[0.5rem] border-l-2 border-borde-fuerte', cortado && 'border-dashed')} aria-hidden />}
          <span className={cn('mt-1 size-3 justify-self-center rounded-full border-2 border-acento', i === 1 && !cortado && 'bg-acento')} aria-hidden />
          <span className="min-w-0">
            <span className="block leading-snug font-semibold">{s.nombre}</span>
            <span className="block text-sm text-texto-suave">{s.detalle}</span>
          </span>
        </li>
      ))}
    </ol>
  )
}
