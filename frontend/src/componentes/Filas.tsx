import type { ReactNode } from 'react'

/** Datos con su nombre, uno por fila. Los que no hay (`false`, `undefined`) no dejan hueco. */
export function Filas({ filas }: { filas: (readonly [string, ReactNode] | false | undefined)[] }) {
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3.5 gap-y-1.5 text-sm">
      {filas.map(
        (f) =>
          f && (
            <div key={f[0]} className="contents">
              <dt className="text-texto-suave">{f[0]}</dt>
              <dd className="cifra break-words">{f[1]}</dd>
            </div>
          ),
      )}
    </dl>
  )
}
