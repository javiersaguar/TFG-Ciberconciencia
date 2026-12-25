/** ¿Llega todo a su sitio? Lo que se ha leído, lo que se ha traducido y lo que hace la máquina. */
import type { CSSProperties } from 'react'

import { usePlataforma } from '@/api/observabilidad'
import { Fallo } from '@/componentes/Aviso'
import { Filas } from '@/componentes/Filas'
import { Hallazgo } from '@/componentes/Hallazgo'
import { Lamina } from '@/componentes/Lamina'
import { nombreCarga, type Plataforma } from '@/dominio/cuadros'
import { dia, miles, porciento, tamano, tramo, horaCorta } from '@/dominio/texto'

import { Espera } from './Espera'
import { totalCargas } from './cuadros'
import { Linea } from './Linea'

export function Salud() {
  const { data: p, error, refetch } = usePlataforma()
  if (error) return <Fallo error={error} reintentar={() => void refetch()} />
  if (!p) return <Espera />
  const t = totalCargas(p.cargas)
  return (
    <>
      <Hallazgo titulo={t.perdidos === 0 ? 'Ningún registro se pierde por el camino' : `Faltan ${miles(t.perdidos)} registros por traducir`}>
        De {miles(t.leidos)} registros leídos, {miles(t.normalizados)} se han traducido al formato común. Los otros {miles(t.apartados)} son de tipos que no se
        traducen: quedan apartados, con su motivo.
      </Hallazgo>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <Cargas p={p} />
        <Lamina titulo="La plataforma">
          <DatosPlataforma p={p} />
        </Lamina>
      </div>
      <Maquina p={p} />
    </>
  )
}

function Cargas({ p }: { p: Plataforma }) {
  const mayor = Math.max(1, ...p.cargas.map((c) => c.leidos))
  return (
    <Lamina titulo="Registros de cada carga" detalle="Cada captura se cargó por separado, con sus propias colas de mensajes.">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs text-texto-suave">
            <th scope="col" className="pb-2 text-left font-medium">
              Carga
            </th>
            <td className="w-2/5 max-sm:hidden" />
            <th scope="col" className="pb-2 pl-4 text-right font-medium">
              Leídos
            </th>
            <th scope="col" className="pb-2 pl-4 text-right font-medium">
              Apartados
            </th>
          </tr>
        </thead>
        <tbody>
          {p.cargas.map((c, i) => (
            <tr key={c.id}>
              <th scope="row" className="py-1.5 text-left font-normal">
                {nombreCarga(c.id)}
              </th>
              <td className="pl-4 max-sm:hidden" aria-hidden>
                <span className="barra-ancha block h-2 min-w-0.5 rounded-full bg-calor-4" style={{ width: `${(c.leidos / mayor) * 100}%`, '--i': i } as CSSProperties} />
              </td>
              <td className="cifra py-1.5 pl-4 text-right font-medium">{miles(c.leidos)}</td>
              <td className="cifra py-1.5 pl-4 text-right whitespace-nowrap text-texto-suave">{c.apartados ? porciento(c.apartados / c.leidos, 2) : 'ninguno'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Lamina>
  )
}

function DatosPlataforma({ p }: { p: Plataforma }) {
  const enMarcha = p.servicios.filter((s) => s.enMarcha).length
  const parados = p.servicios.filter((s) => !s.enMarcha).map((s) => s.nombre)
  const eventos = p.tablas.find((t) => t.nombre === 'events')
  const nodos = p.nodos.reduce((n, x) => n + x.cuantos, 0)
  const { gestores, huecosLibres, trabajos } = p.flink
  return (
    <Filas
      filas={[
        ['Servicios', parados.length ? `${enMarcha} de ${p.servicios.length} en marcha. Parados: ${parados.join(', ')}` : `Los ${p.servicios.length} en marcha`],
        ['Redpanda', `${miles(p.topics)} colas en ${miles(p.particiones)} particiones`],
        ['Detección', `${miles(p.detectados)} mensajes entre alertas, patrones y campañas`],
        ['Flink', `${gestores} ${gestores === 1 ? 'ejecutor' : 'ejecutores'}, ${trabajos ? `${trabajos} en marcha` : 'sin trabajos'}, ${huecosLibres} huecos libres`],
        eventos && ['ClickHouse', `${tamano(eventos.sinComprimir)} de registros en ${tamano(eventos.bytes)}`],
        ['Neo4j', `${miles(nodos)} nodos y ${miles(p.relaciones)} relaciones`],
      ]}
    />
  )
}

function Maquina({ p }: { p: Plataforma }) {
  const s = p.series
  const tiempos = Object.values(s).flatMap((puntos) => puntos.map(([t]) => t))
  const cuando = tiempos.length > 0 && `${dia(p.medida)}, de ${tramo(Math.min(...tiempos), Math.max(...tiempos), horaCorta)}`
  return (
    <Lamina
      titulo="Lo que hace la máquina"
      detalle={p.enDirecto ? 'En directo: se actualiza cada 30 segundos.' : `Última medida guardada: ${cuando || dia(p.medida)}. ${p.flink.trabajos ? '' : 'No se estaba procesando nada. '}Con Prometheus en marcha se ve en directo.`}
    >
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(11.5rem,100%),1fr))] gap-x-8 gap-y-6">
        <Linea
          titulo="Memoria de Flink"
          formato={tamano}
          series={[
            { nombre: 'Coordinador', puntos: s.flink_jobmanager_heap },
            { nombre: 'Ejecutor', puntos: s.flink_taskmanager_heap },
          ]}
        />
        <Linea
          titulo="Procesador de Flink"
          formato={(v) => porciento(v, 2)}
          series={[
            { nombre: 'Coordinador', puntos: s.flink_jobmanager_cpu },
            { nombre: 'Ejecutor', puntos: s.flink_taskmanager_cpu },
          ]}
        />
        <Linea titulo="Memoria de ClickHouse" formato={tamano} series={[{ nombre: 'Memoria', puntos: s.clickhouse_memory }]} />
        <Linea titulo="Consultas a ClickHouse" formato={(v) => `${v.toLocaleString('es-ES', { maximumFractionDigits: 2 })} por segundo`} series={[{ nombre: 'Consultas', puntos: s.clickhouse_queries }]} />
        <Linea titulo="Tráfico de Redpanda" formato={(v) => `${tamano(v)}/s`} series={[{ nombre: 'Tráfico', puntos: s.kafka_bytes }]} />
      </div>
    </Lamina>
  )
}
