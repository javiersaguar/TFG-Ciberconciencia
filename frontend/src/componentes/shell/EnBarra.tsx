import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { useRanura } from './ranura'

/** Pinta los controles de una página en la barra superior (`ranura.ts`). */
export function EnBarra({ children }: { children: ReactNode }) {
  const sitio = useRanura()
  return sitio && createPortal(children, sitio)
}
