import { ChevronDown } from 'lucide-react'

import { cn } from '@/lib/utils'

import { CAMPO } from './clases'

interface Props {
  etiqueta: string
  valor: string
  opciones: readonly (readonly [valor: string, texto: string])[]
  alElegir: (valor: string) => void
  className?: string
}

/** El `<select>` del navegador, con el aspecto de los demás campos. */
export function Desplegable({ etiqueta, valor, opciones, alElegir, className }: Props) {
  return (
    <label className="relative grid">
      <span className="sr-only">{etiqueta}</span>
      <select value={valor} onChange={(e) => alElegir(e.target.value)} className={cn(CAMPO, 'w-auto cursor-pointer appearance-none pr-8 font-medium', className)}>
        {opciones.map(([v, texto]) => (
          <option key={v} value={v}>
            {texto}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 size-4 text-texto-suave" aria-hidden />
    </label>
  )
}
