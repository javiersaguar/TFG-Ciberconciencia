/** Las seis preguntas de la evaluación, con el dato que las resume. */
import { decimal, type Evaluacion } from '@/dominio/evaluacion'

export const VISTAS = ['deteccion', 'incidentes', 'prioridad', 'rutas', 'modelos', 'ritmo'] as const
export type Vista = (typeof VISTAS)[number]

export const leerVista = (valor: string | null): Vista | undefined => VISTAS.find((v) => v === valor)

export interface Pregunta {
  vista: Vista
  pregunta: string
  cifra: string
  texto: string
}

const suma = (numeros: readonly number[]) => numeros.reduce((a, b) => a + b, 0)

export function preguntas(e: Evaluacion): Pregunta[] {
  const vistas = e.acciones.pasos.filter((a) => a.conAlerta).length
  const conPrueba = e.acciones.pasos.filter((a) => !['omitida', 'sin_sensor', 'sin_rastro', 'indicio'].includes(a.etapa)).length
  const zenit = e.prioridad.incidentes.find((o) => o.orden === 'zenit')!
  return [
    { vista: 'deteccion', pregunta: '¿Qué partes de un ataque ve?', cifra: `${vistas} de ${conPrueba}`, texto: 'acciones con alerta' },
    { vista: 'incidentes', pregunta: '¿Acierta al formar incidentes?', cifra: `${e.campanas.total.correctas} de ${e.campanas.total.campanas}`, texto: 'dicen bien qué pasó' },
    { vista: 'prioridad', pregunta: '¿Pone lo importante primero?', cifra: decimal(e.prioridad.alertas.variedad), texto: `en alertas, ${decimal(zenit.auc.valor)} en incidentes` },
    { vista: 'rutas', pregunta: '¿Explica cómo llegó el atacante?', cifra: `${suma(e.razonador.map((r) => r.antes))} de ${suma(e.razonador.map((r) => r.total))}`, texto: 'incidentes con ruta' },
    { vista: 'modelos', pregunta: '¿Qué aportan los modelos?', cifra: decimal(e.modelos.informes.zenit.informe), texto: `al leer informes, antes ${decimal(e.modelos.informes.diccionario.informe)}` },
    { vista: 'ritmo', pregunta: '¿Aguanta el ritmo?', cifra: `${decimal(e.ritmo.dias[1].visible.p50 / 1000, 1)} s`, texto: 'en verse una alerta' },
  ]
}
