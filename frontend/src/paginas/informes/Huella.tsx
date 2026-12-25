/** Un informe en pequeño: dónde caen sus técnicas en la rueda y cuáles no buscaría ninguna regla. */
import { cn } from '@/lib/utils'

import { RADIO, type Rueda } from '../inteligencia/rueda'
import type { TipoMarca, VistaRueda } from '../inteligencia/vista'

const COLOR: Record<TipoMarca, string> = { comun: 'fill-acento', vista: 'fill-borde-fuerte', con_regla: 'fill-texto', sin_regla: 'fill-relleno-media' }

export function Huella({ rueda, vista, className }: { rueda: Rueda; vista: VistaRueda; className?: string }) {
  const lado = RADIO.borde + 0.4
  return (
    <svg viewBox={`${-lado} ${-lado} ${2 * lado} ${2 * lado}`} className={cn('shrink-0', className)} aria-hidden>
      <circle r={RADIO.borde} className="fill-superficie-hundida" />
      <circle r={RADIO.plaza} className="fill-superficie" />
      {[...vista.marcas].map(([id, m]) => {
        const { x, z } = rueda.sitio.get(id)!
        return <circle key={id} cx={x} cy={z} r={1.05} className={COLOR[m.tipo]} />
      })}
    </svg>
  )
}
