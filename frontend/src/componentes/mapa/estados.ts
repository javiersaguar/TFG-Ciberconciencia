/** Cómo se enseña el estado de un equipo: siempre con su icono y su texto, nunca solo con un color. */
import { EyeOff, MoveRight, ShieldCheck, ShieldX, Unplug, type LucideIcon } from 'lucide-react'

import type { EquipoSituado } from '@/dominio/situacion'
import { hora } from '@/dominio/texto'

export type EstadoVisible = 'tomado' | 'supuesto' | 'tomado-aislado' | 'aislado' | 'alcanzable' | 'protegido' | 'atacante' | 'externo' | 'normal' | 'sin-vigilar'

export interface Aspecto {
  icono?: LucideIcon
  texto: string
  /** El marco y el fondo de la carta. */
  carta: string
  /** El texto del estado y el icono del equipo. */
  tinta: string
}

const NEUTRO = { carta: 'border-borde bg-superficie', tinta: 'text-texto-suave' }

export const ASPECTO: Record<EstadoVisible, Aspecto> = {
  tomado: { icono: ShieldX, texto: 'Tomado', carta: 'border-peligro bg-peligro-suave', tinta: 'text-peligro' },
  supuesto: { icono: ShieldX, texto: 'Tomado, supuesto', carta: 'border-dashed border-peligro bg-peligro-suave', tinta: 'text-peligro' },
  'tomado-aislado': { icono: Unplug, texto: 'Tomado y aislado', carta: 'border-acento bg-superficie rayado', tinta: 'text-acento' },
  aislado: { icono: Unplug, texto: 'Aislado', carta: 'border-acento bg-superficie rayado', tinta: 'text-acento' },
  alcanzable: { icono: MoveRight, texto: 'Puede llegar', carta: 'border-dashed border-aviso bg-superficie', tinta: 'text-aviso' },
  protegido: { icono: ShieldCheck, texto: 'A salvo', carta: 'border-ok bg-ok-suave', tinta: 'text-ok' },
  atacante: { texto: 'Atacante', carta: 'border-peligro bg-superficie', tinta: 'text-peligro' },
  externo: { ...NEUTRO, texto: 'Sin identificar' },
  normal: { ...NEUTRO, texto: 'Sin indicios' },
  'sin-vigilar': { ...NEUTRO, icono: EyeOff, texto: 'Sin vigilar' },
}

export function estadoDe(x: EquipoSituado): EstadoVisible {
  if (x.aislado) return x.estado === 'tomado' ? 'tomado-aislado' : 'aislado'
  if (x.estado === 'tomado' && x.supuesto) return 'supuesto'
  if (x.estado === 'normal' && !x.equipo.vigilado) return 'sin-vigilar'
  return x.estado
}

export const aspecto = (x: EquipoSituado): Aspecto => ASPECTO[estadoDe(x)]

const PAPEL: Record<EquipoSituado['equipo']['papel'], string> = {
  puesto: 'Puesto de trabajo',
  controlador: 'Controlador de dominio',
  externo: 'Dirección de fuera de la red',
  internet: 'Internet',
}
export const papel = ({ equipo }: EquipoSituado) => (equipo.interno && !equipo.vigilado ? 'Equipo sin vigilar' : PAPEL[equipo.papel])

/** El estado de un equipo en una frase. */
export function describir(x: EquipoSituado): string {
  switch (x.estado) {
    case 'tomado':
      return x.supuesto
        ? 'Se supone que lo ha tomado: ningún incidente lo indica.'
        : `El atacante lo controla${x.privilegio === 'admin' ? ' con permisos de administrador' : ''}${x.desde === undefined ? '' : ` desde las ${hora(x.desde)}`}.`
    case 'alcanzable':
      return 'Todavía no lo tiene, pero puede llegar con lo que ya ha conseguido.'
    case 'protegido':
      return 'Con estas medidas no puede llegar hasta aquí.'
    case 'atacante':
      return 'Desde esta dirección se maneja el ataque.'
    case 'externo':
      return 'Los equipos de la red han hablado con esta dirección. Ningún incidente la señala.'
    case 'normal':
      return x.equipo.vigilado ? 'Ningún incidente lo señala.' : 'Está en la red, pero no envía eventos: lo que pase en él no se ve.'
  }
}
