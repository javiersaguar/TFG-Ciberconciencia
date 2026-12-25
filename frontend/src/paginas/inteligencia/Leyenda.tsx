/** Qué es cada marca de la rueda. Solo las que se ven ahora mismo. */
import { cn } from '@/lib/utils'

import { contarTipo, TIPOS, type TipoMarca, type VistaRueda } from './vista'

const TEXTO: Record<TipoMarca, (quien: string) => string> = {
  comun: (q) => `Vista, la usa ${q}`,
  vista: (q) => (q.startsWith('alguno') ? 'Vista, no la usa ninguno' : 'Vista, no la usa'),
  con_regla: (q) => (q.startsWith('alguno') ? 'Por ver, con regla' : 'La usa y no se ha visto'),
  sin_regla: (q) => (q.startsWith('alguno') ? 'Por ver, sin regla' : 'La usa y no hay regla'),
}

/** Igual que en el dibujo: columna, disco o aro. En plano, las columnas son círculos. */
export function Muestra({ tipo, plano, className }: { tipo: TipoMarca; plano?: boolean; className?: string }) {
  const columna = tipo === 'comun' || tipo === 'vista'
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" className={cn('shrink-0', className)} aria-hidden>
      {columna && !plano ? (
        <rect x="3.5" y="0.5" width="5" height="11" rx="1.6" className={tipo === 'comun' ? 'fill-acento' : 'fill-borde-fuerte'} />
      ) : (
        <circle cx="6" cy="6" r={columna ? 5 : 3.6} className={tipo === 'comun' ? 'fill-acento' : tipo === 'vista' ? 'fill-borde-fuerte' : tipo === 'con_regla' ? 'fill-texto' : 'fill-none stroke-relleno-media stroke-2'} />
      )}
    </svg>
  )
}

export function Leyenda({ vista, plano }: { vista: VistaRueda; plano: boolean }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-texto-suave">
      <ul aria-label="Marcas" className="contents">
        {TIPOS.filter((t) => contarTipo(vista, t) > 0).map((t) => (
          <li key={t} className="flex items-center gap-1.5">
            <Muestra tipo={t} plano={plano} />
            {TEXTO[t](vista.quien)}
          </li>
        ))}
      </ul>
      <span>Más al centro, más grupos la usan</span>
    </div>
  )
}
