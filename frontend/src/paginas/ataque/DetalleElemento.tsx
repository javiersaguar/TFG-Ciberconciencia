/**
 * Lo que se sabe de la pieza elegida en el grafo: qué es, en qué se basa, sus datos y por dónde seguir.
 *
 * Todo el contenido es texto plano: programas, reglas y cuentas vienen de telemetría que escribe quien ataca.
 */
import { ArrowLeft, Box, ChartNoAxesGantt, ShieldAlert } from 'lucide-react'
import { Link } from 'react-router'
import { useEffect, useRef } from 'react'

import { useDetalle } from '@/api/incidentes'
import { Boton, BotonEnlace } from '@/componentes/Boton'
import { ENLACE } from '@/componentes/clases'
import { Filas } from '@/componentes/Filas'
import { Nivel } from '@/componentes/Nivel'
import { BotonPreguntar } from '@/copiloto/BotonPreguntar'
import type { Actividad } from '@/dominio/actividad'
import type { Escenario } from '@/dominio/escenario'
import { nombreUsuario } from '@/dominio/historia'
import { NOMBRE_FACTOR, type Evidencia } from '@/dominio/incidente'
import { QUE_ES } from '@/dominio/patrones'
import { detallePaso } from '@/dominio/pasos'
import { enumerar, hora, mayuscula, miles } from '@/dominio/texto'
import type { IdCaso } from '@/estado/caso'
import { escribirMomento } from '@/estado/momento'
import { useEnlace } from '@/estado/useCaso'
import { cn } from '@/lib/utils'
import { alrededorDe, escribirRango } from '@/paginas/cronologia/linea'

import { ESTILO_FUNDAMENTO } from './estilo'
import { idIncidente, loQueConsigue, type Arista, type GrafoAtaque, type Nodo } from './grafo'
import { equipoDeNodo, esArista, NOMBRE_FUNDAMENTO, NOMBRE_RELACION, nombreDe, QUE_ES_FUNDAMENTO } from './logica'

interface Props {
  grafo: GrafoAtaque
  elemento: Nodo | Arista
  e: Escenario
  actividad: Actividad
  evidencias: ReadonlyMap<string, Evidencia>
  caso: IdCaso
  alElegir: (id: string | null) => void
}

const TIPO: Record<Nodo['tipo'], string> = {
  equipo: 'Equipo',
  hecho: 'Lo que pasó',
  programa: 'Programa que salta',
  cuenta: 'Cuenta',
  incidente: 'Incidente',
  exterior: 'Dirección del atacante',
  posible: 'Lo que podría pasar',
}

