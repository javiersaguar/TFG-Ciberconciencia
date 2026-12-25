/** Lo grave que es una regla o un incidente: icono, palabra y color, nunca solo el color. */
import { Signal, SignalHigh, SignalLow, SignalMedium, SignalZero, type LucideIcon } from 'lucide-react'

import { NOMBRE_NIVEL, type NivelRegla } from '@/dominio/incidente'
import { cn } from '@/lib/utils'

const ICONO: Record<NivelRegla, LucideIcon> = { critical: Signal, high: SignalHigh, medium: SignalMedium, low: SignalLow, informational: SignalZero }
const TINTA: Record<NivelRegla, string> = {
  critical: 'text-sev-critica',
  high: 'text-sev-alta',
  medium: 'text-sev-media',
  low: 'text-sev-baja',
  informational: 'text-sev-info',
}

export function Nivel({ nivel, className }: { nivel: NivelRegla; className?: string }) {
  const Icono = ICONO[nivel]
  return (
    <span className={cn('text-sm font-medium whitespace-nowrap', TINTA[nivel], className)}>
      {/* En línea con el texto, para que en una tabla quede a la altura de las demás columnas. */}
      <Icono className="mr-1 inline size-4 align-[-0.1em]" strokeWidth={2.4} aria-hidden />
      {NOMBRE_NIVEL[nivel]}
    </span>
  )
}
