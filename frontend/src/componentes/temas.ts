/** El icono de cada tipo de acción del atacante, el mismo en la historia de un incidente, en el grafo y en la red. */
import { ChevronsUp, Circle, KeyRound, Network, Pin, Telescope, Terminal, VenetianMask, type LucideIcon } from 'lucide-react'

import type { Tema } from '@/dominio/historia'

export const ICONO_TEMA: Record<Tema, LucideIcon> = {
  credenciales: KeyRound,
  lateral: Network,
  permisos: ChevronsUp,
  persistencia: Pin,
  ejecucion: Terminal,
  exploracion: Telescope,
  ocultacion: VenetianMask,
  otro: Circle,
}
