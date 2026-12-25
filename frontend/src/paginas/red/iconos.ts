import { Box, type LucideIcon } from 'lucide-react'

import { ICONO_ACTIVO } from '@/paginas/conciencia/iconos'

import type { TipoNodo } from './vista'

/** El dibujo de cada equipo según lo que es. */
export const ICONO_NODO: Record<TipoNodo, LucideIcon> = { ...ICONO_ACTIVO, desconocido: Box }
