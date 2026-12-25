/** Un informe entero: si detectaríamos lo que describe, técnica a técnica, y su huella en la rueda. */
import { ArrowUpRight } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router'

import { claseBoton, ENLACE } from '@/componentes/clases'
import { useAncho } from '@/componentes/useAncho'
import { dia } from '@/dominio/texto'
import { useEnlace } from '@/estado/useCaso'

import { DibujoRueda } from '../inteligencia/DibujoRueda'
import { Muestra } from '../inteligencia/Leyenda'
import type { Rueda } from '../inteligencia/rueda'
import { Senalable } from '../inteligencia/RuedaPlana'
import type { TipoMarca } from '../inteligencia/vista'
import { conclusion, deSituacion, SITUACIONES, vistaInforme, type InformeLeido, type Situacion, type TecnicaLeida } from './informes'

const GRUPO: Record<Situacion, { titulo: string; detalle?: string; marca: TipoMarca }> = {
  hueco: { titulo: 'Sin ninguna regla', marca: 'sin_regla' },
  fuera: { titulo: 'Fuera de la red', detalle: 'Ocurre antes de entrar. Desde dentro no se ve, así que no hay reglas.', marca: 'sin_regla' },
  con_regla: { titulo: 'Con regla, sin ver', marca: 'con_regla' },
  vista: { titulo: 'Vista en las capturas', marca: 'comun' },
}

export function Detalle({ i, rueda, maximo }: { i: InformeLeido; rueda: Rueda; maximo: number }) {
  const enlace = useEnlace()
  const [senalada, setSenalada] = useState<string>()
  const [caja, ancho] = useAncho<HTMLDivElement>()
  const svg = useRef<SVGSVGElement>(null)
  const nombre = (id: string) => i.leidas.find((t) => t.id === id)?.nombre ?? id
  const nuevas = i.leidas.some((t) => t.enFicha === false)
  return (
    <article aria-label={i.titulo} className="@container entrada-pagina rounded-2xl border border-borde bg-superficie p-5 shadow-tarjeta sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h2 lang="en">{i.titulo}</h2>
          <p className="text-texto-suave">
            Microsoft, {dia(Date.parse(i.fecha))}
            {i.deQuien && (
              <>
                . Sobre{' '}
                <Link to={enlace('/inteligencia', { actor: i.deQuien.id })} className={ENLACE}>
                  {i.deQuien.nombre}
                </Link>
              </>
            )}
          </p>
        </div>
        {i.url && (
          <a href={i.url} target="_blank" rel="noopener noreferrer" className={claseBoton({ tono: 'principal' })}>
            Leer el original
            <ArrowUpRight aria-hidden />
          </a>
        )}
      </header>
      <p className="mt-5 max-w-[34ch] text-2xl leading-tight font-semibold tracking-tight text-balance">{conclusion(i)}</p>

      <div className="mt-6 grid items-start gap-x-8 gap-y-6 @2xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="grid gap-6">
          {SITUACIONES.filter((s) => deSituacion(i, s).length > 0).map((s) => (
            <section key={s}>
              <h3 className="flex items-center gap-2">
                <Muestra tipo={GRUPO[s].marca} plano />
                {GRUPO[s].titulo}
                <span className="cifra font-normal text-texto-suave">{deSituacion(i, s).length}</span>
              </h3>
              {GRUPO[s].detalle && <p className="text-sm text-pretty text-texto-suave">{GRUPO[s].detalle}</p>}
              <ul className="mt-1 grid grid-cols-[minmax(0,1fr)]" onPointerLeave={() => setSenalada(undefined)}>
                {deSituacion(i, s).map((t) => (
                  <Fila key={t.id} t={t} a={enlace('/attack', { caso: undefined, tecnica: t.id })} alSenalar={() => setSenalada(t.id)} />
                ))}
              </ul>
            </section>
          ))}
        </div>
        <div ref={caja} className="mx-auto w-full max-w-sm @max-2xl:order-first">
          <Senalable svg={svg} rueda={rueda} nombre={nombre} alElegir={setSenalada} soloDe={i.leidas.map((t) => t.id)} className="relative">
            <DibujoRueda rueda={rueda} vista={vistaInforme(i)} maximo={maximo} etiqueta={`Dónde caen sus ${i.leidas.length} técnicas en la rueda de ATT&CK`} elegida={senalada} soloMarcadas lado={Math.max(200, ancho)} ref={svg} />
          </Senalable>
        </div>
      </div>

      <div className="mt-6 grid max-w-[72ch] gap-1.5 text-sm text-pretty text-texto-suave">
        {nuevas && <p>«Falta en ATT&CK» quiere decir que la ficha de {i.deQuien!.nombre} no la tiene: puede ser nueva o puede haberse leído mal.</p>}
        <p>
          Las técnicas las encuentra un modelo al leer el texto{i.hermanos > 1 && `, y las frases suman los ${i.hermanos} informes sobre ${i.deQuien!.nombre}`}.{' '}
          <Link to={enlace('/evaluacion', { ver: 'modelos' })} className={ENLACE}>
            Cuánto acierta
          </Link>
        </p>
      </div>
    </article>
  )
}

function Fila({ t, a, alSenalar }: { t: TecnicaLeida; a: string; alSenalar: () => void }) {
  return (
    <li>
      <Link to={a} onPointerEnter={alSenalar} onFocus={alSenalar} className="-mx-2 grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 rounded-lg px-2 py-1.5 hover:bg-superficie-alterna">
        <span className="truncate font-medium">{t.nombre}</span>
        {t.enFicha === false && <span className="text-sm text-aviso">Falta en ATT&CK</span>}
        <span className="col-span-2 text-sm text-texto-suave">
          <span className="font-mono text-xs">{t.id}</span>
          {t.leida && <span className="cifra">{`, en ${t.leida.frases === 1 ? 'una frase' : `${t.leida.frases} frases`}, confianza ${t.leida.confianza} de 100`}</span>}
        </span>
      </Link>
    </li>
  )
}
