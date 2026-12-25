/** Qué significa cada trazo y cada color de las alertas. Solo lo que se ve ahora mismo. */
import { FONDO_NIVEL } from '@/componentes/clases'
import { ASPECTO, type EstadoVisible } from '@/componentes/mapa/estados'
import { NIVELES, NOMBRE_NIVEL } from '@/dominio/incidente'
import { cn } from '@/lib/utils'

import type { TipoSalto, Vista } from './vista'

const TRAZOS: Record<TipoSalto, { texto: string; clase: string; raya?: string }> = {
  confirmado: { texto: 'Ya ha pasado', clase: 'stroke-peligro' },
  posible: { texto: 'Podría pasar', clase: 'stroke-aviso', raya: '0.1 5' },
  cortado: { texto: 'Lo impiden las medidas', clase: 'stroke-borde-fuerte', raya: '4 4' },
}

interface Props {
  vista: Vista
  alertas: boolean
  /** Los rótulos solo llevan el icono del estado: aquí se dice cuál es cuál. */
  estados: boolean
  className?: string
}

export function Leyenda({ vista, alertas, estados, className }: Props) {
  const vistos = estados ? (Object.keys(ASPECTO) as EstadoVisible[]).filter((e) => ASPECTO[e].icono && vista.nodos.some((n) => !n.oculto && n.estado === e)) : []
  const tipos = (Object.keys(TRAZOS) as TipoSalto[]).filter((t) => vista.saltos.some((s) => s.tipo === t))
  const niveles = alertas ? NIVELES.filter((n) => vista.nodos.some((x) => (x.alertas?.[n] ?? 0) > 0)) : []
  if (vistos.length + tipos.length + niveles.length === 0) return null
  return (
    <div className={cn('flex flex-wrap gap-x-5 gap-y-1 text-xs text-texto-suave', className)}>
      {vistos.length > 0 && (
        <ul aria-label="Estado de los equipos" className="flex flex-wrap gap-x-3.5 gap-y-1">
          {vistos.map((e) => {
            const Icono = ASPECTO[e].icono!
            return (
              <li key={e} className="flex items-center gap-1.5">
                <Icono className={cn('size-3.5', ASPECTO[e].tinta)} strokeWidth={2.2} aria-hidden />
                {ASPECTO[e].texto}
              </li>
            )
          })}
        </ul>
      )}
      {tipos.length > 0 && (
        <ul aria-label="Trazos" className="flex flex-wrap gap-x-3.5 gap-y-1">
          {tipos.map((t) => (
            <li key={t} className="flex items-center gap-1.5">
              <svg width="20" height="6" aria-hidden>
                <line x1="2" x2="18" y1="3" y2="3" className={TRAZOS[t].clase} strokeWidth={t === 'posible' ? 3 : 2.2} strokeDasharray={TRAZOS[t].raya} strokeLinecap="round" />
              </svg>
              {TRAZOS[t].texto}
            </li>
          ))}
        </ul>
      )}
      {niveles.length > 0 && (
        <div className="flex flex-wrap gap-x-3.5 gap-y-1">
          <span aria-hidden>Alertas:</span>
          <ul aria-label="Alertas por gravedad" className="contents">
            {niveles.map((n) => (
              <li key={n} className="flex items-center gap-1.5">
                <span className={cn('size-2.5 rounded-[3px]', FONDO_NIVEL[n])} aria-hidden />
                {NOMBRE_NIVEL[n]}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
