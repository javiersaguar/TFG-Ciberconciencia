/**
 * ¿Qué hago ahora? Un plan para todo el ataque o para un incidente: las acciones en orden, por qué, qué cuestan y qué
 * le queda al atacante según se van haciendo. Aquí no se ejecuta nada: el plan se copia y lo aplica una persona.
 *
 *   /respuesta?caso=dia2            todo el ataque
 *   /respuesta?caso=dia2&id=…       uno de sus incidentes
 *   /respuesta?caso=todas&id=…      un incidente de cualquier captura
 *   /respuesta?caso=helios&t=62     la simulación, en el segundo 62
 */
import { ChartNoAxesGantt, SearchX, ShieldCheck, TriangleAlert, Waypoints } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'

import { useActividad } from '@/api/actividad'
import { useNombreCaptura } from '@/api/alertas'
import { useEscenarios } from '@/api/escenarios'
import { useEvidencias, useIncidentes } from '@/api/incidentes'
import { Aviso, Fallo } from '@/componentes/Aviso'
import { Boton, BotonEnlace } from '@/componentes/Boton'
import { Buscador } from '@/componentes/Buscador'
import { Huecos } from '@/componentes/Cargando'
import { SelectorCaso, type OpcionCaso } from '@/componentes/shell/SelectorCaso'
import { BotonPreguntar } from '@/copiloto/BotonPreguntar'
import type { Incidente } from '@/dominio/incidente'
import { tituloIncidente } from '@/dominio/patrones'
import { horaCorta, tramo } from '@/dominio/texto'
import { CASOS, casoDeCaptura, type IdCaso } from '@/estado/caso'
import { escribirMedidas, escribirMomento } from '@/estado/momento'
import { useDescartados } from '@/estado/triaje'
import { useCaso, useEnlace, useParametros } from '@/estado/useCaso'
import { useEstadoSimulaciones } from '@/paginas/conciencia/estadoSimulaciones'
import { organizacion } from '@/paginas/conciencia/organizaciones'
import { filtrarIncidentes, porCobertura } from '@/paginas/incidentes/filtro'

import { ListaCasos, type OpcionPlan } from './ListaCasos'
import { medidasDe, planDeAtaque, planDeIncidente } from './planes'
import { leerInstante, planSimulado } from './simulado'
import { VistaPlan } from './VistaPlan'

type Alcance = IdCaso | 'todas'
const ALCANCES: readonly OpcionCaso<Alcance>[] = [
  { id: 'dia2', titulo: CASOS.dia2.titulo, detalle: CASOS.dia2.detalle },
  { id: 'dia1', titulo: CASOS.dia1.titulo, detalle: CASOS.dia1.detalle },
  { id: 'todas', titulo: 'Todas las capturas', detalle: 'Un plan para cualquiera de los incidentes detectados' },
  { id: 'helios', titulo: CASOS.helios.titulo, detalle: CASOS.helios.detalle, simulado: true },
]
const TODO = 'todo'

const Reja = ({ lista, children }: { lista: ReactNode; children: ReactNode }) => (
  <div className="grid items-start gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
    <div className="min-w-0 lg:sticky lg:top-[4.5rem] lg:max-h-[calc(100dvh-5.5rem)] lg:overflow-y-auto">{lista}</div>
    {children}
  </div>
)

export default function PaginaRespuesta() {
  const [, cambiar] = useParametros()
  const alcance = useCaso<Alcance>(['dia2', 'dia1', 'todas', 'helios'])
  return (
    <>
      <SelectorCaso opciones={ALCANCES} valor={alcance} alElegir={(caso) => cambiar({ caso, id: undefined, t: undefined, buscar: undefined })} />
      {alcance === 'helios' ? <Simulacion /> : <Reales alcance={alcance} />}
    </>
  )
}

function Reales({ alcance }: { alcance: Exclude<Alcance, 'helios'> }) {
  const { data, error, refetch } = useIncidentes()
  const nombre = useNombreCaptura()
  const descartados = useDescartados()
  const [params, cambiar] = useParametros()
  const texto = params.get('buscar') ?? ''
  const pedido = params.get('id')

  if (error) return <Fallo error={error} reintentar={() => void refetch()} />
  if (!data) return <Cargando />

  const elegir = (id: string) => cambiar({ id: id === TODO ? undefined : id })
  const opcion = (i: Incidente, detalle: string): OpcionPlan => ({ id: i.id, titulo: tituloIncidente(i), detalle })

  if (alcance === 'todas') {
    const visibles = filtrarIncidentes(data.incidentes, { texto }, nombre)
    const elegido = data.incidentes.find((i) => i.id === pedido) ?? visibles[0]
    return (
      <Reja
        lista={
          <div className="grid gap-4">
            <Buscador etiqueta="Buscar incidentes" placeholder="Equipo, técnica o captura" valor={texto} alEscribir={(t) => cambiar({ buscar: t, id: undefined })} />
            <ListaCasos
              etiqueta="Incidentes"
              valor={elegido?.id ?? ''}
              alElegir={elegir}
              grupos={porCobertura(visibles).map((g) => ({ titulo: g.cobertura === 1 ? 'Con mapa de la red' : 'Sin mapa de la red', opciones: g.incidentes.map((i) => opcion(i, nombre(i.captura))) }))}
            />
          </div>
        }
      >
        {elegido ? (
          <PlanReal key={elegido.id} incidentes={[elegido]} captura={elegido.captura} />
        ) : (
          <Aviso icono={SearchX} titulo="Ningún incidente coincide">
            <Boton onClick={() => cambiar({ buscar: undefined })}>Quitar filtros</Boton>
          </Aviso>
        )}
      </Reja>
    )
  }

  const captura = CASOS[alcance].captura!
  const suyos = data.incidentes.filter((i) => i.captura === captura)
  const abiertos = suyos.filter((i) => !descartados.has(i.id))
  const elegido = suyos.find((i) => i.id === pedido)
  return (
    <Reja
      lista={
        <ListaCasos
          etiqueta="Plan para"
          valor={elegido?.id ?? TODO}
          alElegir={elegir}
          grupos={[
            { opciones: [{ id: TODO, titulo: 'Todo el ataque', detalle: abiertos.length === 1 ? 'Un incidente' : `${abiertos.length} incidentes juntos` }] },
            { titulo: 'Solo un incidente', opciones: suyos.map((i) => opcion(i, descartados.has(i.id) ? 'Falsa alarma' : tramo(i.desde, i.hasta, horaCorta))) },
          ]}
        />
      }
    >
      {elegido ? (
        <PlanReal key={elegido.id} incidentes={[elegido]} captura={captura} />
      ) : abiertos.length ? (
        <PlanReal key={captura} incidentes={abiertos} captura={captura} entero />
      ) : (
        <Aviso icono={ShieldCheck} titulo="No queda nada que resolver">
          <p>Has marcado todos los incidentes de este ataque como falsas alarmas.</p>
        </Aviso>
      )}
    </Reja>
  )
}

