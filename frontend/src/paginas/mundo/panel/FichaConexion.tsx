/** Un paso del ataque que cruza la frontera: qué es, entre qué dos sitios y qué se ve de él dentro de la red. */
import { ArrowRight } from 'lucide-react'

import { BotonEnlace } from '@/componentes/Boton'
import { Filas } from '@/componentes/Filas'
import { mayuscula } from '@/dominio/texto'
import { useEnlace } from '@/estado/useCaso'
import { NOMBRE_TACTICA, porId, type Organizacion } from '@/paginas/conciencia/modelo'

import type { Conexion } from '../ataque'
import { Trayecto } from './Trayecto'

export function FichaConexion({ org, conexion: { paso, sentido, fuera, ocurrida, motivo } }: { org: Organizacion; conexion: Conexion }) {
  const enlace = useEnlace()
  const dentro = porId(org.activos).get(sentido === 'entrada' ? paso.hasta : paso.desde)
  const sitio = { nombre: fuera.nombre, detalle: fuera.papel }
  const casa = { nombre: dentro?.nombre ?? org.nombre, detalle: `${org.nombre}, ${org.geografia?.sede.nombre}` }
  return (
    <>
      <h2 className="text-lg text-balance">{paso.titulo}</h2>
      {!ocurrida && <p className="mt-1 font-medium text-pretty text-ok">Impedida: {motivo}</p>}
      <Trayecto desde={sentido === 'entrada' ? sitio : casa} hasta={sentido === 'entrada' ? casa : sitio} cortado={!ocurrida} />
      <p className="mb-5 text-pretty">{paso.detalle}</p>
      <Filas
        filas={[
          ['Hora', paso.hora],
          ['Para qué', mayuscula(NOMBRE_TACTICA[paso.tactica] ?? paso.tactica)],
          ['Técnica', paso.tecnica],
          ocurrida && paso.impacto ? ['Consecuencia', paso.impacto] : undefined,
        ]}
      />
      {dentro && (
        <BotonEnlace to={enlace('/conciencia', { caso: 'helios', t: String(paso.t), equipo: dentro.id })} tono="sutil" tamano="menor" className="mt-5 -ml-2.5">
          Ver este paso en la red
          <ArrowRight aria-hidden />
        </BotonEnlace>
      )}
    </>
  )
}
