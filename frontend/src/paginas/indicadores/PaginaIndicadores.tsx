/**
 * Los indicadores guardados: comprobar uno, ver cuánto tardan en caducar y de quién son. Las detecciones no salen de
 * aquí, sino de lo que se hace en los equipos.
 *
 *   ?buscar=1.2.3.4
 */
import { Link } from 'react-router'

import { useAmenazas } from '@/api/amenazas'
import { Fallo } from '@/componentes/Aviso'
import { Huecos } from '@/componentes/Cargando'
import { ENLACE } from '@/componentes/clases'
import { Hallazgo } from '@/componentes/Hallazgo'
import { Lamina } from '@/componentes/Lamina'
import type { Amenazas, Indicadores } from '@/dominio/amenazas'
import { limpiar } from '@/dominio/indicador'
import { diaCorto, miles, porciento, yMas } from '@/dominio/texto'
import { useEnlace, useParametros } from '@/estado/useCaso'

import { Comprobador } from './Comprobador'
import { programasConIndicadores } from './programas'
import { vigencia } from './vigencia'
import { Vigencia } from './Vigencia'

const PROGRAMAS = 8
const NOMBRADOS = 3

export default function PaginaIndicadores() {
  const { data, error, refetch } = useAmenazas()
  const [params, cambiar] = useParametros()
  if (error) return <Fallo error={error} reintentar={() => void refetch()} />
  if (!data) return <Cargando />
  const i = data.indicadores
  return (
    <div className="@container grid gap-8">
      <div className="grid items-start gap-x-10 gap-y-6 @min-[60rem]:grid-cols-[minmax(0,1fr)_26rem]">
        <Comprobador pedido={limpiar(params.get('buscar') ?? '')} alPedir={(buscar) => cambiar({ buscar })} amenazas={data} />
        <EnLosEventos i={i} />
      </div>
      <div className="grid gap-5">
        <Hallazgo titulo={titular(i)}>
          La lista es de {i.fuente}, del {diaCorto(Date.parse(i.foto))}. Las alertas de Zenit no salen de ella, sino de lo que se hace en los equipos: eso no caduca.
        </Hallazgo>
        <Vigencia indicadores={i} />
        <Programas amenazas={data} />
      </div>
    </div>
  )
}

function titular(i: Indicadores): string {
  const v = vigencia(i)
  const agotada = v.capas.find((c) => c.vivos[v.revisada] === 0)
  return agotada ? `En ${agotada.dias} días han caducado todas las ${agotada.nombre.toLowerCase().replace('url', 'URL')}` : `Siguen valiendo ${miles(i.total - i.caducados)} de ${miles(i.total)}`
}

function EnLosEventos({ i }: { i: Indicadores }) {
  const enlace = useEnlace()
  const { hashes, direcciones, coinciden } = i.cruce
  return (
    <Lamina titulo={coinciden.length === 0 ? 'En nuestros eventos no ha salido ninguno' : `En nuestros eventos ${coinciden.length === 1 ? 'ha salido uno' : `han salido ${miles(coinciden.length)}`}`}>
      <p className="text-pretty text-texto-suave">
        Comparados los {miles(hashes)} hashes y las {miles(direcciones)} direcciones públicas de las capturas{coinciden.length === 0 && ', que son de 2020 y 2022'}.
      </p>
      <Link to={enlace('/attack', { caso: 'todas', ver: 'vista' })} className={`${ENLACE} mt-2 inline-block`}>
        Ver las técnicas que sí han salido
      </Link>
    </Lamina>
  )
}

function Programas({ amenazas }: { amenazas: Amenazas }) {
  const enlace = useEnlace()
  const { familias, familiasEnAttack } = amenazas.indicadores
  return (
    <Lamina titulo="De qué programas son y quién los usa" detalle={`Los ${PROGRAMAS} con más indicadores de los que ATT&CK conoce, que son ${familiasEnAttack} de las ${familias} familias de la lista.`}>
      <table className="w-full text-left">
        <thead className="text-sm text-texto-suave">
          <tr>
            <th scope="col" className="pb-2 font-normal">
              Programa
            </th>
            <th scope="col" className="pb-2 pl-4 text-right font-normal">
              Indicadores
            </th>
            <th scope="col" className="pb-2 pl-4 text-right font-normal">
              Siguen valiendo
            </th>
          </tr>
        </thead>
        <tbody>
          {programasConIndicadores(amenazas, PROGRAMAS).map((p) => (
            <tr key={p.id} className="align-baseline">
              <th scope="row" className="py-2 font-normal">
                <span className="font-medium">{p.nombre}</span>
                <span className="block text-sm text-texto-suave @min-[44rem]:ml-3 @min-[44rem]:inline">
                  {p.grupos.slice(0, NOMBRADOS).map((g, n) => (
                    <span key={g.id}>
                      {n > 0 && ', '}
                      <Link to={enlace('/inteligencia', { actor: g.id })} className="whitespace-nowrap underline decoration-borde-fuerte underline-offset-[3px] hover:text-acento hover:decoration-acento">
                        {g.nombre}
                      </Link>
                    </span>
                  ))}
                  {p.grupos.length > NOMBRADOS && yMas(p.grupos.length - NOMBRADOS)}
                </span>
              </th>
              <td className="cifra py-2 pl-4 text-right">{miles(p.indicadores)}</td>
              <td className="cifra py-2 pl-4 text-right whitespace-nowrap">
                {miles(p.vigentes)} <span className="inline-block min-w-[2.75rem] text-sm text-texto-suave">{porciento(p.vigentes / p.indicadores)}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Lamina>
  )
}

function Cargando() {
  return (
    <div className="grid gap-8">
      <Huecos alturas={[24, 44, 20]} className="max-w-3xl" />
      <Huecos alturas={[64, 360, 320]} />
    </div>
  )
}
