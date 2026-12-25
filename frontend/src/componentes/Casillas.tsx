/** Elegir varias cosas de una lista corta, sin ocupar una fila entera con botones. */
import { Check, ChevronDown } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

import { CAMPO } from './clases'

interface Props<T extends string> {
  etiqueta: ReactNode
  opciones: readonly { valor: T; texto: ReactNode; detalle?: string }[]
  elegidas: readonly T[]
  alAlternar: (valor: T) => void
  className?: string
}

export function Casillas<T extends string>({ etiqueta, opciones, elegidas, alAlternar, className }: Props<T>) {
  const todas = elegidas.length === opciones.length
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className={cn(CAMPO, 'pulsable flex w-auto cursor-pointer items-center gap-1.5 pr-2.5 font-medium', className)}>
        {etiqueta}
        {!todas && (
          <span className="cifra text-xs font-normal text-texto-suave">
            {elegidas.length} de {opciones.length}
          </span>
        )}
        <ChevronDown className="size-4 shrink-0 text-texto-suave" aria-hidden />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={6}
          collisionPadding={8}
          className="flota z-50 w-72 max-w-[calc(100vw-1.5rem)] origin-(--radix-dropdown-menu-content-transform-origin) rounded-xl border border-borde bg-superficie p-1.5 text-texto shadow-flotante"
        >
          {opciones.map((o) => (
            <DropdownMenu.CheckboxItem
              key={o.valor}
              checked={elegidas.includes(o.valor)}
              onCheckedChange={() => alAlternar(o.valor)}
              // Se suelen cambiar varias seguidas: el menú sigue abierto.
              onSelect={(e) => e.preventDefault()}
              className="group relative cursor-pointer rounded-lg py-2 pr-3 pl-9 text-sm outline-none data-highlighted:bg-superficie-alterna"
            >
              <span className="absolute top-2.5 left-2.5 flex size-4 items-center justify-center rounded border border-borde-fuerte group-data-[state=checked]:border-acento group-data-[state=checked]:bg-acento group-data-[state=checked]:text-sobre-acento">
                <DropdownMenu.ItemIndicator>
                  <Check className="size-3" strokeWidth={3} aria-hidden />
                </DropdownMenu.ItemIndicator>
              </span>
              <span className="font-medium">{o.texto}</span>
              {o.detalle && <span className="block text-xs text-texto-suave">{o.detalle}</span>}
            </DropdownMenu.CheckboxItem>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
