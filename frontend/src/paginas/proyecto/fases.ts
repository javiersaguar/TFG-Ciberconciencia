/**
 * Cómo va el TFG: lo que dice la hoja de ruta (`docs/ROADMAP.md`), resumido. No sale de la API: se cambia aquí, a mano,
 * al cerrar un paso.
 */

/** Cuándo se revisó esto por última vez. */
export const AL_DIA = '2026-12-25'

export interface Cerrada {
  id: string
  titulo: string
  /** Qué da al sistema, en una frase. */
  logro: string
  /** El día en que se cerró. */
  fecha: string
  /** Dónde se ve en el portal. */
  ver?: { a: string; texto: string }
}

export const CERRADAS: readonly Cerrada[] = [
  { id: 'F0', titulo: 'Entorno', logro: 'Los servicios en Docker, y el código y la memoria en dos repositorios.', fecha: '2026-07-21' },
  {
    id: 'F1',
    titulo: 'Ingesta',
    logro: 'Los registros de Windows se leen, se traducen a un formato común y se guardan.',
    fecha: '2026-07-25',
    ver: { a: '/grafo', texto: 'Flujo de datos' },
  },
  { id: 'F2', titulo: 'Detección con reglas', logro: 'Más de dos mil reglas Sigma y un detector de actividad rara.', fecha: '2026-07-30', ver: { a: '/alertas', texto: 'Alertas' } },
  { id: 'F3', titulo: 'Ataques de varias etapas', logro: 'Tres patrones juntan las alertas de un mismo ataque en un incidente.', fecha: '2026-11-06', ver: { a: '/incidentes', texto: 'Incidentes' } },
  { id: 'F4', titulo: 'Inteligencia de amenazas', logro: 'ATT&CK, indicadores e informes en un grafo. Un modelo lee las técnicas de cada informe.', fecha: '2026-11-08', ver: { a: '/inteligencia', texto: 'Actores' } },
  { id: 'F5', titulo: 'Grafo de ataque', logro: 'Reglas lógicas deducen hasta dónde puede llegar el atacante y dan la prueba de cada paso.', fecha: '2026-11-15', ver: { a: '/ataque', texto: 'Grafo de ataque' } },
  { id: 'F6', titulo: 'Prioridad explicada', logro: 'Cada incidente lleva su puntuación, descompuesta en cinco factores.', fecha: '2026-12-19', ver: { a: '/incidentes', texto: 'Incidentes' } },
]

export interface EnCurso {
  id: string
  titulo: string
  hecho: readonly string[]
  falta: readonly string[]
  ver: { a: string; texto: string }
}

export const EN_CURSO: readonly EnCurso[] = [
  {
    id: 'F7',
    titulo: 'Evaluación',
    hecho: [
      'El protocolo, escrito antes de medir',
      'Qué acciones del ejercicio de APT29 se ven, dan alerta y llegan a un incidente',
      'Cuánto trabajo añade el detector de actividad rara',
      'Qué orden enseña antes el ataque',
      'Cuánto tarda cada alerta con el ataque a su velocidad real',
    ],
    falta: ['La revisión independiente de las etiquetas', 'El informe final'],
    ver: { a: '/evaluacion', texto: 'Evaluación' },
  },
  {
    id: 'F8',
    titulo: 'Portal',
    hecho: ['Todas las pantallas leen la API, y sin ella una copia local', 'El ataque real en 3D, con el tiempo y las medidas', 'La pantalla y el mando para la demostración'],
    falta: ['Ensayar con el móvil y el portátil de la defensa', 'Grabar el vídeo de respaldo', 'Fuera del MVP: informes en PDF y alertas en vivo'],
    ver: { a: '/', texto: 'Resumen' },
  },
]

export interface Pendiente {
  id: string
  titulo: string
  detalle: string
  /** Fuera del MVP: si no se hace, no deja nada a medias. */
  extra?: boolean
}

