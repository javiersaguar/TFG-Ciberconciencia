import { FONDO_NIVEL } from '@/componentes/clases'
import type { NivelRegla } from '@/dominio/incidente'
import { cn } from '@/lib/utils'

const ALTO: Record<NivelRegla, string> = { critical: '100%', high: '78%', medium: '56%', low: '38%', informational: '24%' }

/** Una alerta: cuanto más grave, más alta. Se apoya en el fondo de quien la contiene. */
export function Barrita({ nivel, className }: { nivel: NivelRegla; className?: string }) {
  return <span className={cn('w-[0.3125rem] rounded-[0.1875rem]', FONDO_NIVEL[nivel], className)} style={{ height: ALTO[nivel] }} aria-hidden />
}
