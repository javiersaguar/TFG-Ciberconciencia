/**
 * Cómo se distingue el fundamento de una relación: color, trazo e icono a la vez, nunca solo el color. Los colores son
 * tokens (`--fund-*`) que cambian con el tema y cumplen 3:1 sobre el lienzo en los dos.
 */
import { CircleHelp, Eye, GitMerge, type LucideIcon } from 'lucide-react'

import type { NivelRegla } from '@/dominio/incidente'

import type { Fundamento } from './grafo'

export const ESTILO_FUNDAMENTO: Record<Fundamento, { color: string; trazo?: string; icono: LucideIcon; tinta: string }> = {
  observado: { color: 'var(--fund-observado)', icono: Eye, tinta: 'text-fund-observado' },
  inferido: { color: 'var(--fund-inferido)', trazo: '5 4', icono: GitMerge, tinta: 'text-fund-inferido' },
  hipotesis: { color: 'var(--fund-hipotesis)', trazo: '1 5', icono: CircleHelp, tinta: 'text-fund-hipotesis' },
}

/** El icono de un hecho lleva el color de la regla más grave que saltó; sin regla, neutro. */
export const TINTE_NIVEL: Record<NivelRegla | 'ninguno', string> = {
  critical: 'bg-peligro-suave text-sev-critica',
  high: 'bg-relleno-alta/14 text-sev-alta',
  medium: 'bg-relleno-media/18 text-sev-media',
  low: 'bg-relleno-baja/14 text-sev-baja',
  informational: 'bg-superficie-hundida text-sev-info',
  ninguno: 'bg-superficie-hundida text-texto-suave',
}
