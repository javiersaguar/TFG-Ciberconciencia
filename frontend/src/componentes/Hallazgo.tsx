import type { ReactNode } from 'react'

/** Lo que dicen los datos, en una frase, y debajo con qué se ha obtenido. */
export function Hallazgo({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <header>
      <h2 className="max-w-[34ch] text-2xl leading-tight tracking-tight text-balance">{titulo}</h2>
      <p className="mt-2 max-w-[68ch] text-pretty text-texto-suave">{children}</p>
    </header>
  )
}
