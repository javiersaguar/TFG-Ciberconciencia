/**
 * La búsqueda (Ctrl/Cmd + K): escribir para ir a un apartado, un equipo, un incidente, un grupo o una técnica, para
 * comprobar un indicador o para preguntar al Copiloto. Es un cuadro combinado con su lista (WAI-ARIA) dentro del diálogo de Radix. Se abre muchas veces al día
 * y con el teclado, así que no tiene animación.
 */
import { CornerDownLeft, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'

import { useNombreCaptura } from '@/api/alertas'
import { useAmenazas } from '@/api/amenazas'
import { useCatalogo, useCobertura } from '@/api/cobertura'
import { useIncidentes } from '@/api/incidentes'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/componentes/ui/dialog'
import { useEnlace } from '@/estado/useCaso'
import { cn } from '@/lib/utils'

import { buscarComandos, comandosBase, comandosGrupos, comandosIncidentes, comandosTecnicas, TITULO_TIPO, type Comando } from './comandos'

const BASE = comandosBase()

interface Props {
  abierta: boolean
  alCambiar: (abierta: boolean) => void
  alAccion: (comando: Comando) => void
}

export function PaletaComandos({ abierta, alCambiar, alAccion }: Props) {
  const navegar = useNavigate()
  const enlace = useEnlace()
  const [consulta, setConsulta] = useState('')
  const [activo, setActivo] = useState(0)
  const incidentes = useIncidentes().data?.incidentes
  const cobertura = useCobertura().data
  const catalogo = useCatalogo().data
  const grupos = useAmenazas({ activa: abierta }).data?.grupos
  const nombreCaptura = useNombreCaptura()
  const comandos = useMemo(
    () => [...BASE, ...(incidentes ? comandosIncidentes(incidentes, nombreCaptura) : []), ...(grupos ? comandosGrupos(grupos) : []), ...(cobertura && catalogo ? comandosTecnicas(catalogo, cobertura) : [])],
    [incidentes, grupos, cobertura, catalogo, nombreCaptura],
  )
  const resultados = useMemo(() => buscarComandos(comandos, consulta), [comandos, consulta])

  const cerrar = (v: boolean) => {
    alCambiar(v)
    if (!v) {
      setConsulta('')
      setActivo(0)
    }
  }
  const ir = (c: Comando | undefined) => {
    if (!c) return
    cerrar(false)
    if (c.ruta) navegar(enlace(c.ruta, c.extra))
    else alAccion(c)
  }
  const mover = (pasos: number) => {
    const n = (activo + pasos + resultados.length) % resultados.length
    setActivo(n)
    document.getElementById(`paleta-${n}`)?.scrollIntoView?.({ block: 'nearest' })
  }

  return (
    <Dialog open={abierta} onOpenChange={cerrar}>
      <DialogContent showCloseButton={false} className="top-[14%] max-w-xl translate-y-0 gap-0 overflow-hidden rounded-2xl p-0 data-[state=closed]:animate-none data-[state=open]:animate-none">
        <DialogTitle className="sr-only">Buscar</DialogTitle>
        <DialogDescription className="sr-only">Escribe para buscar un apartado, un equipo, un incidente, un grupo o una técnica. Las flechas eligen e Intro abre.</DialogDescription>
        <label className="flex items-center gap-3 border-b border-borde px-4">
          <Search className="size-4 shrink-0 text-texto-suave" aria-hidden />
          <input
            autoFocus
            role="combobox"
            aria-expanded
            aria-controls="paleta-resultados"
            aria-activedescendant={resultados[activo] ? `paleta-${activo}` : undefined}
            aria-label="Buscar en el portal"
            value={consulta}
            maxLength={120}
            onChange={(e) => {
              setConsulta(e.target.value)
              setActivo(0)
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault()
                mover(e.key === 'ArrowDown' ? 1 : -1)
              } else if (e.key === 'Enter') {
                e.preventDefault()
                ir(resultados[activo])
              }
            }}
            placeholder="Incidente, técnica, grupo, dirección o pregunta"
            className="h-13 min-w-0 flex-1 bg-transparent text-base text-texto outline-none placeholder:text-texto-suave"
          />
        </label>
        <ul id="paleta-resultados" role="listbox" aria-label="Resultados" className="max-h-[min(26rem,60dvh)] scroll-py-2 overflow-y-auto overscroll-contain p-2">
          {resultados.map((c, n) => (
            <li key={c.id} role="presentation">
              {resultados[n - 1]?.tipo !== c.tipo && <p className="px-2.5 pt-3 pb-1 text-xs font-medium text-texto-suave" aria-hidden>{TITULO_TIPO[c.tipo]}</p>}
              <div
                id={`paleta-${n}`}
                role="option"
                aria-selected={n === activo}
                onMouseMove={() => n !== activo && setActivo(n)}
                onClick={() => ir(c)}
                className={cn('flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-2.5 py-1.5 text-sm', n === activo && 'bg-acento-suave')}
              >
                <span className="shrink-0 font-medium">{c.titulo}</span>
                <span className="min-w-0 flex-1 truncate text-texto-suave">{c.detalle}</span>
                {n === activo && <CornerDownLeft className="size-4 shrink-0 text-acento" aria-hidden />}
              </div>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  )
}
