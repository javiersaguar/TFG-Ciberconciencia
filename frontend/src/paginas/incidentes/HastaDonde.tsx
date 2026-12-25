/** Lo que el atacante consigue solo con este incidente, y qué lo pararía. */
import { useMemo } from 'react'

import { BotonEnlace } from '@/componentes/Boton'
import { ListaMedidas } from '@/componentes/ListaMedidas'
import type { Escenario } from '@/dominio/escenario'
import type { Incidente } from '@/dominio/incidente'
import { recomendar } from '@/dominio/plan'
import { situar } from '@/dominio/razonador'
import { loConseguido } from '@/dominio/situacion'
import { casoDeCaptura } from '@/estado/caso'
import { escribirMedidas } from '@/estado/momento'
import { useEnlace } from '@/estado/useCaso'

export function HastaDonde({ incidente: i, escenario: e }: { incidente: Incidente; escenario: Escenario }) {
  const enlace = useEnlace()
  const { punto, plan } = useMemo(() => {
    const solo = situar(e, i.hasta, { descartados: new Set(e.incidentes.filter((x) => x.id !== i.id).map((x) => x.id)) })
    return { punto: solo, plan: recomendar(e, solo) }
  }, [e, i])
  const { actual, minimo, completo } = plan
  const elegido = minimo.medidas.length > 0 ? minimo : completo

  return (
    <section>
      <h3>Solo con este incidente</h3>
      <p className="mt-1.5 max-w-[65ch]">
        {loConseguido(e, punto, actual)}
      </p>
      {elegido && (
        <div className="mt-4 rounded-xl bg-superficie-alterna p-4">
          <h4 className="mb-2">Para pararlo</h4>
          <ListaMedidas escenario={e} medidas={elegido.medidas} />
          <BotonEnlace className="mt-4" to={enlace('/conciencia', { caso: casoDeCaptura(i.captura), medidas: escribirMedidas(elegido.medidas) })}>
            Probar en la red
          </BotonEnlace>
        </div>
      )}
    </section>
  )
}
