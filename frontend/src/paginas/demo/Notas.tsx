/**
 * Lo que no hace falta leer mientras se cuenta el ataque, pero sí tener a mano cuando el tribunal pregunta: de dónde
 * sale cada dato, qué es documentado y qué es inventado, y qué no se puede concluir.
 */
import { NotebookText } from 'lucide-react'

import type { Sesion } from '@/api/demo'
import { Button } from '@/componentes/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/componentes/ui/dialog'

import { enumerar, nombreFactor } from './guion'
import type { Proyeccion } from './proyeccion'

const ORIGEN_DATOS: Record<string, string> = {
  dmevals:
    'Los equipos SCRANTON, NASHUA, UTICA y NEWYORK, sus direcciones y sus cuentas están documentados. Las áreas de negocio, FS01, ERP-DB y BACKUP01 son ilustrativos.',
  helios: 'Toda la organización es ficticia: no hay telemetría detrás de este ejercicio.',
}

interface Props {
  s: Sesion
  indice: number
  proyeccion: Proyeccion | null
  /** La ruta posible ya está dibujada en el mapa. */
  hayRuta: boolean
}

export function Notas({ s, indice, proyeccion, hayRuta }: Props) {
  const hallazgo = s.steps[indice]?.finding
  const notas = [
    { titulo: 'Procedencia', texto: `${s.source}. La reproducción va acelerada: el tiempo entre hitos es narrativo, el reloj marca la hora original.` },
    proyeccion
      ? { titulo: 'Qué es real y qué es ilustrativo', texto: ORIGEN_DATOS[proyeccion.org.id] }
      : s.caseId && { titulo: 'Qué es real y qué es ilustrativo', texto: 'Captura independiente del laboratorio. No se asigna a equipos de DMEVALS.' },
    proyeccion && hayRuta && {
      titulo: 'Ruta posible en el modelo de negocio',
      texto: `${proyeccion.camino.join(' → ')}. Esta hipótesis no acredita acceso.`,
    },
    proyeccion && proyeccion.expuestos.length > 0 && {
      titulo: 'A un salto de lo detectado',
      texto: `${enumerar(proyeccion.expuestos)}. Se comunican con un equipo detectado; no hay evidencias en ellos.`,
    },
    hallazgo && {
      titulo: 'Cálculo de la prioridad',
      texto: `Es anterior a la revisión humana. Cobertura de pesos: ${Math.round(hallazgo.coverage * 100)} %.${
        hallazgo.missing.length ? ` Sin dato: ${enumerar(hallazgo.missing.map((x) => nombreFactor(x).toLowerCase()))}.` : ''
      } Detección ${hallazgo.id.slice(0, 8)}.`,
    },
    { titulo: 'Qué hace esta pantalla', texto: 'Solo enseña resultados. No ejecuta ninguna acción sobre la red.' },
  ].filter((n) => !!n)

  return (
    <Dialog>
      <DialogTrigger asChild>
        <button type="button" className="demo-boton">
          <NotebookText aria-hidden />
          Notas
        </button>
      </DialogTrigger>
      <DialogContent className="demo-notas sm:max-w-2xl" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Notas del caso</DialogTitle>
          <DialogDescription>{s.title}</DialogDescription>
        </DialogHeader>
        <dl>
          {notas.map((n) => (
            <div key={n.titulo}>
              <dt>{n.titulo}</dt>
              <dd>{n.texto}</dd>
            </div>
          ))}
        </dl>
        <DialogClose asChild>
          <Button variant="outline" className="justify-self-end">
            Cerrar
          </Button>
        </DialogClose>
      </DialogContent>
    </Dialog>
  )
}
