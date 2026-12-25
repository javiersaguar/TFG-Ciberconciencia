/** El icono de cada medida y lo que se avisa de ella. */
import { KeyRound, ShieldPlus, Unplug, type LucideIcon } from 'lucide-react'

import type { TipoMedida } from '@/dominio/razonador'

export const ICONO_MEDIDA: Record<TipoMedida, LucideIcon> = { aislar: Unplug, cuenta: KeyRound, parche: ShieldPlus }
