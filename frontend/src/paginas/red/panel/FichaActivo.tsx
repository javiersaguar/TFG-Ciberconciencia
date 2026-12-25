/** Por qué un equipo de la simulación está como está, qué se puede hacer con él y con quién habla. */
import { Ban, Crosshair, Info, Radar, Route, ShieldCheck, TriangleAlert, type LucideIcon } from 'lucide-react'

import { Boton } from '@/componentes/Boton'
import { Filas } from '@/componentes/Filas'
import { ASPECTO } from '@/componentes/mapa/estados'
import { Plegable } from '@/componentes/Plegable'
import { cn } from '@/lib/utils'
import type { Recomendacion } from '@/paginas/conciencia/asistente/reglas'
import { explicarActivo, type TonoMotivo } from '@/paginas/conciencia/explicacion'
import { porId, type Organizacion } from '@/paginas/conciencia/modelo'

import { ICONO_NODO } from '../iconos'
import type { Analisis } from '../simulada'
import type { Nodo } from '../vista'
import { Bloque } from './piezas'

const TONO: Record<TonoMotivo, { icono: LucideIcon; tinta: string }> = {
  ataque: { icono: Crosshair, tinta: 'text-peligro' },
  deteccion: { icono: Radar, tinta: 'text-acento' },
  riesgo: { icono: TriangleAlert, tinta: 'text-aviso' },
  ruta: { icono: Route, tinta: 'text-aviso' },
  respuesta: { icono: ShieldCheck, tinta: 'text-ok' },
  impedido: { icono: Ban, tinta: 'text-ok' },
  contexto: { icono: Info, tinta: 'text-texto-suave' },
}

interface Props {
  org: Organizacion
  analisis: Analisis
  nodo: Nodo
  alAplicar: (r: Recomendacion) => void
}

export function FichaActivo({ org, analisis: { ev, ruta, riesgo, aplicadas, recomendaciones }, nodo, alAplicar }: Props) {
  const explicacion = explicarActivo(org, ev, ruta, riesgo, aplicadas, nodo.id)
  if (!explicacion) return null
  const { activo, titular, motivos } = explicacion
  const activos = porId(org.activos)
  const Icono = ICONO_NODO[nodo.tipo]
  const suyas = recomendaciones.filter((r) => r.activo === nodo.id && r.efecto.tipo !== 'informativa')
  const conexiones = org.enlaces.filter((x) => x.desde === nodo.id || x.hasta === nodo.id)
  return (
    <>
      <div className="flex items-center gap-3">
        <Icono className={cn('size-6 shrink-0', ASPECTO[nodo.estado].tinta)} strokeWidth={1.8} aria-hidden />
        <div className="min-w-0">
          <h2 className="truncate text-lg">{activo.nombre}</h2>
          <p className="text-sm text-texto-suave">
            {activo.area}
            {activo.ip && `, ${activo.ip}`}
          </p>
        </div>
      </div>
      <p className="mt-3 text-pretty">{titular}</p>
      {suyas.map((r) => (
        <Boton key={r.clave} onClick={() => alAplicar(r)} className="mt-3 w-full whitespace-normal">
          {r.efecto.tipo === 'aislar' ? 'Aislarlo' : 'Protegerlo'}
        </Boton>
      ))}
      <Bloque titulo="Por qué">
        <ul className="grid gap-3">
          {motivos.map((m, i) => {
            const { icono: Marca, tinta } = TONO[m.tono]
            return (
              <li key={`${m.tono}${i}`} className="grid grid-cols-[1.125rem_minmax(0,1fr)] gap-x-3">
                <Marca className={cn('mt-[0.2rem] size-[1.125rem]', tinta)} strokeWidth={2} aria-hidden />
                <div className="min-w-0">
                  <p className="font-medium">{m.titulo}</p>
                  {(m.detalle || m.hora) && (
                    <p className="text-sm text-pretty text-texto-suave">
                      {m.hora && <span className="cifra">{m.hora} </span>}
                      {m.detalle}
                      {m.tecnica && ` ${m.tecnica}.`}
                    </p>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      </Bloque>
      {conexiones.length > 0 && (
        <Plegable titulo="Con quién habla" className="mt-6">
          <Filas filas={conexiones.map((x) => [x.desde === nodo.id ? `Hacia ${activos.get(x.hasta)?.nombre}` : `Desde ${activos.get(x.desde)?.nombre}`, x.servicio])} />
        </Plegable>
      )}
    </>
  )
}
