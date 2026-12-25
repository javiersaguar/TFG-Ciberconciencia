import { Tooltip } from 'radix-ui'
import type { ReactNode } from 'react'

/** Una explicación corta al pasar por encima o al llegar con el teclado. `ProveedorPistas` va una vez, en la estructura. */
export function Pista({ texto, lado, children }: { texto: ReactNode; lado?: 'top' | 'right' | 'bottom' | 'left'; children: ReactNode }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          side={lado}
          sideOffset={6}
          collisionPadding={8}
          className="flota z-50 max-w-xs origin-(--radix-tooltip-content-transform-origin) rounded-md bg-texto px-2.5 py-1.5 text-xs font-medium text-superficie shadow-flotante"
        >
          {texto}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}

export function ProveedorPistas({ children }: { children: ReactNode }) {
  return (
    <Tooltip.Provider delayDuration={250} skipDelayDuration={400}>
      {children}
    </Tooltip.Provider>
  )
}
