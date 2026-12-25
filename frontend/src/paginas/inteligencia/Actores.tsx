/** La rueda, el panel con los grupos y lo que queda por buscar, y la barra del tiempo. */
import { Box, Map as IconoPlano } from 'lucide-react'
import { lazy, Suspense, useMemo, useState } from 'react'

import { Buscador } from '@/componentes/Buscador'
import { useMovimientoReducido } from '@/componentes/datos/useMovimientoReducido'
import { Mandos } from '@/componentes/Mandos'
import { MarcoLienzo } from '@/componentes/MarcoLienzo'
import { PanelLienzo } from '@/componentes/PanelLienzo'
import { Segmentos } from '@/componentes/Segmentos'
import { LineaTiempo } from '@/componentes/tiempo/LineaTiempo'
import { marcas } from '@/componentes/tiempo/marcas'
import { useReproductor } from '@/componentes/tiempo/useReproductor'
import { Titular } from '@/componentes/Titular'
import { useAncho } from '@/componentes/useAncho'
import { useEscape } from '@/componentes/useEscape'
import { useModo } from '@/componentes/useModo'
import { usePantallaCompleta } from '@/componentes/usePantallaCompleta'
import type { Actividad } from '@/dominio/actividad'
import { parecidos, queBuscar, reglasDe, usoDe, vistasHasta, type Amenazas } from '@/dominio/amenazas'
import type { Catalogo, Cobertura } from '@/dominio/cobertura'
import type { Escenario } from '@/dominio/escenario'
import { hora } from '@/dominio/texto'
import { useParametros } from '@/estado/useCaso'
import { useTiempo } from '@/estado/useTiempo'
import type { MandoCamara } from '@/paginas/red/escena/Camara'

import { Leyenda } from './Leyenda'
import { FichaActor } from './panel/FichaActor'
import { FichaTecnica } from './panel/FichaTecnica'
import { Parecidos } from './panel/Parecidos'
import { QueBuscar } from './panel/QueBuscar'
import { disponer } from './rueda'
import { RuedaPlana } from './RuedaPlana'
import { titularActor, titularBusqueda } from './titular'
import { vistaActor, vistaBusqueda } from './vista'

// three.js solo se descarga si se va a ver el 3D.
const Rueda3D = lazy(() => import('./escena/Rueda3D'))

const PESTANAS = [
  { valor: 'parecidos', texto: 'Se parecen' },
  { valor: 'buscar', texto: 'Qué buscar' },
] as const

/** Lo que ocupa el titular sobre el lienzo. */
const TITULAR = 104

interface Props {
  e: Escenario
  titulo: string
  actividad: Actividad
  amenazas: Amenazas
  catalogo: Catalogo
  cobertura: Cobertura
}

