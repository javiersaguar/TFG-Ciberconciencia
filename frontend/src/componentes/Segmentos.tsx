import type { LucideIcon } from 'lucide-react'
import { ToggleGroup } from 'radix-ui'

import { cn } from '@/lib/utils'

import { Carril, OPCION_CARRIL } from './Carril'

interface Props<T extends string> {
  /** Qué se elige. No se ve: la lee un lector de pantalla. */
  etiqueta: string
  opciones: readonly { valor: T; texto: string; icono?: LucideIcon; cuenta?: number }[]
  /** `undefined` si no coincide con ninguna. */
  valor: T | undefined
  alElegir: (valor: T) => void
  className?: string
}

/** Elegir una de pocas opciones, todas a la vista. */
export function Segmentos<T extends string>({ etiqueta, opciones, valor, alElegir, className }: Props<T>) {
  return (
    <ToggleGroup.Root
      type="single"
      value={valor ?? ''}
      // Volver a pulsar la elegida no la quita: siempre queda una.
      onValueChange={(v) => v && alElegir(v as T)}
      aria-label={etiqueta}
      className={cn('min-w-0 max-w-full', className)}
    >
      <Carril elegido={valor}>
        {opciones.map(({ valor: v, texto, icono: Icono, cuenta }) => (
          <ToggleGroup.Item key={v} value={v} data-elegido={v === valor} className={cn(OPCION_CARRIL, 'flex-1')}>
            {Icono && <Icono aria-hidden />}
            {texto}
            {cuenta !== undefined && <span className="cifra text-xs font-normal text-texto-suave">{cuenta}</span>}
          </ToggleGroup.Item>
        ))}
      </Carril>
    </ToggleGroup.Root>
  )
}
