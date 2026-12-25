/** Qué ataque se mira. Está siempre en el mismo sitio, a la derecha de la barra, en las páginas que hablan de uno. */
import { Check, ChevronDown, FlaskConical } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { Fragment } from 'react'

import { EnBarra } from './EnBarra'

export interface OpcionCaso<T extends string> {
  id: T
  titulo: string
  detalle?: string
  simulado?: boolean
  /** Las opciones seguidas con el mismo grupo llevan su nombre encima. */
  grupo?: string
}

interface Props<T extends string> {
  opciones: readonly OpcionCaso<T>[]
  valor: T
  alElegir: (id: T) => void
  etiqueta?: string
}

export function SelectorCaso<T extends string>({ opciones, valor, alElegir, etiqueta = 'Ataque' }: Props<T>) {
  const actual = opciones.find((o) => o.id === valor) ?? opciones[0]
  return (
    <EnBarra>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger className="pulsable flex h-9 max-w-56 min-w-0 cursor-pointer items-center gap-1.5 rounded-lg border border-borde bg-superficie pr-2 pl-3 text-sm font-medium hover:border-borde-fuerte data-[state=open]:border-borde-fuerte">
          {actual.simulado && <FlaskConical className="size-3.5 shrink-0 text-aviso" aria-hidden />}
          <span className="sr-only">{etiqueta}: </span>
          <span className="truncate">{actual.titulo}</span>
          <ChevronDown className="size-4 shrink-0 text-texto-suave" aria-hidden />
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={6}
            className="flota z-50 max-h-[min(26rem,calc(100dvh-5rem))] w-80 max-w-[calc(100vw-1.5rem)] origin-(--radix-dropdown-menu-content-transform-origin) overflow-y-auto rounded-xl border border-borde bg-superficie p-1.5 text-texto shadow-flotante"
          >
            <DropdownMenu.RadioGroup value={actual.id} onValueChange={(v) => alElegir(v as T)}>
              {opciones.map((o, n) => (
                <Fragment key={o.id}>
                  {o.grupo && o.grupo !== opciones[n - 1]?.grupo && (
                    <DropdownMenu.Label className="mt-1.5 border-t border-borde px-3 pt-3 pb-1 text-xs font-medium text-texto-suave">{o.grupo}</DropdownMenu.Label>
                  )}
                  <DropdownMenu.RadioItem value={o.id} className="relative cursor-pointer rounded-lg py-2 pr-9 pl-3 outline-none data-highlighted:bg-superficie-alterna">
                    <span className="flex items-center gap-1.5 text-sm font-medium">
                      {o.titulo}
                      {o.simulado && <FlaskConical className="size-3.5 text-aviso" aria-hidden />}
                    </span>
                    {o.detalle && <span className="block text-xs text-texto-suave">{o.detalle}</span>}
                    <DropdownMenu.ItemIndicator className="absolute top-2.5 right-3 text-acento">
                      <Check className="size-4" aria-hidden />
                    </DropdownMenu.ItemIndicator>
                  </DropdownMenu.RadioItem>
                </Fragment>
              ))}
            </DropdownMenu.RadioGroup>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </EnBarra>
  )
}