export const PENDIENTES: readonly Pendiente[] = [
  { id: 'F9', titulo: 'Despliegue, memoria y defensa', detalle: 'Faltan en la memoria el portal, la evaluación y las conclusiones. Después, la presentación con demostración.' },
  { id: 'FA', titulo: 'Más ataques y más fuentes', detalle: 'Ya están el segundo día de APT29, COMISET y tráfico de red. Falta Linux.', extra: true },
  { id: 'FB', titulo: 'Detección híbrida', detalle: 'Un modelo de decisión y un agente para las alertas dudosas, y HydraDB frente a Neo4j.', extra: true },
]

export interface Hito {
  fecha: string
  titulo: string
  /** Una fecha de entrega, no el cierre de una fase. */
  entrega?: boolean
}

/** Las entregas que quedan. `defensa` solo tiene mes: el día lo pone la escuela. */
export const ENTREGAS: readonly Hito[] = [
  { fecha: '2027-02-05', titulo: 'MVP', entrega: true },
  { fecha: '2027-02-28', titulo: 'Revisión de la tutora', entrega: true },
  { fecha: '2027-05-15', titulo: 'Memoria completa', entrega: true },
  { fecha: '2027-06-30', titulo: 'Defensa', entrega: true },
]

export interface Fuente {
  nombre: string
  uso: string
  licencia: string
  url: string
}

export const FUENTES: readonly Fuente[] = [
  { nombre: 'MITRE ATT&CK', uso: 'Técnicas, grupos y mitigaciones', licencia: 'Términos de uso de MITRE', url: 'https://attack.mitre.org/resources/legal-and-branding/terms-of-use/' },
  { nombre: 'Reglas Sigma', uso: 'La detección', licencia: 'Detection Rule License 1.1', url: 'https://github.com/SigmaHQ/sigma' },
  { nombre: 'OTRF Security Datasets', uso: 'Las capturas de APT29 y de ataques sueltos', licencia: 'MIT', url: 'https://github.com/OTRF/Security-Datasets' },
  { nombre: 'COMISET', uso: 'Actividad normal de equipos reales', licencia: 'CC BY 4.0', url: 'https://zenodo.org/records/15375146' },
  { nombre: 'ThreatFox', uso: 'Los indicadores', licencia: 'Uso gratuito, según abuse.ch', url: 'https://threatfox.abuse.ch/' },
  { nombre: 'AnnoCTR', uso: 'Entrenar el modelo que lee informes', licencia: 'CC BY-SA 4.0', url: 'https://github.com/boschresearch/anno-ctr-lrec-coling-2024' },
]

const DIA = 86_400_000
const enDias = (fecha: string) => Math.floor(Date.parse(`${fecha}T00:00:00Z`) / DIA)

/** Días de aquí a una fecha: negativos si ya ha pasado. */
export const diasHasta = (fecha: string, hoy: string) => enDias(fecha) - enDias(hoy)

/** «mañana», «dentro de 43 días». */
export function cuanto(dias: number): string {
  if (dias === 0) return 'hoy'
  if (dias === 1) return 'mañana'
  return dias > 0 ? `dentro de ${dias} días` : `hace ${-dias} días`
}

export interface Mes {
  /** `2026-07`. */
  clave: string
  hitos: Hito[]
}

/** El curso del proyecto, mes a mes, con lo que se cerró y lo que se entrega. */
export function calendario(): Mes[] {
  const hitos: Hito[] = [...CERRADAS.map((c) => ({ fecha: c.fecha, titulo: c.titulo })), ...ENTREGAS]
  return Array.from({ length: 12 }, (_, i) => {
    const clave = new Date(Date.UTC(2026, 6 + i, 1)).toISOString().slice(0, 7)
    return { clave, hitos: hitos.filter((h) => h.fecha.startsWith(clave)).sort((a, b) => a.fecha.localeCompare(b.fecha)) }
  })
}
