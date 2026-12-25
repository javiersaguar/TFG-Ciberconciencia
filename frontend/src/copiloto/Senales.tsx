/** Lo que conviene vigilar: qué, por qué, dónde mirarlo y cuándo se puede descartar. No son alertas. */
import { Eye } from 'lucide-react'
import { Link } from 'react-router'

import { ENLACE } from '@/componentes/clases'
import { Pista } from '@/componentes/Pista'

import type { Senal } from './tipos'

export function Senales({ senales, alDescartar }: { senales: readonly Senal[]; alDescartar: (id: string) => void }) {
  return (
    <ul className="grid gap-4">
      {senales.map((s) => (
        <li key={s.id} className="entrada-pieza grid grid-cols-[1.5rem_minmax(0,1fr)] text-sm">
          <Eye className="mt-0.5 size-4 text-aviso" aria-hidden />
          <article aria-label={s.titulo} className="min-w-0 break-words">
            <h3 className="font-medium">{s.titulo}</h3>
            <p className="mt-0.5 text-texto-suave">{s.porque}</p>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1">
              <Link to={s.vigilar.a} className={ENLACE}>{s.vigilar.texto}</Link>
              <Pista texto={<>Salta con {s.umbral}. {s.descartar}</>}>
                <button type="button" onClick={() => alDescartar(s.id)} className="cursor-pointer rounded font-medium text-texto-suave underline-offset-[3px] hover:text-texto hover:underline">
                  Descartar
                </button>
              </Pista>
            </p>
          </article>
        </li>
      ))}
    </ul>
  )
}
