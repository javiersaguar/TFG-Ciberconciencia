/**
 * Toda la matriz de un vistazo: una columna por táctica y un cuadrado por técnica, con el mismo color que su casilla.
 * Al pulsar una táctica, la matriz va a ella; las que se ven ahora mismo van marcadas.
 */
import { memo } from 'react'

import { TACTICA_ES, type Tactica } from '@/dominio/cobertura'
import { cn } from '@/lib/utils'

import { claseCasilla } from './colores'
import { nivelDeCalor, type Capa } from './logica'

/** Nombres que caben en una columna estrecha. El guion opcional solo se ve si la palabra se parte. */
const CORTO: Record<string, string> = {
  reconnaissance: 'Reconoci\u00admiento',
  'resource-development': 'Recursos',
  persistence: 'Perma\u00adnencia',
  'defense-impairment': 'Defensas',
  'credential-access': 'Creden\u00adciales',
  discovery: 'Explora\u00adción',
  collection: 'Recogida',
}

interface Props {
  tacticas: readonly Tactica[]
  /** Las que pasan el filtro. Las demás se quedan en su sitio, atenuadas. */
  pasan: ReadonlySet<string>
  capa: Capa
  maximo: number
  enVista: ReadonlySet<string>
  alIr: (clave: string) => void
}

export const MapaTacticas = memo(function MapaTacticas({ tacticas, pasan, capa, maximo, enVista, alIr }: Props) {
  return (
    <nav aria-label="Ir a una táctica" className="@container/mapa rounded-2xl border border-borde bg-superficie p-1.5 shadow-tarjeta">
      <div className="grid grid-cols-8 @min-[58rem]/mapa:grid-cols-[repeat(15,minmax(0,1fr))]">
        {tacticas.map((t) => {
          const vistas = t.tecnicas.filter((x) => x.estado === 'vista').length
          return (
            <button
              key={t.clave}
              type="button"
              onClick={() => alIr(t.clave)}
              aria-label={`${TACTICA_ES[t.clave] ?? t.nombre}: ${vistas} de ${t.tecnicas.length} técnicas vistas`}
              title={t.nombre}
              className={cn('flex min-w-0 cursor-pointer flex-col rounded-lg px-1.5 py-1.5 text-left transition-colors duration-200 hover:bg-superficie-hundida', enVista.has(t.clave) && 'bg-superficie-alterna')}
            >
              <span className="text-xs leading-tight font-medium @min-[58rem]/mapa:h-8">{CORTO[t.clave] ?? TACTICA_ES[t.clave] ?? t.nombre}</span>
              <span aria-hidden className="mt-1 mb-1.5 flex flex-wrap content-start gap-[2px]">
                {t.tecnicas.map((x) => (
                  <span key={x.id} className={cn('size-[7px] rounded-[2px] border transition-opacity duration-200', claseCasilla(x.estado, nivelDeCalor(x[capa], maximo)), x.estado === 'sin_regla' && 'border-solid border-borde', !pasan.has(x.id) && 'opacity-15')} />
                ))}
              </span>
              <span aria-hidden className="cifra mt-auto text-xs text-texto-suave">
                {vistas} de {t.tecnicas.length}
              </span>
            </button>
          )
        })}
      </div>
    </nav>
  )
})
