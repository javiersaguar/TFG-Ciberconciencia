/** El icono de cada tipo de activo: el mismo en el grafo de `/conciencia`, en su ficha y en la pantalla de la demo. */
import { Archive, Database, Factory, Globe, KeyRound, Lock, Mail, Monitor, Server, Skull, type LucideIcon } from 'lucide-react'

import type { TipoActivo } from './modelo'

export const ICONO_ACTIVO: Record<TipoActivo, LucideIcon> = {
  atacante: Skull,
  estacion: Monitor,
  servidor: Server,
  dc: KeyRound,
  datos: Database,
  backup: Archive,
  web: Globe,
  vpn: Lock,
  correo: Mail,
  ot: Factory,
}
