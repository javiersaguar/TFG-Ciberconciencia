/**
 * ¿De dónde vienen las alertas, y por dónde entra y sale un ataque? El mundo, en un globo o en un mapa, con dos lecturas:
 * el flujo de alertas, que no para, y un ataque contado por lo que cruza la frontera. Es la misma simulación que se ve por
 * dentro en la red.
 *
 *   ?nivel=critical  ?pais=ESP   ?ver=ataque  ?t=62 (el segundo de la simulación)   ?vista=plano
 */
import './mundo.css'

import { Globe2, Map as IconoPlano } from 'lucide-react'
import { lazy, Suspense, useMemo, useState } from 'react'

import { Desplegable } from '@/componentes/Desplegable'
import { useMovimientoReducido } from '@/componentes/datos/useMovimientoReducido'
import { Mandos } from '@/componentes/Mandos'
import { MarcoLienzo } from '@/componentes/MarcoLienzo'
import { PanelLienzo } from '@/componentes/PanelLienzo'
import { Segmentos } from '@/componentes/Segmentos'
import { Titular } from '@/componentes/Titular'
import { useEscape } from '@/componentes/useEscape'
import { useModo } from '@/componentes/useModo'
import { usePantallaCompleta } from '@/componentes/usePantallaCompleta'
import { NIVELES, NOMBRE_NIVEL } from '@/dominio/incidente'
import { useParametros } from '@/estado/useCaso'
import { HELIOS as org } from '@/paginas/conciencia/organizaciones/helios'
import { evaluar } from '@/paginas/conciencia/simulacion'
import { BarraSimulada } from '@/paginas/red/BarraSimulada'
import { useHelios } from '@/paginas/red/useHelios'

import { conexiones, titularAtaque, vistaAtaque } from './ataque'
import { BarraFlujo } from './BarraFlujo'
import { FLUJO_HELIOS as flujo } from './ejemplo'
import { encuadrePais, encuadreTraza } from './encuadres'
import type { OrdenGlobo } from './escena/CamaraGlobo'
import { alertasEnVentana, detalleFlujo, filtrar, leerNivel, leerPais, paisesDe, resumir, titularFlujo, vistaFlujo, type Alerta } from './flujo'
import { Leyenda } from './Leyenda'
import { Mapa } from './Mapa'
import { Alertas } from './panel/Alertas'
import { Conexiones } from './panel/Conexiones'
import { FichaAlerta } from './panel/FichaAlerta'
import { FichaConexion } from './panel/FichaConexion'
import { useRelojFlujo } from './useRelojFlujo'

// three.js solo se descarga si se va a ver el globo.
const Globo = lazy(() => import('./escena/Globo'))

const LECTURAS = [
  { valor: 'flujo', texto: 'Flujo de alertas' },
  { valor: 'ataque', texto: 'Un ataque' },
] as const
type Lectura = (typeof LECTURAS)[number]['valor']

const PAISES = [['', 'Todos los países'], ...paisesDe(flujo)] as const
const GRAVEDADES = [['todos', 'Toda gravedad'], ...NIVELES.map((n) => [n, NOMBRE_NIVEL[n]] as const)] as const

