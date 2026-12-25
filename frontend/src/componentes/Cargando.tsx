import { cn } from '@/lib/utils'

/** Huecos con la forma de lo que va a salir: así la página no salta cuando llega. */
export function Huecos({ alturas, className }: { alturas: readonly number[]; className?: string }) {
  return (
    <div className={cn('grid gap-3', className)} aria-hidden>
      {alturas.map((alto, i) => (
        <div key={i} className="hueco" style={{ height: alto }} />
      ))}
    </div>
  )
}
