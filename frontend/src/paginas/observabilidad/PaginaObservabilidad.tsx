/**
 * El estado de la plataforma: si todo llega, qué se detecta, cómo de buenos son los datos y quién se conecta con quién.
 * Son los cuadros de Grafana, con sus mismas preguntas, contados por el portal.
 */
import { ArrowUpRight } from 'lucide-react'

import { usePlataforma } from '@/api/observabilidad'
import { claseBoton } from '@/componentes/clases'
import { Pista } from '@/componentes/Pista'
import { Segmentos } from '@/componentes/Segmentos'
import { SelectorCaso } from '@/componentes/shell/SelectorCaso'
import { CASOS } from '@/estado/caso'
import { useCaso, useParametros } from '@/estado/useCaso'
import { enEsteEquipo } from '@/lib/esteEquipo'

import { CalidadDatos } from './CalidadDatos'
import { Conexiones } from './Conexiones'
import { CUADROS, enGrafana, leerCuadro, type Cuadro } from './cuadros'
import { Detecciones } from './Detecciones'
import { Salud } from './Salud'

const OPCIONES = CUADROS.map((c) => ({ valor: c.uid, texto: c.titulo }))
const ATAQUES = [CASOS.dia2, CASOS.dia1]

export default function PaginaObservabilidad() {
  const [params, cambiar] = useParametros()
  const caso = useCaso(['dia2', 'dia1'] as const)
  const cuadro = leerCuadro(params.get('cuadro'))
  return (
    <div className="mx-auto max-w-[84rem]">
      {cuadro === 'tfg-lateral-movement' && <SelectorCaso opciones={ATAQUES} valor={caso} alElegir={(id) => cambiar({ caso: id })} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmentos etiqueta="Qué mirar" opciones={OPCIONES} valor={cuadro} alElegir={(uid) => cambiar({ cuadro: uid === CUADROS[0].uid ? undefined : uid })} />
        {enEsteEquipo() && <EnlaceGrafana cuadro={cuadro} />}
      </div>
      <div key={cuadro} className="entrada-pieza mt-6 grid gap-6">
        {cuadro === 'tfg-pipeline-health' && <Salud />}
        {cuadro === 'tfg-security-overview' && <Detecciones />}
        {cuadro === 'tfg-data-quality' && <CalidadDatos />}
        {cuadro === 'tfg-lateral-movement' && <Conexiones caso={caso} />}
      </div>
    </div>
  )
}

function EnlaceGrafana({ cuadro }: { cuadro: Cuadro }) {
  const { data } = usePlataforma()
  return (
    <Pista texto={data?.enDirecto ? 'El mismo cuadro, para cambiar el periodo o editarlo' : 'Ahora parece parado. Se arranca con «docker compose --profile observability up -d»'}>
      <a href={enGrafana(cuadro)} target="_blank" rel="noopener noreferrer" className={claseBoton()}>
        Abrir en Grafana
        <ArrowUpRight aria-hidden />
      </a>
    </Pista>
  )
}
