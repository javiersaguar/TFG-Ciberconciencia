/**
 * El guion del modo presentación (ROADMAP F8.4): cuenta el TFG con el propio portal, del problema a la evaluación.
 *
 * Las cifras van escritas aquí para que la tarjeta no descargue los datos. `presentacion.test.tsx` las vuelve a sacar de
 * las copias de `api/datos/` y comprueba que los textos no digan ningún otro número.
 */
import { miles } from '@/dominio/texto'

export interface PasoPresentacion {
  id: string
  /** Ruta a la que lleva el paso, con su consulta. */
  ruta: string
  titulo: string
  texto: string
  /** Selector CSS de lo que se resalta; si no está en la página, el paso se enseña sin resalte. */
  foco?: string
  /** Lo que hace el portal al entrar en el paso. */
  accion?: 'abrir-copiloto'
}

/** Parámetro de la URL que activa la presentación y dice en qué paso está (1 … n). */
export const PARAMETRO = 'presentacion'

export const CIFRAS = {
  /** Día 1 de APT29. */
  dia1: { alertas: 742, minutos: 30, regla: 'Potential Binary Or Script Dropper Via PowerShell', deEsaRegla: 292, parte: 39, salto: '03:09:23' },
  /** Todas las capturas. */
  todo: { alertas: 6927, incidentes: 69, correctos: 53 },
  /** Un momento del día 2 y el equipo que hay que aislar entonces. */
  dia2: { momento: '08:04:25', equipo: 'UTICA' },
} as const
const { dia1, dia2, todo } = CIFRAS

export const PASOS: readonly PasoPresentacion[] = [
  {
    id: 'problema',
    ruta: '/?caso=dia1',
    titulo: 'Demasiadas alertas y ningún contexto',
    texto: `El primer día del ataque de APT29 deja ${dia1.alertas} alertas en ${dia1.minutos} minutos. Una sola regla, «${dia1.regla}», da ${dia1.deEsaRegla}, el ${dia1.parte} %. Nadie puede revisarlas una a una.`,
    foco: 'section[aria-labelledby="titulo-alertas-minuto"]',
  },
  {
    id: 'tiempo',
    ruta: '/cronologia?caso=dia1',
    titulo: 'El ataque en el tiempo',
    texto: `Un carril por equipo y una marca por alerta. Las bandas son los incidentes que reconocen los patrones, y el salto de SCRANTON a NASHUA empieza a las ${dia1.salto}.`,
    foco: 'section[aria-label="Carriles por equipo"]',
  },
  {
    id: 'grafo',
    ruta: '/ataque?caso=dia1',
    titulo: 'Quién atacó a quién',
    texto: 'Al reproducirlo, el atacante salta de SCRANTON a NASHUA por WinRM, SMB y RPC. Cada relación dice en qué se apoya: observada en los registros, deducida por los patrones o hipótesis.',
    foco: 'aside[aria-label="Panel del ataque"]',
  },
  {
    id: 'incidentes',
    ruta: '/incidentes',
    titulo: 'De miles de alertas a unas decenas de incidentes',
    texto: `Todas las capturas juntas dan ${miles(todo.alertas)} alertas y ${todo.incidentes} incidentes. Cada uno lleva una puntuación de cinco factores, y se ve cuánto suma cada factor y con qué prueba. Lo que no se sabe se dice y no cuenta.`,
    foco: '#contenido [data-contenedor-tabla]',
  },
  {
    id: 'red',
    ruta: `/conciencia?caso=dia2&t=${dia2.momento}&ver=medidas`,
    titulo: 'Hasta dónde puede llegar, y qué lo para',
    texto: `El segundo día, a las ${dia2.momento}, el atacante ya tiene ${dia2.equipo}. Con lo que se sabe a esa hora, el razonador calcula a dónde puede saltar y la medida mínima que lo impide: aislar ese equipo.`,
    foco: 'aside[aria-label="Qué pasa en la red"]',
  },
  {
    id: 'respuesta',
    ruta: '/respuesta?caso=dia2',
    titulo: 'Qué hacer, por qué y a qué coste',
    texto: 'El plan ordena las medidas por fase de respuesta (NIST SP 800-61) y las une a la defensa que aplican (D3FEND). Cada una lleva la prueba que la justifica y lo que cuesta al negocio. Propone, no ejecuta nada.',
    foco: 'section[aria-label="Recomendaciones"]',
  },
  {
    id: 'copiloto',
    ruta: '/incidentes',
    titulo: 'Preguntar a las pruebas',
    texto: 'El Copiloto responde con una cita en cada afirmación, y avisa de lo que conviene vigilar antes de que un patrón lo confirme.',
    foco: '#panel-copiloto',
    accion: 'abrir-copiloto',
  },
  {
    id: 'evaluacion',
    ruta: '/evaluacion?ver=incidentes',
    titulo: 'Lo medido y lo que falta',
    texto: `${todo.correctos} de los ${todo.incidentes} incidentes dicen bien lo que pasó. Cada pregunta enseña su dato, con qué se compara y qué queda por medir.`,
    foco: 'nav[aria-label="Qué se ha medido"]',
  },
]

/** Paso pedido en la URL (1 … n), o `null` si no hay presentación o el valor no es válido. */
export function pasoDeUrl(valor: string | null, total: number): number | null {
  if (valor === null || !/^\d{1,2}$/.test(valor)) return null
  const n = Number(valor)
  return n >= 1 && n <= total ? n : null
}

/** La ruta del paso con el parámetro de la presentación añadido a su propia consulta. */
export function rutaDePaso(paso: PasoPresentacion, numero: number): string {
  const [camino, consulta = ''] = paso.ruta.split('?')
  const parametros = new URLSearchParams(consulta)
  parametros.set(PARAMETRO, String(numero))
  return `${camino}?${parametros.toString()}`
}
