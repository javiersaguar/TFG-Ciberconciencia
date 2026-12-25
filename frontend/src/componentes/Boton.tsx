import type { ComponentProps } from 'react'
import { Link } from 'react-router'

import { cn } from '@/lib/utils'

import { claseBoton, type EstiloBoton } from './clases'

export function Boton({ className, tono, tamano, ...resto }: ComponentProps<'button'> & EstiloBoton) {
  return <button type="button" className={cn(claseBoton({ tono, tamano }), className)} {...resto} />
}

/** Lleva a otra pantalla, con el mismo aspecto que un botón. */
export function BotonEnlace({ className, tono, tamano, ...resto }: ComponentProps<typeof Link> & EstiloBoton) {
  return <Link className={cn(claseBoton({ tono, tamano }), className)} {...resto} />
}
