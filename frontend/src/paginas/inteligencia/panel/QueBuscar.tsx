/** Por dónde seguir buscando: lo que suelen hacer los grupos más parecidos y aquí no se ha visto. */
import { BotonCopiar } from '@/componentes/BotonCopiar'
import { CERCANOS, type Pista, type Vista } from '@/dominio/amenazas'
import { hora } from '@/dominio/texto'
import { Bloque } from '@/paginas/red/panel/piezas'

import { Muestra } from '../Leyenda'

interface Props {
  pistas: readonly Pista[]
  /** Lo que se vio en todo el ataque: al mirar un momento anterior, se dice qué acabó saltando. */
  todas: ReadonlyMap<string, Vista>
  nombre: (tecnica: string) => string
  /** «APT29, día 2, a las 08:04:25»: encabeza lo que se copia. */
  cuando: string
  alElegir: (tecnica: string) => void
}

export function QueBuscar({ pistas, todas, nombre, cuando, alElegir }: Props) {
  if (pistas.length === 0) return <p className="text-texto-suave">Aún no ha saltado ninguna técnica, así que no hay con quién comparar.</p>
  const [sin, con] = [pistas.filter((p) => p.reglas === 0), pistas.filter((p) => p.reglas > 0)]
  const lista = (titulo: string, detalle: string, suyas: readonly Pista[]) => (
    <Bloque titulo={titulo}>
      <p className="-mt-1 mb-1.5 text-sm text-pretty text-texto-suave">{detalle}</p>
      <ul aria-label={titulo} className="grid grid-cols-[minmax(0,1fr)]">
        {suyas.map((p) => {
          const despues = todas.get(p.tecnica)
          return (
            <li key={p.tecnica}>
              <button
                type="button"
                onClick={() => alElegir(p.tecnica)}
                aria-label={`${nombre(p.tecnica)}, ${p.tecnica}, la usan ${p.laUsan} de ${CERCANOS}`}
                className="-mx-2 grid w-[calc(100%+1rem)] cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-superficie-alterna"
              >
                <Muestra tipo={p.reglas ? 'con_regla' : 'sin_regla'} />
                <span className="truncate font-medium">{nombre(p.tecnica)}</span>
                <span className="cifra text-sm text-texto-suave">
                  {p.laUsan} de {CERCANOS}
                </span>
                <span className="col-start-2 text-sm text-texto-suave">
                  <span className="font-mono text-xs">{p.tecnica}</span>
                  {despues && <span className="ml-2 font-medium text-acento">Saltó a las {hora(despues.desde)}</span>}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </Bloque>
  )
  return (
    <>
      {sin.length > 0 && lista('Buscar a mano', 'No las busca ninguna regla: si ya han pasado, aquí no se vería.', sin)}
      {con.length > 0 && lista('Vigilar las reglas', 'Tienen regla y no ha saltado.', con)}
      <BotonCopiar texto={() => copiar(pistas, nombre, cuando)} className="mt-5 w-full">
        Copiar la lista
      </BotonCopiar>
      <p className="mt-3 text-sm text-pretty text-texto-suave">Sirve sobre todo al empezar, cuando se ha visto poco. No es una predicción: son costumbres de grupos parecidos.</p>
    </>
  )
}

function copiar(pistas: readonly Pista[], nombre: Props['nombre'], cuando: string) {
  const linea = (p: Pista) => `- [ ] ${p.tecnica} ${nombre(p.tecnica)}: la usan ${p.laUsan} de los ${CERCANOS} grupos más parecidos, ${p.reglas === 0 ? 'sin ninguna regla' : p.reglas === 1 ? 'con una regla' : `con ${p.reglas} reglas`}`
  return [`# Qué buscar en ${cuando}`, '', ...pistas.map(linea), ''].join('\n')
}