export function Actores({ e, titulo, actividad, amenazas, catalogo, cobertura }: Props) {
  const [params, cambiar] = useParametros()
  const { elegido, momento, alMover, alFijar } = useTiempo(e)
  const paradas = useMemo(() => marcas(e).map((m) => m.en), [e])
  const reproductor = useReproductor({ inicio: e.inicio, fin: e.fin, momento: elegido, alMover, alFijar, paradas })

  const uso = useMemo(() => usoDe(amenazas.grupos), [amenazas])
  const reglas = useMemo(() => reglasDe(cobertura), [cobertura])
  const rueda = useMemo(() => disponer(catalogo, uso), [catalogo, uso])
  const todas = useMemo(() => vistasHasta(actividad.alertas, e.fin), [actividad, e])
  const maximo = useMemo(() => Math.max(1, ...[...todas.values()].map((v) => v.alertas)), [todas])
  // Solo se vuelve a comparar cuando salta otra alerta, no con cada movimiento del reloj.
  const enOrden = useMemo(() => actividad.alertas.toSorted((a, b) => a.en - b.en), [actividad])
  const cuantas = enOrden.findLastIndex((a) => a.en <= momento) + 1
  const vistas = useMemo(() => vistasHasta(enOrden.slice(0, cuantas), Infinity), [enOrden, cuantas])
  const orden = useMemo(() => parecidos(amenazas.grupos, uso, vistas), [amenazas, uso, vistas])
  const pistas = useMemo(() => queBuscar(orden, uso, vistas, reglas, catalogo), [orden, uso, vistas, reglas, catalogo])

  const buscando = params.get('ver') === 'buscar'
  const pedido = params.get('actor')
  const actor = orden.find((p) => p.grupo.id === pedido)
  const tecnica = catalogo.tecnicas[params.get('tecnica') ?? ''] && params.get('tecnica')!
  const comparado = actor ?? orden[0]
  // Con un grupo elegido, la rueda enseña ese grupo aunque se venga de lo que queda por buscar.
  const vista = useMemo(() => (buscando && !actor ? vistaBusqueda(orden, pistas, vistas, reglas) : vistaActor(comparado, vistas, reglas)), [buscando, actor, comparado, orden, pistas, vistas, reglas])
  const nombre = (id: string) => catalogo.tecnicas[id].nombre

  const { modo, puede3d, ancha, ver, alFallar } = useModo('tfg-vista-rueda')
  const quieto = useMovimientoReducido()
  const { ampliada, alternar } = usePantallaCompleta()
  const [lienzo, ancho] = useAncho<HTMLDivElement>()
  const [girar, setGirar] = useState(false)
  const [orden3d, setOrden3d] = useState<MandoCamara['orden']>()
  const [tactica, setTactica] = useState<string>()
  const mandar = (tipo: NonNullable<MandoCamara['orden']>['tipo']) => setOrden3d((o) => ({ tipo, n: (o?.n ?? 0) + 1 }))
  const alejarse = () => {
    setTactica(undefined)
    mandar('encuadrar')
  }
  const elegirTecnica = (id: string) => cambiar({ tecnica: id === tecnica ? undefined : id })
  const cerrar = () => {
    if (tecnica) cambiar({ tecnica: undefined })
    else if (actor) cambiar({ actor: undefined })
    else alejarse()
  }
  useEscape(Boolean(tecnica ?? actor ?? tactica), cerrar)

  const ampliar = { activo: ampliada, alternar }
  const estrecha = modo === 'plano' && !ancha
  const plana = <RuedaPlana rueda={rueda} vista={vista} maximo={maximo} nombre={nombre} elegida={tecnica} alElegir={elegirTecnica} estrecha={estrecha} arriba={TITULAR} ampliar={ampliar} />
  const frase = buscando && !actor ? titularBusqueda(pistas) : titularActor(orden, actor, vistas.size)

  return (
    <MarcoLienzo
      nombre="Rueda de técnicas"
      crece={estrecha}
      dibujo={
        modo === '3d' ? (
          <div ref={lienzo} className="absolute inset-0">
            <Suspense
              fallback={
                <div role="status" className="hueco absolute inset-0">
                  <span className="sr-only">Cargando la rueda</span>
                </div>
              }
            >
              <Rueda3D
                rueda={rueda}
                vista={vista}
                todas={todas}
                maximo={maximo}
                nombre={nombre}
                elegida={tecnica}
                tactica={tactica}
                breves={ancho > 0 && ancho < 860}
                mando={{ seguir: false, girar, orden: orden3d }}
                alElegir={elegirTecnica}
                alAcercarse={(t) => (t === tactica ? alejarse() : setTactica(t))}
                alFallar={alFallar}
              />
              <Mandos
                alAcercar={() => mandar('acercar')}
                alAlejar={() => mandar('alejar')}
                encuadrar="Ver toda la rueda"
                alEncuadrar={alejarse}
                girar={quieto ? undefined : { texto: 'Girar la rueda', activo: girar, alternar: () => setGirar(!girar) }}
                ampliar={ampliar}
              />
            </Suspense>
          </div>
        ) : (
          !estrecha && plana
        )
      }
      titular={<Titular titulo={frase.titulo}>{frase.detalle}</Titular>}
      controles={
        puede3d && (
          <Segmentos
            etiqueta="Cómo se ve la rueda"
            opciones={[
              { valor: '3d', texto: '3D', icono: Box },
              { valor: 'plano', texto: 'Plano', icono: IconoPlano },
            ]}
            valor={modo}
            alElegir={ver}
          />
        )
      }
      debajo={estrecha && plana}
      leyenda={<Leyenda vista={vista} plano={modo === 'plano'} />}
      etiquetaPanel="Grupos conocidos"
      panel={
        <PanelLienzo
          etiqueta="Qué ver de los grupos"
          pestanas={PESTANAS}
          ver={buscando ? 'buscar' : 'parecidos'}
          alVer={(v) => cambiar({ ver: v === 'buscar' ? v : undefined, actor: undefined, tecnica: undefined })}
          cabecera={!buscando && <Buscador etiqueta="Buscar un grupo" placeholder="Nombre o alias: Cozy Bear" valor={params.get('buscar') ?? ''} alEscribir={(t) => cambiar({ buscar: t })} />}
          ficha={
            tecnica ? (
              <FichaTecnica id={tecnica} catalogo={catalogo} vista={vistas.get(tecnica)} orden={orden} actor={vistas.size > 0 ? comparado : undefined} uso={uso.get(tecnica) ?? 0} reglas={reglas.get(tecnica) ?? 0} alElegirActor={(id) => cambiar({ actor: id, tecnica: undefined })} />
            ) : (
              actor && <FichaActor p={actor} orden={orden} vistas={vistas.size} uso={uso} reglas={reglas} amenazas={amenazas} catalogo={catalogo} alElegir={elegirTecnica} />
            )
          }
          deQuien={tecnica ?? pedido ?? undefined}
          alCerrarFicha={cerrar}
        >
          {buscando ? (
            <QueBuscar pistas={pistas} todas={todas} nombre={nombre} cuando={`${titulo}, a las ${hora(momento)}`} alElegir={elegirTecnica} />
          ) : (
            <Parecidos orden={orden} vistas={vistas.size} texto={params.get('buscar') ?? ''} alQuitarTexto={() => cambiar({ buscar: undefined })} alElegir={(id) => cambiar({ actor: id })} />
          )}
        </PanelLienzo>
      }
      tiempo={<LineaTiempo escenario={e} alertas={actividad.alertas} momento={elegido} alMover={alMover} alFijar={alFijar} reproductor={reproductor} principal />}
    />
  )
}
