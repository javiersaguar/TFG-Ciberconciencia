/** De dónde sale un paso de una simulación: «documentado», con su fuente al pasar por encima, o «ilustrativo». */
import { FlaskConical, NotebookText } from 'lucide-react'

import type { Procedencia } from '@/paginas/conciencia/modelo'
import { Ayuda } from './Ayuda'
import { cn } from '@/lib/utils'

export function ChipProcedencia({ procedencia, fuente, className }: { procedencia: Procedencia; fuente?: string; className?: string }) {
  const documentada = procedencia === 'documentada'
  const Icono = documentada ? NotebookText : FlaskConical
  const chip = (
    <span
      tabIndex={fuente ? 0 : undefined}
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-px text-[10.5px] font-semibold',
        documentada ? 'bg-ok/12 text-ok' : 'bg-aviso/10 text-aviso',
        className,
      )}
    >
      <Icono className="size-3" aria-hidden />
      {documentada ? 'documentado' : 'ilustrativo'}
    </span>
  )
  if (!fuente) return chip
  return (
    <Ayuda texto={documentada ? `Documentado en: ${fuente}` : fuente}>{chip}</Ayuda>
  )
}
