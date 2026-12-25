/** Las clases que comparten los controles del portal: un botón y un enlace con aspecto de botón deben verse igual. */
import { cva, type VariantProps } from 'class-variance-authority'

import type { NivelRegla } from '@/dominio/incidente'

export const claseBoton = cva(
  'pulsable inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap select-none disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      tono: {
        /** La acción de la pantalla. Una por pantalla. */
        principal: 'bg-acento text-sobre-acento hover:bg-acento-fuerte',
        normal: 'border border-borde bg-superficie text-texto hover:border-borde-fuerte hover:bg-superficie-alterna',
        /** Acciones de apoyo, sin marco. */
        sutil: 'text-acento hover:bg-acento-suave',
        neutro: 'text-texto-suave hover:bg-superficie-hundida hover:text-texto',
      },
      tamano: {
        normal: 'h-9 px-3.5 text-sm',
        menor: 'h-8 px-2.5 text-sm',
        icono: 'size-9',
      },
    },
    defaultVariants: { tono: 'normal', tamano: 'normal' },
  },
)
export type EstiloBoton = VariantProps<typeof claseBoton>

export const CAMPO =
  'h-9 w-full min-w-0 rounded-lg border border-borde bg-superficie px-3 text-sm text-texto placeholder:text-texto-suave hover:border-borde-fuerte focus-visible:border-acento'

/** El color de cada nivel en barras y marcas. Nunca va solo: al lado hay una leyenda o la palabra. */
export const FONDO_NIVEL: Record<NivelRegla, string> = {
  critical: 'bg-relleno-critica',
  high: 'bg-relleno-alta',
  medium: 'bg-relleno-media',
  low: 'bg-relleno-baja',
  informational: 'bg-relleno-info',
}
/** El mismo color dentro de un SVG. */
export const RELLENO_NIVEL: Record<NivelRegla, string> = {
  critical: 'fill-relleno-critica',
  high: 'fill-relleno-alta',
  medium: 'fill-relleno-media',
  low: 'fill-relleno-baja',
  informational: 'fill-relleno-info',
}

/** Un enlace dentro de un texto. */
export const ENLACE = 'cursor-pointer font-medium text-acento underline decoration-acento/35 underline-offset-[3px] hover:decoration-acento'
