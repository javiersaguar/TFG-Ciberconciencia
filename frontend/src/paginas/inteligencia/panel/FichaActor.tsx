/** Un grupo conocido: qué comparte con lo visto, qué más suele hacer, qué lo frenaría y con qué programas trabaja. */
import { ArrowRight, ArrowUpRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { ENLACE } from '@/componentes/clases'
import { Plegable } from '@/componentes/Plegable'
import { frenos, programasDe, puestoPorSemejanza, urlAttack, type Amenazas, type Parecido } from '@/dominio/amenazas'
import { ocurreFuera, type Catalogo } from '@/dominio/cobertura'
import { diaCorto, enumerar, mayuscula, miles } from '@/dominio/texto'
import { useEnlace } from '@/estado/useCaso'
import { cn } from '@/lib/utils'
import { Bloque } from '@/paginas/red/panel/piezas'

import { Muestra } from '../Leyenda'
import { usaDe } from '../titular'
import type { TipoMarca } from '../vista'

interface Props {
  p: Parecido
  orden: readonly Parecido[]
  vistas: number
  uso: ReadonlyMap<string, number>
  reglas: ReadonlyMap<string, number>
  amenazas: Amenazas
  catalogo: Catalogo
  alElegir: (tecnica: string) => void
}

/** Tres nombres; de los demás, cuántos son. */
const conLosDemas = (alias: readonly string[]) => (alias.length < 5 ? enumerar(alias) : enumerar([...alias.slice(0, 3), `otros ${alias.length - 3} nombres`]))

/** Las que se nombran sin desplegar. */
const A_LA_VISTA = 5

export function FichaActor({ p, orden, vistas, uso, reglas, amenazas, catalogo, alElegir }: Props) {
  const enlace = useEnlace()
  const { grupo: g, comunes } = p
  const suyas = [...g.tecnicas].filter((t) => !comunes.includes(t)).sort((a, b) => (uso.get(b) ?? 0) - (uso.get(a) ?? 0))
  const nombre = (id: string) => catalogo.tecnicas[id].nombre
  const sinRegla = suyas.filter((t) => !reglas.get(t))
  const huecos = sinRegla.filter((t) => !ocurreFuera(catalogo.tecnicas[t].tacticas))
  const fuera = sinRegla.length - huecos.length
  const medidas = frenos(g, amenazas.mitigaciones)
  const frenadas = medidas.reduce((s, m) => s + m.nuevas, 0)
  const programas = programasDe(g, amenazas.programas)
  const conIndicadores = programas.filter((x) => x.vigentes > 0)
  const informes = amenazas.informes.filter((i) => i.grupo === g.id)
  const tecnicas = (ids: readonly string[], tipo: TipoMarca, nota?: (id: string) => string) => (
    <ul className="grid grid-cols-[minmax(0,1fr)]">
      {ids.map((id) => (
        <li key={id}>
          <button type="button" onClick={() => alElegir(id)} className="-mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1 text-left hover:bg-superficie-alterna">
            <Muestra tipo={tipo} />
            <span className="min-w-0 flex-1 truncate">{nombre(id)}</span>
            {nota && <span className="cifra text-sm text-texto-suave">{nota(id)}</span>}
          </button>
        </li>
      ))}
    </ul>
  )
  const conResto = (ids: readonly string[], tipo: TipoMarca, nota?: (id: string) => string): ReactNode => (
    <>
      {tecnicas(ids.slice(0, A_LA_VISTA), tipo, nota)}
      {ids.length > A_LA_VISTA && (
        <Plegable titulo={ids.length === A_LA_VISTA + 1 ? 'Y una más' : `Y otras ${ids.length - A_LA_VISTA}`} className="mt-1 text-sm">
          <div className="-ml-[1.375rem] text-base">{tecnicas(ids.slice(A_LA_VISTA), tipo, nota)}</div>
        </Plegable>
      )}
    </>
  )
  const loUsan = (id: string) => (uso.get(id) === 1 ? 'solo él' : `${uso.get(id)} grupos`)

  return (
    <>
      <h2 className="text-lg">{g.nombre}</h2>
      {g.alias.length > 0 && <p className="text-sm text-pretty text-texto-suave">También {conLosDemas(g.alias)}</p>}
      {vistas > 0 && (
        <p className="mt-3 text-pretty">
          {mayuscula(usaDe(comunes.length, vistas))}, y tiene {g.tecnicas.size} documentadas. Es el {orden.indexOf(p) + 1}.º de {orden.length}; si se le descuenta lo que usa y aquí no se ha visto, el {puestoPorSemejanza(orden, g.id)}.º.
        </p>
      )}
      {comunes.length > 0 && <Bloque titulo="Lo que comparten">{conResto(comunes, 'comun', loUsan)}</Bloque>}
      {huecos.length > 0 && (
        <Bloque titulo="Lo que no veríamos">
          <p className="-mt-1 mb-1.5 text-sm text-texto-suave">
            {huecos.length === 1 ? 'Una de sus técnicas no la busca' : `${huecos.length} de sus técnicas no las busca`} ninguna regla.
            {fuera > 0 && ` ${fuera === 1 ? 'Otra ocurre' : `Otras ${fuera} ocurren`} fuera de la red, antes de entrar.`}
          </p>
          {conResto(huecos, 'sin_regla')}
        </Bloque>
      )}
      {medidas.length > 0 && (
        <Bloque titulo="Qué lo frenaría">
          <p className="-mt-1 mb-1.5 text-sm text-pretty text-texto-suave">
            {medidas.length === 1 ? 'Esta medida de ATT&CK alcanza a' : `Estas ${medidas.length} medidas de ATT&CK alcanzan juntas a`} {frenadas} de sus {g.tecnicas.size} técnicas.
          </p>
          <ul className="grid gap-1">
            {medidas.map(({ mitigacion: m, nuevas }, i) => (
              <li key={m.id} className="flex items-baseline justify-between gap-3">
                <span className="min-w-0">{m.nombre}</span>
                <span className="cifra text-sm text-texto-suave">
                  {i > 0 && '+'}
                  {nuevas}
                </span>
              </li>
            ))}
          </ul>
        </Bloque>
      )}
      {programas.length > 0 && (
        <Bloque titulo="Sus programas">
          <p className="-mt-1 mb-1.5 text-sm text-pretty text-texto-suave">
            {programas.length === 1 ? 'Uno documentado' : `${programas.length} documentados`}
            {conIndicadores.length === 0 ? ', ninguno con indicadores vigentes.' : `. Con indicadores vigentes, ${conIndicadores.length === 1 ? 'uno' : conIndicadores.length}:`}
          </p>
          <ul className="grid gap-1">
            {conIndicadores.slice(0, A_LA_VISTA).map((x) => (
              <li key={x.id} className="flex items-baseline justify-between gap-3">
                <a href={urlAttack(x.id)} target="_blank" rel="noopener noreferrer" className="min-w-0 hover:underline">
                  {x.nombre}
                </a>
                <span className="cifra text-sm text-texto-suave">{miles(x.vigentes)}</span>
              </li>
            ))}
          </ul>
          {conIndicadores.length > 0 && (
            <Link to={enlace('/indicadores')} className={cn(ENLACE, 'mt-2 inline-flex items-center gap-1 text-sm')}>
              Ver los indicadores
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          )}
        </Bloque>
      )}
      {g.campanas.length > 0 && (
        <Bloque titulo="Campañas documentadas">
          <ul className="grid gap-1">
            {g.campanas.map((c) => (
              <li key={c.id} className="flex items-baseline justify-between gap-3">
                <span className="min-w-0">{c.nombre}</span>
                {c.desde && <span className="cifra shrink-0 text-sm text-texto-suave">{diaCorto(Date.parse(c.desde)).replace(/^\d+ /, '')}</span>}
              </li>
            ))}
          </ul>
        </Bloque>
      )}
      {informes.length > 0 && (
        <Bloque titulo="Lo que hemos leído de él">
          <ul className="grid gap-1.5">
            {informes.map((i) => (
              <li key={i.id}>
                <Link to={enlace('/informes', { id: i.id })} className={ENLACE} lang="en">
                  {i.titulo}
                </Link>
              </li>
            ))}
          </ul>
        </Bloque>
      )}
      <div className="mt-6 grid gap-2">
        {g.resumen && (
          <Plegable titulo="Quién es, según ATT&CK">
            <p lang="en" className="text-sm text-pretty text-texto-suave">
              {g.resumen}
            </p>
          </Plegable>
        )}
        <a href={urlAttack(g.id)} target="_blank" rel="noopener noreferrer" className={cn(ENLACE, 'inline-flex items-center gap-1 text-sm')}>
          Su ficha en MITRE ATT&CK
          <ArrowUpRight className="size-3.5" aria-hidden />
        </a>
      </div>
    </>
  )
}
