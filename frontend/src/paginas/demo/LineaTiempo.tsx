/**
 * Los hitos del caso, de izquierda a derecha, y por dónde va. Los que ya han llegado son botones: al pulsar uno, toda
 * la pantalla vuelve a ese momento (para responder a una pregunta sin tocar el mando). De los que faltan solo se ve
 * que existen.
 */
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { CSSProperties } from 'react'

import type { Hito, Sesion } from '@/api/demo'

import { enumerar, equipos } from './guion'

const ESTADOS: Record<string, string> = { ready: 'Preparado', playing: 'En curso', paused: 'En curso', finished: 'Finalizado' }

/** A ciegas todos los hitos se titulan igual: lo que los distingue son los equipos. */
function nombreDe(h: Hito, ciegas: boolean): string {
  if (!ciegas || !h.hosts) return h.title
  return h.hosts.includes(' → ') ? h.hosts : enumerar(equipos(h.hosts))
}

interface Props {
  s: Sesion
  /** Hito que se está viendo; -1 antes del primero. */
  indice: number
  directo: boolean
  alElegir: (indice: number | null) => void
  /** Ensayo sin mando: se avanza desde aquí. */
  alMover?: (paso: 1 | -1) => void
}

export function LineaTiempo({ s, indice, directo, alElegir, alMover }: Props) {
  const llegados = s.steps.length
  return (
    <nav className="demo-tiempo" aria-label="Hitos del caso">
      <div className="demo-dato">
        <strong>{`Hito ${indice + 1} de ${s.total}`}</strong>
        <small>{directo ? (ESTADOS[s.status] ?? s.status) : 'Viendo un hito anterior'}</small>
      </div>
      <ol style={{ '--total': s.total, '--avance': s.total > 1 ? Math.max(0, indice) / (s.total - 1) : 0 } as CSSProperties}>
        {Array.from({ length: s.total }, (_, i) => {
          const h = s.steps[i]
          return (
            <li key={i} data-llegado={i < llegados} data-visto={i <= indice} data-actual={i === indice}>
              {h ? (
                <button type="button" aria-current={i === indice ? 'step' : undefined} onClick={() => alElegir(i === llegados - 1 ? null : i)}>
                  <span>{nombreDe(h, !s.caseId)}</span>
                  {h.time && <time>{h.time}</time>}
                </button>
              ) : (
                <span className="sr-only">Pendiente</span>
              )}
            </li>
          )
        })}
      </ol>
      {!directo && (
        <button type="button" className="demo-boton" onClick={() => alElegir(null)}>
          Volver al directo
        </button>
      )}
      {alMover && directo && (
        <div className="demo-ensayo">
          <button type="button" className="demo-boton" disabled={llegados === 0} onClick={() => alMover(-1)}>
            <ChevronLeft aria-hidden />
            Anterior
          </button>
          <button type="button" className="demo-boton" data-principal disabled={llegados === s.total} onClick={() => alMover(1)}>
            Siguiente
            <ChevronRight aria-hidden />
          </button>
        </div>
      )}
    </nav>
  )
}
