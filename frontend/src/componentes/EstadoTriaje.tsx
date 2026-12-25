import { CircleCheck, CircleX } from 'lucide-react'

import { NOMBRE_TRIAJE, type Triaje } from '@/dominio/triaje'
import { cn } from '@/lib/utils'

/** Lo que se ha decidido sobre un incidente. */
export function EstadoTriaje({ triaje, className }: { triaje: Triaje; className?: string }) {
  const Icono = triaje.estado === 'confirmado' ? CircleCheck : CircleX
  return (
    <span className={cn('text-sm font-medium whitespace-nowrap', triaje.estado === 'confirmado' ? 'text-peligro' : 'text-texto-suave', className)}>
      <Icono className="mr-1.5 inline size-4 align-[-0.2em]" aria-hidden />
      {NOMBRE_TRIAJE[triaje.estado]}
    </span>
  )
}
