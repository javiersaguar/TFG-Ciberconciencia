/** Una alerta del flujo: de dónde sale, a dónde llega y quién la vio. Se queda fija aunque sigan llegando otras. */
import { Filas } from '@/componentes/Filas'
import { Nivel } from '@/componentes/Nivel'

import type { Alerta } from '../flujo'
import { horaLocal } from '../hora'
import { Trayecto } from './Trayecto'

export function FichaAlerta({ alerta: a, origen }: { alerta: Alerta; origen: number }) {
  return (
    <>
      <h2 className="text-lg text-balance">{a.titulo}</h2>
      <p className="mt-1">
        <Nivel nivel={a.nivel} />
      </p>
      <Trayecto desde={{ nombre: a.desde.ciudad, detalle: a.desde.pais }} hasta={{ nombre: a.hasta.ciudad, detalle: a.hasta.pais }} />
      <Filas
        filas={[
          ['Hora', horaLocal(origen + a.sale)],
          ['Sensor', a.sensor],
          ['Categoría', a.categoria],
        ]}
      />
    </>
  )
}
