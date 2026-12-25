/** Una técnica: si se detecta, qué reglas han saltado, dónde y en qué incidentes. */
import { ArrowLeft, ArrowUpRight, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { useAlertas } from '@/api/alertas'
import { useAmenazas } from '@/api/amenazas'
import { useIncidentes } from '@/api/incidentes'
import { Boton, BotonEnlace } from '@/componentes/Boton'
import { Huecos } from '@/componentes/Cargando'
import { ENLACE } from '@/componentes/clases'
import type { AlertaSuelta } from '@/dominio/actividad'
import { ocurreFuera, TACTICA_ES, type CoberturaTecnica, type EstadoTecnica, type Subtecnica, type Tactica, type Tecnica } from '@/dominio/cobertura'
import { enumerar, hora, miles } from '@/dominio/texto'
import type { Extra } from '@/estado/caso'
import { useEnlace } from '@/estado/useCaso'
import { cn } from '@/lib/utils'

import { claseCasilla } from './colores'
import { equiposDe, lleva, nivelDeCalor, reglasDeAlertas, reglasDeFilas, urlTecnica, type Capa, type ReglaVista } from './logica'

interface Props {
  familia: Tecnica
  variante: Subtecnica | undefined
  tacticas: readonly Tactica[]
  capa: Capa
  maximo: number
  /** Capturas con las que se ha probado. */
  capturas: number
  /** Si se mira un solo ataque: su captura, su nombre y sus alertas. */
  ataque: { captura: string; titulo: string; alertas: readonly AlertaSuelta[] } | undefined
  alElegir: (id: string | undefined) => void
}

export function FichaTecnica({ familia, variante, tacticas, capa, maximo, capturas, ataque, alElegir }: Props) {
  const enlace = useEnlace()
  const t = variante ?? familia
  // En cualquier captura si no se ha elegido un ataque.
  const lugar: Extra = ataque ? {} : { caso: 'todas' }
  const suyas = tacticas.filter((x) => x.tecnicas.some((y) => y.id === familia.id))
  const fuera = ocurreFuera(suyas.map((x) => x.clave))
  return (
    <article aria-labelledby="titulo-tecnica" className="entrada-pieza p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Boton tono="neutro" tamano="menor" onClick={() => alElegir(undefined)} className="mb-2 -ml-2.5 lg:hidden">
            <ArrowLeft aria-hidden />
            Matriz
          </Boton>
          <h2 id="titulo-tecnica" className="text-lg break-words">{t.nombre}</h2>
          <p className="text-sm text-texto-suave">
            <span className="font-mono">{t.id}</span>. {enumerar(suyas.map((x) => TACTICA_ES[x.clave] ?? x.nombre))}.
          </p>
        </div>
        <Boton tono="neutro" tamano="icono" aria-label="Cerrar la ficha" onClick={() => alElegir(undefined)} className="-mt-1.5 -mr-1.5 max-lg:hidden">
          <X aria-hidden />
        </Boton>
      </div>

      <p className="mt-3">{t.estado === 'sin_regla' && fuera ? 'No la busca ninguna regla: ocurre fuera de la red, antes de entrar.' : resumen(t, capturas, ataque)}</p>

      {t.reglas > 0 && (
        <dl className="cifra mt-4 grid grid-cols-2 gap-4">
          <Cifra nombre={t.reglas === 1 ? 'Regla que la busca' : 'Reglas que la buscan'} valor={t.reglas} />
          <Cifra nombre={t.alertas === 1 ? 'Alerta' : 'Alertas'} valor={t.alertas} />
        </dl>
      )}

      {t.alertas > 0 && (
        <>
          {ataque && <Equipos equipos={equiposDe(ataque.alertas, t.id)} />}
          <Bloque titulo="Reglas que han saltado">{ataque ? <Reglas reglas={reglasDeAlertas(ataque.alertas, t.id)} /> : <ReglasDeTodas id={t.id} />}</Bloque>
          <Incidentes id={t.id} captura={ataque?.captura} lugar={lugar} />
          <BotonEnlace to={enlace('/alertas', { buscar: t.id, ...lugar })} className="mt-4 w-full">Ver sus alertas</BotonEnlace>
        </>
      )}

      {familia.variantes.length > 0 && (
        <Bloque titulo="Variantes">
          <ul className="-mx-2 grid">
            {variante && (
              <li>
                <Fila t={familia} nombre="Todas" capa={capa} maximo={maximo} alElegir={alElegir} />
              </li>
            )}
            {familia.variantes.map((v) => (
              <li key={v.id}>
                <Fila t={v} nombre={v.nombre} capa={capa} maximo={maximo} elegida={v.id === variante?.id} alElegir={alElegir} />
              </li>
            ))}
          </ul>
        </Bloque>
      )}

      <QuienLaUsa id={t.id} />

      <a href={urlTecnica(t.id)} target="_blank" rel="noopener noreferrer" className={cn(ENLACE, 'mt-5 inline-flex items-center gap-1 text-sm')}>
        Descripción en MITRE ATT&CK
        <ArrowUpRight className="size-3.5" aria-hidden />
      </a>
    </article>
  )
}

function resumen(t: CoberturaTecnica & { estado: EstadoTecnica }, capturas: number, ataque: Props['ataque']): string {
  if (t.estado === 'sin_regla') return 'No la busca ninguna regla: si ocurre, aquí no se verá.'
  if (t.estado === 'con_regla') return `${t.reglas === 1 ? 'Hay una regla que la busca y no ha saltado' : `Hay ${t.reglas} reglas que la buscan y ninguna ha saltado`} ${ataque ? `en ${ataque.titulo}` : `en las ${capturas} capturas`}.`
  if (!ataque) return `Se ha visto en ${t.capturas} de las ${capturas} capturas.`
  const horas = ataque.alertas.filter((a) => a.tecnicas.some((x) => x === t.id || x.startsWith(`${t.id}.`))).map((a) => hora(a.en))
  const [desde, hasta] = [horas[0], horas.at(-1)]
  return `Se ha visto en ${ataque.titulo}, ${desde === hasta ? `a las ${desde}` : `de ${desde} a ${hasta}`}.`
}

function Cifra({ nombre, valor }: { nombre: string; valor: number }) {
  return (
    <div>
      <dt className="text-sm text-texto-suave">{nombre}</dt>
      <dd className="text-2xl font-semibold">{miles(valor)}</dd>
    </div>
  )
}

function Bloque({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="mt-5">
      <h3 className="mb-1.5">{titulo}</h3>
      {children}
    </section>
  )
}

function Equipos({ equipos }: { equipos: { equipo: string; alertas: number }[] }) {
  return (
    <Bloque titulo="Dónde">
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {equipos.map((x) => (
          <li key={x.equipo}>
            {x.equipo} <span className="cifra text-texto-suave">{miles(x.alertas)}</span>
          </li>
        ))}
      </ul>
    </Bloque>
  )
}

/** Cuántas se nombran; de las demás se dice el número. */
const NOMBRADAS = 5

function Reglas({ reglas }: { reglas: readonly ReglaVista[] }) {
  const resto = reglas.length - NOMBRADAS
  return (
    <>
      <ul className="grid gap-1.5 text-sm">
        {reglas.slice(0, NOMBRADAS).map((r) => (
          <li key={r.titulo} className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 break-words">{r.titulo}</span>
            <span className="cifra text-texto-suave">{miles(r.alertas)}</span>
          </li>
        ))}
      </ul>
      {resto > 0 && <p className="mt-1.5 text-sm text-texto-suave">{resto === 1 ? 'Y otra más.' : `Y otras ${resto}.`}</p>}
    </>
  )
}

function ReglasDeTodas({ id }: { id: string }) {
  const { data, error } = useAlertas()
  if (error) return <p className="text-sm text-texto-suave">No se han podido leer las alertas.</p>
  return data ? <Reglas reglas={reglasDeFilas(data.filas, id)} /> : <Huecos alturas={[18, 18, 18]} />
}

function Incidentes({ id, captura, lugar }: { id: string; captura: string | undefined; lugar: Extra }) {
  const enlace = useEnlace()
  const suyos = useIncidentes().data?.incidentes.filter((i) => (!captura || i.captura === captura) && i.tecnicas.some((x) => x === id || x.startsWith(`${id}.`)))
  if (!suyos) return null
  return (
    <p className="mt-4 text-sm">
      {suyos.length === 0 ? (
        'No forma parte de ningún incidente.'
      ) : (
        <BotonEnlace tono="sutil" tamano="menor" to={enlace('/incidentes', { buscar: id, ...lugar })} className="-ml-2.5">
          {suyos.length === 1 ? 'Está en un incidente' : `Está en ${suyos.length} incidentes`}
        </BotonEnlace>
      )}
    </p>
  )
}

/** Qué grupos de ATT&CK la usan y qué informes la cuentan. */
function QuienLaUsa({ id }: { id: string }) {
  const enlace = useEnlace()
  const { data } = useAmenazas()
  if (!data) return null
  const grupos = data.grupos.filter((g) => lleva([...g.tecnicas], id)).length
  // De los informes solo se sabe la técnica, no la variante.
  const familia = id.slice(0, 5)
  const informes = data.informes.filter((i) => i.tecnicas.includes(familia)).length
  return (
    <Bloque titulo="Quién la usa">
      <p className="text-sm">
        {grupos === 0 ? 'Ningún grupo de ATT&CK, que se sepa.' : (
          <Link to={enlace('/inteligencia', { tecnica: id })} className={ENLACE}>
            {grupos === 1 ? 'Un grupo' : `${grupos} de los ${data.grupos.length} grupos`} de ATT&CK
          </Link>
        )}
        {informes > 0 && (
          <>
            {grupos > 0 && '. '}
            <Link to={enlace('/informes', { buscar: familia })} className={ENLACE}>
              {informes === 1 ? 'La cuenta un informe' : `La cuentan ${informes} informes`}
            </Link>
          </>
        )}
      </p>
    </Bloque>
  )
}

interface PropsFila {
  t: Subtecnica
  nombre: string
  capa: Capa
  maximo: number
  elegida?: boolean
  alElegir: (id: string) => void
}

function Fila({ t, nombre, capa, maximo, elegida, alElegir }: PropsFila) {
  return (
    <button
      type="button"
      aria-current={elegida || undefined}
      onClick={() => alElegir(t.id)}
      className={cn('flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm', elegida ? 'bg-acento-suave' : 'hover:bg-superficie-alterna')}
    >
      <span aria-hidden className={cn('size-3 shrink-0 rounded-[3px] border', claseCasilla(t.estado, nivelDeCalor(t[capa], maximo)))} />
      <span className="min-w-0 flex-1">{nombre}</span>
      <span className="cifra text-texto-suave">{t.estado === 'sin_regla' ? 'sin regla' : miles(t[capa])}</span>
    </button>
  )
}