function PlanReal({ incidentes, captura, entero = false }: { incidentes: readonly Incidente[]; captura: string; entero?: boolean }) {
  const enlace = useEnlace()
  const nombre = useNombreCaptura()
  const escenarios = useEscenarios()
  const escenario = escenarios.data?.escenarios.find((e) => e.captura === captura)
  const actividad = useActividad(escenario?.id)
  const { evidencias, error, refetch } = useEvidencias(incidentes.map((i) => i.id))
  const red = useMemo(() => (escenario && actividad.data ? { escenario, actividad: actividad.data } : undefined), [escenario, actividad.data])
  const falta = !escenarios.data || !evidencias || (escenario && !red)

  const plan = useMemo(() => {
    if (falta) return undefined
    const datos = { incidentes, evidencias, nombreCaptura: nombre, red }
    return entero && red ? planDeAtaque({ ...datos, red }) : planDeIncidente(datos)
  }, [falta, incidentes, evidencias, nombre, red, entero])

  const fallo = error ?? actividad.error ?? escenarios.error
  if (fallo) {
    const reintentar = () => {
      refetch()
      void actividad.refetch()
      void escenarios.refetch()
    }
    return <Fallo error={fallo} reintentar={reintentar} />
  }
  if (!plan) return <Huecos alturas={[64, 120, 72, 72, 72, 72]} />

  const [i] = incidentes
  const caso = casoDeCaptura(captura)
  const aqui = { caso, t: escenario && !entero ? escribirMomento(i.hasta, escenario) : undefined }
  const medidas = (hechas: ReadonlySet<string>) => {
    const marcadas = medidasDe(plan.acciones.filter((a) => hechas.has(a.clave)))
    return escribirMedidas(marcadas.length ? marcadas : medidasDe(plan.acciones.filter((a) => !a.adicional)))
  }
  return (
    <VistaPlan
      plan={plan}
      red={caso && ((hechas) => enlace('/conciencia', { ...aqui, medidas: medidas(hechas) }))}
      enlaces={
        <>
          {!entero && (
            <BotonEnlace tono="sutil" tamano="menor" to={enlace('/incidentes', { caso, id: i.id })}>
              <TriangleAlert aria-hidden />
              Incidente
            </BotonEnlace>
          )}
          {caso && (
            <>
              <BotonEnlace tono="sutil" tamano="menor" to={enlace('/ataque', entero ? aqui : { ...aqui, sel: `camp-${i.id}` })}>
                <Waypoints aria-hidden />
                Grafo
              </BotonEnlace>
              <BotonEnlace tono="sutil" tamano="menor" to={enlace('/cronologia', entero ? aqui : { ...aqui, incidente: i.id })}>
                <ChartNoAxesGantt aria-hidden />
                Cronología
              </BotonEnlace>
            </>
          )}
          <BotonPreguntar caso={caso} pregunta={entero ? '¿Qué hago ahora?' : 'Explícame este incidente'} seleccion={{ tipo: 'incidente', id: i.id, etiqueta: tituloIncidente(i) }} />
        </>
      }
    />
  )
}

function Simulacion() {
  const enlace = useEnlace()
  const [params, cambiar] = useParametros()
  const org = organizacion('helios')
  // Sin un instante en la URL, el mismo por el que va la simulación en la red.
  const t = leerInstante(params.get('t'), org, useEstadoSimulaciones().simulaciones[org.id]?.tiempo)
  const plan = useMemo(() => planSimulado(org, t), [org, t])
  // El último paso que ya ha ocurrido en ese instante.
  const actual = org.pasos.findLast((p) => p.t <= t)
  return (
    <Reja
      lista={
        <ListaCasos
          etiqueta="Momento del ataque"
          valor={actual?.id ?? ''}
          alElegir={(id) => cambiar({ t: String(org.pasos.find((p) => p.id === id)?.t) })}
          grupos={[{ titulo: 'Momento del ataque', opciones: org.pasos.map((p) => ({ id: p.id, titulo: p.titulo, detalle: p.hora })) }]}
        />
      }
    >
      <VistaPlan
        key={plan.clave}
        plan={plan}
        red={() => enlace('/conciencia', { caso: 'helios', t: String(Math.round(t)) })}
      />
    </Reja>
  )
}

const Cargando = () => (
  <div className="grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
    <Huecos alturas={[52, 52, 52, 52, 52]} className="max-lg:hidden" />
    <Huecos alturas={[64, 120, 72, 72, 72]} />
  </div>
)