export default function PaginaMundo() {
  const [params, cambiar] = useParametros()
  const lectura: Lectura = params.get('ver') === 'ataque' ? 'ataque' : 'flujo'
  const { modo, puede3d, ver, alFallar } = useModo('tfg-vista-mapa')
  const quieto = useMovimientoReducido()
  const { ampliada, alternar } = usePantallaCompleta()
  const [girar, setGirar] = useState(true)
  const [orden, setOrden] = useState<OrdenGlobo>()

  // El flujo se para mientras se mira el ataque: al volver sigue donde estaba.
  const reloj = useRelojFlujo(flujo.cada, lectura === 'flujo')
  const nivel = leerNivel(params.get('nivel'))
  const pais = leerPais(flujo, params.get('pais'))
  /** Desde cuándo se filtra por ese país: solo las alertas que lleguen después mueven el globo. */
  const [desdeCuando, setDesdeCuando] = useState(reloj.tiempo)
  const [alerta, setAlerta] = useState<Alerta>()
  const todas = useMemo(() => alertasEnVentana(flujo, reloj.tiempo), [reloj.tiempo])
  const visibles = useMemo(() => filtrar(todas, nivel, pais), [todas, nivel, pais])

  const mando = useHelios()
  const sim = mando.simulaciones[org.id]
  const ev = useMemo(() => evaluar(org, sim.tiempo, sim.acciones), [sim])
  const cs = useMemo(() => conexiones(org, ev), [ev])
  const [paso, setPaso] = useState<string>()
  // Al volver atrás en el ataque, lo elegido puede no haber pasado aún.
  const conexion = cs.find((c) => c.paso.id === paso)
  const mirada = conexion ?? cs.find((c) => c.ultima)

  const enAtaque = lectura === 'ataque'
  const vista = useMemo(() => (enAtaque ? vistaAtaque(org, cs, paso) : vistaFlujo(flujo, visibles, reloj.tiempo, alerta, pais)), [enAtaque, cs, paso, visibles, reloj.tiempo, alerta, pais])
  const encuadre = useMemo(() => {
    if (enAtaque) {
      const traza = mirada && vista.trazas.find((t) => t.id === mirada.paso.id)
      return traza && encuadreTraza(traza)
    }
    return alerta ? encuadreTraza(alerta) : pais ? encuadrePais(pais, visibles, desdeCuando) : undefined
  }, [enAtaque, mirada, vista, alerta, pais, visibles, desdeCuando])

  const elegida = enAtaque ? conexion?.paso.id : alerta?.id
  const cerrar = () => (enAtaque ? setPaso(undefined) : setAlerta(undefined))
  /** Desde el dibujo solo llega el identificador; pulsar lo elegido lo suelta. */
  const elegir = (id: string) => {
    if (id === elegida) cerrar()
    else if (enAtaque) setPaso(id)
    else setAlerta(visibles.find((a) => a.id === id))
  }
  useEscape(Boolean(elegida), cerrar)

  const filtrado = nivel !== 'todos' || pais !== ''
  const mandar = (tipo: OrdenGlobo['tipo']) => setOrden((o) => ({ tipo, n: (o?.n ?? 0) + 1 }))
  const resumen = resumir(visibles)
  const frente = titularAtaque(ev, cs)
  const enMarcha = enAtaque ? sim.enMarcha : reloj.enMarcha
  const ampliar = { activo: ampliada, alternar }
  const comun = { vista, reloj: reloj.reloj, enMarcha, elegida, alElegir: elegir }

  return (
    <MarcoLienzo
      nombre="El mundo"
      dibujo={
        modo === '3d' ? (
          <Suspense
            fallback={
              <div role="status" className="hueco absolute inset-0">
                <span className="sr-only">Cargando el globo</span>
              </div>
            }
          >
            <Globo {...comun} girar={girar} encuadre={encuadre} orden={orden} alFallar={alFallar} />
            <Mandos
              alAcercar={() => mandar('acercar')}
              alAlejar={() => mandar('alejar')}
              encuadrar="Ver todo el mundo"
              alEncuadrar={() => {
                cerrar()
                mandar('encuadrar')
              }}
              alMover={mandar}
              girar={quieto ? undefined : { texto: 'Girar el globo', activo: girar, alternar: () => setGirar(!girar) }}
              ampliar={ampliar}
            />
          </Suspense>
        ) : (
          <Mapa {...comun} ampliar={ampliar} />
        )
      }
      titular={
        enAtaque ? (
          <Titular titulo={frente.titulo}>{frente.detalle}</Titular>
        ) : (
          <Titular titulo={titularFlujo(resumen, nivel)} callado>
            {detalleFlujo(resumen, nivel)}
          </Titular>
        )
      }
      controles={
        puede3d && (
          <Segmentos
            etiqueta="Cómo se ve el mundo"
            opciones={[
              { valor: '3d', texto: 'Globo', icono: Globe2 },
              { valor: 'plano', texto: 'Mapa', icono: IconoPlano },
            ]}
            valor={modo}
            alElegir={ver}
          />
        )
      }
      leyenda={<Leyenda vista={vista} ataque={enAtaque} />}
      etiquetaPanel={enAtaque ? 'Conexiones del ataque' : 'Alertas del flujo'}
      panel={
        <PanelLienzo
          etiqueta="Qué ver en el mundo"
          pestanas={LECTURAS}
          ver={lectura}
          alVer={(v) => cambiar({ ver: v === 'flujo' ? undefined : v })}
          cabecera={
            !enAtaque && (
              <div className="grid grid-cols-2 gap-2">
                <Desplegable etiqueta="Gravedad" valor={nivel} opciones={GRAVEDADES} alElegir={(v) => cambiar({ nivel: v === 'todos' ? undefined : v })} className="w-full" />
                <Desplegable
                  etiqueta="País"
                  valor={pais}
                  opciones={PAISES}
                  alElegir={(v) => {
                    setDesdeCuando(reloj.tiempo)
                    cambiar({ pais: v })
                  }}
                  className="w-full"
                />
              </div>
            )
          }
          ficha={enAtaque ? conexion && <FichaConexion org={org} conexion={conexion} /> : alerta && <FichaAlerta alerta={alerta} origen={reloj.origen} />}
          deQuien={elegida}
          alCerrarFicha={cerrar}
        >
          {enAtaque ? (
            <Conexiones conexiones={cs} alElegir={setPaso} />
          ) : (
            <Alertas alertas={visibles} origen={reloj.origen} alElegir={setAlerta} alQuitarFiltros={filtrado ? () => cambiar({ nivel: undefined, pais: undefined }) : undefined} />
          )}
        </PanelLienzo>
      }
      tiempo={
        enAtaque ? (
          <BarraSimulada org={org} ev={ev} mando={mando} />
        ) : (
          <BarraFlujo
            reloj={{
              ...reloj,
              reiniciar: () => {
                setAlerta(undefined)
                setDesdeCuando(0)
                reloj.reiniciar()
              },
            }}
            alertas={todas}
            visibles={visibles}
            elegida={alerta?.id}
            alElegir={(a) => (a.id === alerta?.id ? setAlerta(undefined) : setAlerta(a))}
          />
        )
      }
    />
  )
}
