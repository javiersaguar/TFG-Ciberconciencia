/** Lo que hace una pieza: qué ha pasado por ella en este ataque, con cuáles habla y en qué parte del código está. */
import { ArrowLeft, ArrowRight, ExternalLink, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { useCobertura } from '@/api/cobertura'
import { useResumen } from '@/api/resumen'
import { Boton, BotonEnlace } from '@/componentes/Boton'
import { claseBoton, ENLACE } from '@/componentes/clases'
import { Filas } from '@/componentes/Filas'
import { Nivel } from '@/componentes/Nivel'
import { useEstadoDatos } from '@/componentes/shell/useEstadoDatos'
import { repartoPorNivel, type Actividad } from '@/dominio/actividad'
import type { Escenario } from '@/dominio/escenario'
import { NOMBRE_FACTOR } from '@/dominio/incidente'
import { tituloIncidente } from '@/dominio/patrones'
import { duracion, enumerar, hora, miles } from '@/dominio/texto'
import { useEnlace } from '@/estado/useCaso'
import { enEsteEquipo } from '@/lib/esteEquipo'
import { cn } from '@/lib/utils'

import { dosDecimales, type Estado } from './cifras'
import { PIEZA, TRAMOS, type IdPieza, type Tramo } from './piezas'

interface Props {
  id: IdPieza
  escenario: Escenario
  actividad: Actividad
  estado: Estado
  alElegir: (id: IdPieza | undefined) => void
}

export function Ficha(props: Props) {
  const { id, alElegir } = props
  const p = PIEZA[id]
  const Icono = p.icono
  return (
    <section key={id} aria-label={p.titulo} className="entrada-pieza flex min-h-0 flex-1 flex-col">
      <header className="flex items-start gap-3 p-4 pb-3">
        <Boton tono="neutro" tamano="icono" aria-label="Volver a las piezas" className="-ml-2 min-[1180px]:hidden" onClick={() => alElegir(undefined)}>
          <ArrowLeft aria-hidden />
        </Boton>
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-acento-suave text-acento max-[1179px]:hidden" aria-hidden>
          <Icono className="size-4.5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg leading-snug">{p.titulo}</h2>
          <p className="text-sm text-texto-suave">{p.tecnologia}</p>
        </div>
        <Boton tono="neutro" tamano="icono" aria-label="Cerrar" title="Cerrar" className="-mt-1 -mr-2 max-[1179px]:hidden" onClick={() => alElegir(undefined)}>
          <X aria-hidden />
        </Boton>
      </header>
      <div className="grid min-h-0 flex-1 content-start gap-5 overflow-y-auto px-4 pb-5">
        <div className="grid gap-2 text-pretty">
          {p.queHace.map((t) => (
            <p key={t}>{t}</p>
          ))}
        </div>
        <EnElAtaque {...props} />
        <Conexiones id={id} alElegir={alElegir} />
        <Apartado titulo="En el repositorio">
          <ul className="grid gap-1">
            {p.ficheros.map((f) => (
              <li key={f}>
                <code className="text-xs break-all text-texto-suave">{f}</code>
              </li>
            ))}
          </ul>
        </Apartado>
        {p.servicio && enEsteEquipo() && (
          <a href={p.servicio.url} target="_blank" rel="noopener noreferrer" title="Solo responde si los servicios están levantados en este equipo" className={cn(claseBoton({ tamano: 'menor' }), 'justify-self-start')}>
            <ExternalLink aria-hidden />
            Abrir {p.servicio.nombre}
          </a>
        )}
      </div>
    </section>
  )
}

function Apartado({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-1.5 text-sm">{titulo}</h3>
      {children}
    </section>
  )
}

function Conexiones({ id, alElegir }: Pick<Props, 'id' | 'alElegir'>) {
  const recibe = TRAMOS.filter((t) => t.hasta === id)
  const entrega = TRAMOS.filter((t) => t.desde === id)
  const fila = (t: Tramo, otra: IdPieza) => (
    <li key={otra}>
      <button type="button" onClick={() => alElegir(otra)} className="group -mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-superficie-alterna">
        <span className="min-w-0 flex-1">
          <span className="font-medium">{PIEZA[otra].titulo}</span>
          <span className="block text-texto-suave">
            {t.que}
            {t.canal && (
              <>
                {', por '}
                <code className="text-xs break-all">{t.canal}</code>
              </>
            )}
          </span>
        </span>
        <ArrowRight className="size-4 shrink-0 text-texto-suave" aria-hidden />
      </button>
    </li>
  )
  return (
    <>
      {recibe.length > 0 && (
        <Apartado titulo="Recibe de">
          <ul>{recibe.map((t) => fila(t, t.desde))}</ul>
        </Apartado>
      )}
      {entrega.length > 0 && (
        <Apartado titulo="Entrega a">
          <ul>{entrega.map((t) => fila(t, t.hasta))}</ul>
        </Apartado>
      )}
    </>
  )
}

const REGISTRO: Record<string, string> = {
  'microsoft-windows-sysmon/operational': 'Sysmon',
  security: 'Seguridad de Windows',
  'microsoft-windows-powershell/operational': 'PowerShell',
  'windows powershell': 'PowerShell, registro clásico',
}
const porcentaje = (parte: number, todo: number) => `${((parte / todo) * 100).toLocaleString('es-ES', { maximumFractionDigits: 1 })} %`

/** Lo que ha pasado por la pieza hasta el momento que se mira. */
function EnElAtaque({ id, escenario: e, actividad, estado: s }: Props) {
  const enlace = useEnlace()
  const { data: cobertura } = useCobertura()
  const { data: resumen } = useResumen()
  const { estado: datos } = useEstadoDatos()
  const verEn = (ruta: string, texto: string) => (
    <BotonEnlace to={enlace(ruta)} tamano="menor" className="mt-3">
      {texto}
      <ArrowRight aria-hidden />
    </BotonEnlace>
  )
  const lista = (cosas: { id: string; antes: string; titulo: string; a: string }[]) => (
    <ol className="grid gap-1.5 text-sm">
      {cosas.map((c) => (
        <li key={c.id} className="flex gap-3">
          <span className="cifra w-14 shrink-0 text-texto-suave">{c.antes}</span>
          <Link to={enlace(c.a)} className={cn(ENLACE, 'min-w-0 break-words')}>
            {c.titulo}
          </Link>
        </li>
      ))}
    </ol>
  )
  const nombre = (i: { patron: (typeof e.incidentes)[number]['patron'] }, equipos: string[]) => tituloIncidente({ patron: i.patron, equipos })
  const nadaAun = <p className="text-sm text-texto-suave">A las {hora(s.momento)} todavía no hay ninguno.</p>

  switch (id) {
    case 'telemetria': {
      const mayor = Math.max(...actividad.registros.map((r) => r.eventos))
      return (
        <Apartado titulo="De dónde salen">
          <ul className="grid gap-2 text-sm">
            {actividad.registros.map((r) => (
              <li key={r.nombre}>
                <span className="flex justify-between gap-3">
                  <span className="min-w-0 break-words">{REGISTRO[r.nombre] ?? r.nombre}</span> <span className="cifra text-texto-suave">{miles(r.eventos)}</span>
                </span>
                <span className="mt-1 block h-1 rounded-full bg-acento" style={{ width: `${(r.eventos / mayor) * 100}%` }} aria-hidden />
              </li>
            ))}
          </ul>
        </Apartado>
      )
    }
    case 'replay':
      return (
        <Apartado titulo="La captura">
          <Filas
            filas={[
              ['Empieza', hora(e.inicio)],
              ['Acaba', hora(e.fin)],
              ['Dura', duracion(e.fin - e.inicio)],
            ]}
          />
        </Apartado>
      )
    case 'normalizador':
    case 'dlq':
      return s.lectura ? (
        <Apartado titulo="En toda la captura">
          <Filas
            filas={[
              ['Leídos', miles(s.lectura.lineas)],
              ['Traducidos', `${miles(s.lectura.lineas - s.lectura.rechazadas)} (${porcentaje(s.lectura.lineas - s.lectura.rechazadas, s.lectura.lineas)})`],
              ['Rechazados', `${miles(s.lectura.rechazadas)} (${porcentaje(s.lectura.rechazadas, s.lectura.lineas)})`],
            ]}
          />
        </Apartado>
      ) : null
    case 'deteccion':
      return (
        <Apartado titulo={`Hasta las ${hora(s.momento)}`}>
          <ul className="grid gap-1.5 text-sm">
            {repartoPorNivel(actividad.alertas.slice(0, s.alertas)).map((n) => (
              <li key={n.nivel} className="flex items-center justify-between gap-3">
                <Nivel nivel={n.nivel} /> <span className="cifra">{miles(n.alertas)}</span>
              </li>
            ))}
          </ul>
          {!s.alertas && <p className="text-sm text-texto-suave">Todavía no ha saltado ninguna regla.</p>}
          {cobertura && <p className="mt-2 text-sm text-pretty text-texto-suave">{`Hay ${miles(cobertura.reglas)} reglas cargadas.`}</p>}
          {verEn('/alertas', 'Ver alertas')}
        </Apartado>
      )
    case 'cep':
      return (
        <Apartado titulo="Incidentes que ha encontrado">
          {s.incidentes.length
            ? lista(s.incidentes.map((i) => ({ id: i.id, antes: hora(i.hasta), titulo: nombre(i, i.equipos.map((x) => x.nombre)), a: `/incidentes?id=${i.id}` })))
            : nadaAun}
        </Apartado>
      )
    case 'grafo':
      return (
        <Apartado titulo={`Hasta las ${hora(s.momento)}`}>
          <Filas
            filas={[
              ['Pasos deducidos', e.pasos.filter((p) => p.desde <= s.momento).length],
              ['Demostrados', s.pasos],
              ['Equipos', e.equipos.length],
              ['Cuentas', e.cuentas.length],
            ]}
          />
          {verEn('/ataque', 'Ver el grafo')}
        </Apartado>
      )
    case 'scoring':
      return (
        <Apartado titulo="El orden, de más a menos urgente">
          {s.prioridades.length ? lista(s.prioridades.map((i) => ({ id: i.id, antes: dosDecimales(i.puntuacion), titulo: nombre(i, i.equipos), a: `/incidentes?id=${i.id}&vista=prioridad` }))) : nadaAun}
          <p className="mt-3 text-sm text-pretty text-texto-suave">Suma {enumerar(FACTORES.map((f) => NOMBRE_FACTOR[f].toLowerCase()))}.</p>
        </Apartado>
      )
    case 'clickhouse':
      return resumen ? (
        <Apartado titulo="Con todas las capturas">
          <Filas
            filas={[
              ['Eventos', miles(resumen.eventos)],
              ['Alertas', miles(resumen.alertas)],
              ['Incidentes', miles(resumen.incidentes)],
            ]}
          />
        </Apartado>
      ) : null
    case 'cti':
      return (
        <div className="flex flex-wrap gap-2">
          {verEn('/inteligencia', 'Ver actores')}
          {verEn('/indicadores', 'Ver indicadores')}
        </div>
      )
    case 'api':
      return (
        <Apartado titulo="Ahora mismo">
          <p className="text-sm text-pretty text-texto-suave">{datos.origen === 'copia' ? 'No responde: esta página usa la copia guardada.' : 'Responde, y esta página usa sus datos.'}</p>
        </Apartado>
      )
    case 'prometheus':
    case 'grafana':
      return <div>{verEn('/observabilidad', 'Ver cuadros')}</div>
    default:
      return null
  }
}

/** Los cinco que hoy cuentan; `cti_match` y `anomaly` están en el contrato pero sin dato. */
const FACTORES = ['confidence', 'tactic_progress', 'asset_criticality', 'path_proximity', 'exploitability'] as const
