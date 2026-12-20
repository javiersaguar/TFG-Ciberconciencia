/**
 * Los casos que no transcurren en el mapa: rutas calculadas, decisiones, capturas de laboratorio y casos a ciegas.
 * Ocupan el mismo sitio que el mapa y siguen su regla: cada hito añade una cosa, y solo esa entra en movimiento.
 */
import { ArrowRight, Check } from 'lucide-react'

import type { Sesion } from '@/api/demo'

import { leerDecision, leerLaboratorio, leerPistas, leerRutas } from './guion'

const entero = (n: number) => n.toLocaleString('es-ES', { useGrouping: 'always' })

/** Cada ruta, un paso por marca: llena si el motor la respalda con evidencias, hueca si solo es una dependencia. */
export function EscenaRutas({ s }: { s: Sesion }) {
  const rutas = leerRutas(s)
  return (
    <section className="demo-lista" aria-label="Rutas hacia activos críticos">
      {rutas.length === 0 && <p className="demo-vacio">El motor busca por dónde se llega a cada activo crítico y cuántos pasos tienen evidencia.</p>}
      <ol>
        {rutas.map((r, i) => (
          <li key={i}>
            <strong>{r.activo}</strong>
            <span className="demo-pasos" aria-hidden>
              {Array.from({ length: r.total }, (_, j) => (
                <i key={j} data-lleno={j < r.respaldados} />
              ))}
            </span>
            <span>{`${r.respaldados} de ${r.total} ${r.total === 1 ? 'paso respaldado' : 'pasos respaldados'}`}</span>
            <small>{r.tipo}</small>
          </li>
        ))}
      </ol>
    </section>
  )
}

/** La pregunta y sus opciones. Se elige en el mando; aquí la elegida se queda y la otra se aparta. */
export function EscenaDecision({ s }: { s: Sesion }) {
  const d = leerDecision(s)
  if (!d) return null
  return (
    <section className="demo-decision" aria-label="Decisión del equipo" data-resuelta={d.elegida !== null}>
      <ul>
        {d.opciones.map((o, i) => (
          <li key={o} data-elegida={d.elegida === i}>
            <span>{o}</span>
            <Check aria-hidden />
            {d.elegida === i && <span className="sr-only">Opción elegida</span>}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** De todo lo que registra el equipo a lo poco que llega a campaña. */
export function EscenaLaboratorio({ s }: { s: Sesion }) {
  const { equipo, embudo, resultado } = leerLaboratorio(s)
  return (
    <section className="demo-laboratorio" aria-label="Captura de laboratorio">
      <p>
        {equipo && <strong>{equipo}</strong>} Captura independiente del laboratorio. No se asigna a equipos de DMEVALS.
      </p>
      <ol>
        {embudo.map((c) => (
          <li key={c.clave}>
            <strong>{entero(c.valor)}</strong>
            <span>{c.nombre}</span>
          </li>
        ))}
        {resultado && (
          <li key="resultado" data-resultado>
            <strong>{resultado}</strong>
            <span>tras la revisión manual</span>
          </li>
        )}
      </ol>
    </section>
  )
}

/** A ciegas solo se ve cuándo y dónde: la conclusión la saca quien mira. */
export function EscenaPistas({ s }: { s: Sesion }) {
  const pistas = leerPistas(s)
  return (
    <section className="demo-lista" aria-label="Pistas del caso">
      {pistas.length === 0 && <p className="demo-vacio">Las pistas irán apareciendo aquí.</p>}
      <ol data-pistas>
        {pistas.map((p, i) => (
          <li key={i}>
            <time>{p.hora || 'Sin hora'}</time>
            <strong>
              {p.equipos.map((e, j) => (
                <span key={e}>
                  {j > 0 && (p.salto ? <ArrowRight aria-label="hacia" /> : ' y ')}
                  {e}
                </span>
              ))}
            </strong>
          </li>
        ))}
      </ol>
    </section>
  )
}
