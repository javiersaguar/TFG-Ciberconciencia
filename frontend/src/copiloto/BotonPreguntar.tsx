/**
 * Abre el Copiloto con la pregunta escrita, sin enviarla, y con lo elegido como contexto. Ligero: solo usa el estado
 * del shell; el panel se descarga al abrirse.
 */
import { MessagesSquare } from 'lucide-react'

import { Boton } from '@/componentes/Boton'
import type { EstiloBoton } from '@/componentes/clases'
import type { IdCaso } from '@/estado/caso'

import { useCopiloto } from './estado'
import type { SeleccionContexto } from './tipos'

interface Props extends EstiloBoton {
  pregunta: string
  seleccion: SeleccionContexto
  /** De qué ataque se habla. Sin él, el que tenga el Copiloto. */
  caso?: IdCaso
  className?: string
}

export function BotonPreguntar({ pregunta, seleccion, caso, tono = 'sutil', tamano = 'menor', className }: Props) {
  const { abrir } = useCopiloto()
  return (
    <Boton tono={tono} tamano={tamano} className={className} onClick={() => abrir({ caso, pregunta, seleccion })}>
      <MessagesSquare aria-hidden />
      Preguntar
    </Boton>
  )
}
