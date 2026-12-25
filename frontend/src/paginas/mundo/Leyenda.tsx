/** Qué significan los colores y los trazos, y que los sitios no son reales: se dice una vez, donde se están mirando. */
import { ENLACE, FONDO_NIVEL } from '@/componentes/clases'
import { NIVELES, NOMBRE_NIVEL } from '@/dominio/incidente'
import { cn } from '@/lib/utils'

import type { VistaMundo } from './vista'

export function Leyenda({ vista, ataque }: { vista: VistaMundo; ataque: boolean }) {
  const niveles = NIVELES.filter((n) => vista.trazas.some((t) => t.tono === n) || vista.sitios.some((s) => (s.llegadas?.[n] ?? 0) > 0))
  const trazos = [
    { tono: 'ataque', texto: 'Ha cruzado', clase: 'stroke-sev-critica', raya: undefined },
    { tono: 'cortada', texto: 'Impedida', clase: 'stroke-borde-fuerte', raya: '4 4' },
  ].filter((t) => vista.trazas.some((x) => x.tono === t.tono))
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-texto-suave">
      {!ataque && niveles.length > 0 && (
        <ul aria-label="Gravedad" className="flex flex-wrap gap-x-3.5 gap-y-1">
          {niveles.map((n) => (
            <li key={n} className="flex items-center gap-1.5">
              <span className={cn('size-2.5 rounded-[3px]', FONDO_NIVEL[n])} aria-hidden />
              {NOMBRE_NIVEL[n]}
            </li>
          ))}
        </ul>
      )}
      {trazos.length > 0 && (
        <ul aria-label="Trazos" className="flex flex-wrap gap-x-3.5 gap-y-1">
          {trazos.map((t) => (
            <li key={t.tono} className="flex items-center gap-1.5">
              <svg width="20" height="6" aria-hidden>
                <line x1="2" x2="18" y1="3" y2="3" className={t.clase} strokeWidth={2.2} strokeDasharray={t.raya} strokeLinecap="round" />
              </svg>
              {t.texto}
            </li>
          ))}
        </ul>
      )}
      <p>
        <span className="font-medium text-texto">{ataque ? 'Ataque y lugares inventados.' : 'Alertas y lugares inventados.'}</span> Mapa de{' '}
        <a href="https://www.naturalearthdata.com/about/terms-of-use/" target="_blank" rel="noopener noreferrer" className={cn(ENLACE, 'pointer-events-auto')}>
          Natural Earth
        </a>
      </p>
    </div>
  )
}