export function DetalleElemento(props: Props) {
  const { grafo, elemento: x, e, caso, alElegir } = props
  // Al elegir desde la lista, el botón pulsado desaparece: sin esto, quien va con teclado se quedaría sin foco.
  const volver = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (document.activeElement === document.body) volver.current?.focus({ preventScroll: true })
  }, [])
  const enlace = useEnlace()
  const estilo = ESTILO_FUNDAMENTO[x.fundamento]
  const Icono = estilo.icono
  const equipo = esArista(x) ? undefined : equipoDeNodo(x)
  const deIncidente = !esArista(x) && x.tipo === 'incidente'
  const incidentes = x.incidentes.flatMap((id) => grafo.nodos.find((n) => n.id === idIncidente(id)) ?? [])
  const rango = x.ms !== undefined && !(!esArista(x) && x.tipo === 'posible') ? alrededorDe({ desde: x.ms, hasta: x.hasta ?? x.ms }, { desde: e.inicio, hasta: e.fin }) : undefined
  return (
    <section aria-label="Detalle" className="entrada-pieza flex min-h-0 flex-1 flex-col">
      <div className="border-b border-borde p-2">
        <Boton ref={volver} tono="neutro" tamano="menor" onClick={() => alElegir(null)}>
          <ArrowLeft aria-hidden />
          Volver
        </Boton>
      </div>
      <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto p-4" aria-live="polite">
        <header>
          <p className="text-xs text-texto-suave">{esArista(x) ? NOMBRE_RELACION[x.relacion] : TIPO[x.tipo]}</p>
          <h2 className="mt-0.5 text-lg leading-snug break-words">{esArista(x) ? `${nombreDe(grafo, x.origen)} → ${nombreDe(grafo, x.destino)}` : x.titulo}</h2>
          <p className={cn('mt-1.5 flex items-center gap-1.5 text-sm font-medium', estilo.tinta)}>
            <Icono className="size-4 shrink-0" aria-hidden />
            {NOMBRE_FUNDAMENTO[x.fundamento]}
          </p>
          {!(!esArista(x) && x.tipo === 'equipo') && <p className="text-sm text-texto-suave">{QUE_ES_FUNDAMENTO[x.fundamento]}</p>}
        </header>
        {esArista(x) ? <DeRelacion {...props} a={x} /> : <DeNodo {...props} n={x} />}
        {incidentes.length > 0 && !deIncidente && (
          <section>
            <h3 className="text-sm">{incidentes.length === 1 ? 'Es parte de' : 'Es parte de estos incidentes'}</h3>
            <ul className="mt-0.5 grid gap-0.5 text-sm">
              {incidentes.map((i) => (
                <li key={i.id}>
                  <button type="button" onClick={() => alElegir(i.id)} className={cn(ENLACE, 'text-left')}>
                    {i.titulo}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        <nav aria-label="Seguir por" className="flex flex-wrap gap-2">
          {rango && (
            <BotonEnlace tamano="menor" to={enlace('/cronologia', { ...escribirRango(rango), equipo, sel: undefined })}>
              <ChartNoAxesGantt aria-hidden />
              Cronología
            </BotonEnlace>
          )}
          {x.ms !== undefined && (
            <BotonEnlace tamano="menor" to={enlace('/conciencia', { t: escribirMomento(deIncidente ? x.hasta! : x.ms, e), sel: undefined, incidente: undefined })}>
              <Box aria-hidden />
              La red entonces
            </BotonEnlace>
          )}
          {equipo && (
            <BotonEnlace tamano="menor" to={enlace('/alertas', deIncidente ? { incidente: x.incidentes[0] } : { buscar: equipo })}>
              <ShieldAlert aria-hidden />
              Sus alertas
            </BotonEnlace>
          )}
          <BotonPreguntar {...preguntaSobre(x)} caso={caso} />
        </nav>
      </div>
    </section>
  )
}

function DeNodo({ grafo, n, e, evidencias, actividad, alElegir }: Props & { n: Nodo }) {
  const enlace = useEnlace()
  switch (n.tipo) {
    case 'hecho': {
      const reglas = [...new Set(n.momentos.flatMap((m) => m.reglas))].flatMap((id) => n.incidentes.flatMap((i) => evidencias.get(i)?.reglas.find((r) => r.id === id) ?? []).slice(0, 1))
      const orden = n.momentos.flatMap((m) => m.principal.orden ?? [])[0]
      const porque = n.momentos.find((m) => m.porque)?.porque
      const otros = [...new Set(n.momentos.map((m) => m.frase))].filter((f) => f !== n.titulo)
      return (
        <>
          {porque && <p className="text-sm text-texto-suave">{porque}</p>}
          {otros.length > 0 && (
            <p className="text-sm">
              A la vez: <span className="text-texto-suave">{enumerar(otros.map((f) => f[0].toLowerCase() + f.slice(1)))}.</span>
            </p>
          )}
          <Filas
            filas={[
              ['Hora', n.hasta! - n.ms! >= 1000 ? `${hora(n.ms!)} a ${hora(n.hasta!)}` : hora(n.ms!)],
              ['Equipo', n.carril],
              !!n.cuenta && ['Cuenta', n.cuenta],
              n.veces > 1 && ['Veces', n.veces],
            ]}
          />
          {orden && <pre className="max-h-40 overflow-auto rounded-lg bg-superficie-alterna p-2.5 font-mono text-xs break-all whitespace-pre-wrap">{orden}</pre>}
          {reglas.length > 0 && (
            <section>
              <h3 className="text-sm">{reglas.length === 1 ? 'Regla que saltó' : 'Reglas que saltaron'}</h3>
              <ul className="mt-1 grid gap-1.5 text-sm">
                {reglas.map((r) => (
                  <li key={r.id}>
                    <span className="break-words">{r.titulo}</span> <Nivel nivel={r.nivel} className="text-xs" />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )
    }
    case 'equipo': {
      const activos = e.activos.filter((a) => a.equipo === n.titulo)
      const alertas = actividad.alertas.filter((a) => a.equipo === n.titulo).length
      const cuentas = grafo.nodos.filter((x) => x.tipo === 'cuenta' && x.carril === n.titulo)
      return (
        <Filas
          filas={[
            ['Papel', n.equipo.papel === 'controlador' ? 'Controlador del dominio' : 'Puesto de trabajo'],
            ['Dirección', n.equipo.ips.join(', ') || n.titulo],
            n.equipo.vigilado ? ['Alertas', miles(alertas)] : ['Vigilancia', 'No envía registros: lo que pase en él no se ve'],
            n.tomadoDesde !== undefined && ['Tomado', `desde las ${hora(n.tomadoDesde)}`],
            activos.length > 0 && ['Guarda', enumerar(activos.map((a) => a.nombre))],
            cuentas.length > 0 && ['Cuentas', enumerar(cuentas.map((c) => c.titulo))],
            n.incidentes.length > 0 && ['Incidentes', n.incidentes.length],
          ]}
        />
      )
    }
    case 'cuenta': {
      const suyos = grafo.nodos.filter((x) => x.tipo === 'hecho' && x.carril === n.carril && x.cuenta === n.cuenta)
      const otras = grafo.nodos.filter((x) => x.tipo === 'cuenta' && x.cuenta === n.cuenta && x.id !== n.id).map((x) => (x.tipo === 'cuenta' ? x.carril : ''))
      return (
        <>
          <Filas filas={[['Se usa en', enumerar([n.carril, ...otras])], ['Por primera vez', hora(n.ms!)]]} />
          <section>
            <h3 className="text-sm">Lo que se hizo con ella en {n.carril}</h3>
            <ul className="mt-1 grid gap-1 text-sm">
              {suyos.map((h) => (
                <li key={h.id}>
                  <button type="button" onClick={() => alElegir(h.id)} className={cn(ENLACE, 'text-left')}>
                    {h.titulo}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </>
      )
    }
    case 'programa':
      return <Conexiones conexiones={n.conexiones} />
    case 'exterior': {
      const contactos = grafo.aristas.filter((a) => a.destino === n.id && a.contactos).flatMap((a) => a.contactos!.map((c) => ({ equipo: nombreDe(grafo, a.origen), ...c })))
      return (
        <>
          <p className="text-sm text-texto-suave">Es del atacante según el plan del ejercicio. En una red de verdad no se sabría hasta conocer el primer incidente.</p>
          <ul className="grid gap-1 text-sm">
            {contactos.map((c) => (
              <li key={`${c.equipo}-${c.puerto}`} className="cifra">
                {c.equipo}, puerto {c.puerto}: <span className="text-texto-suave">{miles(c.eventos)} {c.eventos === 1 ? 'contacto' : 'contactos'} desde las {hora(c.desde)}</span>
              </li>
            ))}
          </ul>
        </>
      )
    }
    case 'incidente':
      return (
        <>
          <p className="text-sm text-texto-suave">{QUE_ES[n.patron]}</p>
          <Filas filas={[['Empieza', hora(n.ms!)], ['Acaba', hora(n.hasta!)]]} />
          <Prioridad id={n.incidentes[0]} />
          <Link to={enlace('/incidentes', { id: n.incidentes[0], caso: undefined, sel: undefined })} className={cn(ENLACE, 'text-sm')}>
            Abrir el incidente
          </Link>
        </>
      )
    case 'posible':
      return (
        <>
          <p className="text-sm">
            Desde {n.desdeEquipo} conseguiría {loQueConsigue(n.paso)}. <span className="text-texto-suave">{mayuscula(detallePaso(n.paso, e.fin))}.</span>
          </p>
          <Link to={enlace('/conciencia', { t: undefined, sel: undefined })} className={cn(ENLACE, 'text-sm')}>
            Probar cómo evitarlo
          </Link>
        </>
      )
  }
}

function DeRelacion({ a }: Props & { a: Arista }) {
  return (
    <>
      <p className="text-sm">
        <span className="font-medium">{a.titulo}.</span> <span className="text-texto-suave">{a.explicacion}</span>
      </p>
      {a.conexiones && <Conexiones conexiones={a.conexiones} />}
      {a.contactos && (
        <Filas filas={a.contactos.map((c) => [`Puerto ${c.puerto}`, `${miles(c.eventos)} ${c.eventos === 1 ? 'contacto' : 'contactos'} desde las ${hora(c.desde)}`] as const)} />
      )}
    </>
  )
}

function Conexiones({ conexiones }: { conexiones: NonNullable<Arista['conexiones']> }) {
  const cuentas = [...new Set(conexiones.flatMap((c) => (c.usuario ? [nombreUsuario(c.usuario)] : [])))]
  const puertos = [...new Set(conexiones.map((c) => c.puerto))].map((p) => [p, conexiones.filter((c) => c.puerto === p)] as const).sort((a, b) => b[1].length - a[1].length)
  return (
    <>
      <Filas filas={[['Va de', `${conexiones[0].origen} a ${conexiones[0].destino}`], ['Entre', `${hora(conexiones[0].en)} y ${hora(conexiones.at(-1)!.en)}`], cuentas.length > 0 && ['Cuenta', enumerar(cuentas)]]} />
      <ul className="grid gap-1 text-sm">
        {puertos.map(([puerto, suyas]) => (
          <li key={puerto} className="cifra">
            {suyas[0].servicio}, puerto {puerto}: <span className="text-texto-suave">{miles(suyas.length)} {suyas.length === 1 ? 'conexión' : 'conexiones'}</span>
          </li>
        ))}
      </ul>
    </>
  )
}

/** De dónde sale su prioridad, factor a factor. La calcula la API. */
function Prioridad({ id }: { id: string }) {
  const { data: d } = useDetalle(id)
  if (!d) return null
  return (
    <section>
      <h3 className="flex items-baseline justify-between text-sm">
        Prioridad <span className="cifra text-lg">{Math.round(d.puntuacion * 100)}</span>
      </h3>
      <ul className="mt-1 grid gap-1 text-sm">
        {d.factores
          .toSorted((a, b) => b.aporta - a.aporta)
          .map((f) => (
            <li key={f.nombre} className="flex justify-between gap-3">
              <span className="text-texto-suave">{NOMBRE_FACTOR[f.nombre] ?? f.nombre}</span>
              <span className="cifra whitespace-nowrap">
                {Math.round(f.aporta * 100)} <span className="text-texto-suave">de {Math.round(f.peso * 100)}</span>
              </span>
            </li>
          ))}
      </ul>
    </section>
  )
}

/** La pregunta que tiene sentido para cada pieza: siempre una que el Copiloto sabe responder. */
function preguntaSobre(x: Nodo | Arista) {
  const seleccion = { tipo: 'nodo' as const, id: x.id, etiqueta: x.titulo }
  if (esArista(x)) return { pregunta: '¿Hubo movimiento lateral?', seleccion }
  if (x.tipo === 'incidente') return { pregunta: 'Explícame este incidente', seleccion: { tipo: 'incidente' as const, id: x.incidentes[0], etiqueta: x.titulo } }
  if (x.tipo === 'posible') return { pregunta: '¿Hasta dónde puede llegar?', seleccion }
  const equipo = equipoDeNodo(x)
  return { pregunta: equipo ? `¿Qué pasó en ${equipo}?` : '¿Qué está pasando?', seleccion }
}
