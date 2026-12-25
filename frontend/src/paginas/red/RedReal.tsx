/** Un ataque real: la red en el momento que se mira, qué hacer, qué pasaría con otras medidas y cómo se llegó hasta ahí. */
import { useMemo } from 'react'

import { useIncidentes } from '@/api/incidentes'
import { PanelLienzo } from '@/componentes/PanelLienzo'
import { LineaTiempo } from '@/componentes/tiempo/LineaTiempo'
import { marcas } from '@/componentes/tiempo/marcas'
import { useReproductor } from '@/componentes/tiempo/useReproductor'
import { Titular } from '@/componentes/Titular'
import type { Actividad } from '@/dominio/actividad'
import type { Escenario } from '@/dominio/escenario'
import type { Evidencia, Incidente } from '@/dominio/incidente'
import { evaluar } from '@/dominio/plan'
import type { Medida } from '@/dominio/razonador'
import { hitoEn, relato } from '@/dominio/relato'
import { componer, conclusion, titular } from '@/dominio/situacion'
import { hora } from '@/dominio/texto'
import type { Extra } from '@/estado/caso'
import { alternarMedida, escribirMedidas, leerMedidas, leerTomados } from '@/estado/momento'
import { useAnalisis } from '@/estado/useAnalisis'
import { useParametros } from '@/estado/useCaso'
import { useTiempo } from '@/estado/useTiempo'

import { Marco } from './Marco'
import { FichaEquipo } from './panel/FichaEquipo'
import { Historia } from './panel/Historia'
import { Medidas } from './panel/Medidas'
import { leerPestana, PESTANAS } from './panel/pestanas'
import { Situacion } from './panel/Situacion'
import { vistaReal } from './vista'

const NINGUNO: readonly Incidente[] = []
const SIN_SUPONER: readonly string[] = []
const SIN_ALERTAS = ['conexiones', 'posibles'] as const
const TODAS = ['alertas', ...SIN_ALERTAS] as const

interface Props {
  e: Escenario
  actividad: Actividad
  evidencias: ReadonlyMap<string, Evidencia>
}

export function RedReal({ e, actividad, evidencias }: Props) {
  const [params, cambiar] = useParametros()
  const { elegido: elegidoT, momento, alMover, alFijar } = useTiempo(e)
  const paradas = useMemo(() => marcas(e).map((m) => m.en), [e])
  const reproductor = useReproductor({ inicio: e.inicio, fin: e.fin, momento: elegidoT, alMover, alFijar, paradas })
  const todos = useIncidentes().data?.incidentes
  const incidentes = useMemo(() => todos?.filter((i) => i.captura === e.captura) ?? NINGUNO, [todos, e])

  // Un enlace con medidas abre las medidas, aunque no diga qué pestaña.
  const conMedidas = params.has('medidas') || params.has('tomados')
  const ver = leerPestana(params.get('ver')) ?? (conMedidas ? 'medidas' : 'situacion')
  const probando = ver === 'medidas'
  const pedidos = params.get('tomados')
  const tomados = useMemo(() => (probando ? leerTomados(pedidos, e) : SIN_SUPONER), [probando, pedidos, e])
  const { punto, plan, supuestos, situacion: real } = useAnalisis(e, momento, tomados)

  const pedidas = params.get('medidas')
  const elegidas = useMemo(() => (pedidas === null ? plan.minimo.medidas : leerMedidas(pedidas, e)), [pedidas, plan, e])
  const resultado = useMemo(() => evaluar(e, punto, elegidas), [e, punto, elegidas])
  const situacion = useMemo(() => (probando ? componer(e, punto, plan.actual, resultado, supuestos) : real), [probando, e, punto, plan, resultado, supuestos, real])

  const hitos = useMemo(() => relato(e, evidencias), [e, evidencias])
  const hito = hitoEn(hitos, momento)
  const vista = useMemo(() => vistaReal({ escenario: e, situacion, momento, alertas: actividad.alertas, hito }), [e, situacion, momento, actividad, hito])

  const equipo = params.get('equipo')
  const situado = situacion.equipos.find((x) => x.equipo.nombre === equipo)
  const nodo = vista.nodos.find((n) => n.id === equipo)

  const probar = (medidas: readonly Medida[], mas: Extra = {}) => cambiar({ ver: 'medidas', medidas: escribirMedidas(medidas), equipo: undefined, ...mas })
  // Al suponer algo se fijan las medidas: si no, cambiaría el plan recomendado a la vez que la suposición.
  const suponer = (lista: readonly string[]) => probar(probando ? elegidas : [], { tomados: lista.join(',') })
  const ir = (t: number) => {
    reproductor.parar()
    alFijar(t)
  }

  const frase = titular(e, punto, plan.actual)
  return (
    <Marco
      vista={vista}
      titular={
        probando ? (
          <Titular titulo={conclusion(e, plan.actual, resultado)}>Con lo que se sabía a las {hora(momento)}. No se ejecuta nada.</Titular>
        ) : (
          <Titular titulo={frase.titulo}>
            {hito && (
              <>
                <span className="cifra font-medium text-texto">{hora(hito.desde)}</span> {hito.frase} en {hito.equipo}
              </>
            )}
          </Titular>
        )
      }
      // Al probar medidas importa a dónde puede llegar, no lo que ya ha sonado.
      capas={probando ? SIN_ALERTAS : TODAS}
      elegido={situado?.equipo.nombre}
      alElegir={(id) => cambiar({ equipo: id })}
      enMarcha={reproductor.enMarcha}
      trafico={{ momento, conexiones: actividad.conexiones, alertas: actividad.alertas }}
      alSeguir={() => !reproductor.enMarcha && reproductor.alternar()}
      panel={
        <PanelLienzo
          etiqueta="Qué ver del ataque"
          pestanas={PESTANAS}
          ver={ver}
          // Con medidas en la URL, la situación también se escribe: sin ella se volverían a abrir las medidas.
          alVer={(v) => cambiar({ ver: v === 'situacion' && !conMedidas ? undefined : v, equipo: undefined })}
          ficha={
            situado && nodo && <FichaEquipo x={situado} nodo={nodo} e={e} punto={punto} actual={plan.actual} elegidas={elegidas} alProbar={(m) => probar(m)} alSuponer={(nombre) => suponer([...tomados, nombre])} />
          }
          deQuien={equipo ?? undefined}
          alCerrarFicha={() => cambiar({ equipo: undefined })}
        >
          {ver === 'situacion' && (
            <Situacion e={e} punto={punto} plan={plan} situacion={situacion} incidentes={incidentes} alElegir={(nombre) => cambiar({ equipo: nombre })} alProbar={() => cambiar({ ver: 'medidas', medidas: undefined })} alIr={ir} />
          )}
          {probando && (
            <Medidas
              e={e}
              punto={punto}
              plan={plan}
              resultado={resultado}
              incidentes={incidentes}
              alPoner={(m) => probar(m)}
              alAlternar={(m) => probar(alternarMedida(elegidas, m))}
              tomados={tomados}
              alSuponer={suponer}
              alIr={ir}
            />
          )}
          {ver === 'historia' && <Historia hitos={hitos} actual={hito} alIr={ir} />}
        </PanelLienzo>
      }
      tiempo={<LineaTiempo escenario={e} alertas={actividad.alertas} momento={elegidoT} alMover={alMover} alFijar={alFijar} reproductor={reproductor} principal />}
    />
  )
}
