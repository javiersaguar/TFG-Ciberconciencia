/**
 * Las piezas de Zenit: qué hace cada una, dónde está en el dibujo y en el repositorio, y qué le pasa a cuál.
 *
 * El dibujo es una cuadrícula de cuatro por cuatro. Las piezas que hacen el mismo trabajo comparten zona, y las zonas
 * son los pilares del proyecto: detectar, razonar y priorizar.
 */
import {
  Activity,
  BookOpenText,
  BrainCircuit,
  Database,
  FileJson,
  Filter,
  Gauge,
  LayoutDashboard,
  LineChart,
  ListOrdered,
  Play,
  RefreshCw,
  Server,
  ShieldAlert,
  Workflow,
  type LucideIcon,
} from 'lucide-react'

export type IdPieza =
  | 'telemetria'
  | 'replay'
  | 'normalizador'
  | 'dlq'
  | 'deteccion'
  | 'cep'
  | 'cti'
  | 'grafo'
  | 'orquestacion'
  | 'scoring'
  | 'api'
  | 'portal'
  | 'clickhouse'
  | 'prometheus'
  | 'grafana'

export interface Pieza {
  id: IdPieza
  titulo: string
  /** Con qué está hecha. */
  tecnologia: string
  /** Qué hace, en una línea: sale en la tarjeta de las que no llevan cifra. */
  resumen: string
  /** Lo mismo, contado. */
  queHace: string[]
  icono: LucideIcon
  /** Posición en la cuadrícula. */
  columna: number
  fila: number
  filas?: number
  ficheros: string[]
  /** Su interfaz web, cuando los servicios están levantados en el mismo equipo. */
  servicio?: { url: string; nombre: string }
}

export interface Zona {
  id: string
  titulo: string
  columna: number
  fila: number
  columnas: number
  filas: number
  /** De arriba abajo y en el orden en que las recorre el dato. */
  piezas: readonly IdPieza[]
}

export const ZONAS: readonly Zona[] = [
  { id: 'recoger', titulo: 'Recoger', columna: 0, fila: 0, columnas: 4, filas: 1, piezas: ['telemetria', 'replay', 'normalizador', 'dlq'] },
  { id: 'detectar', titulo: 'Detectar', columna: 2, fila: 1, columnas: 1, filas: 2, piezas: ['deteccion', 'cep'] },
  { id: 'razonar', titulo: 'Razonar', columna: 3, fila: 1, columnas: 1, filas: 3, piezas: ['cti', 'grafo', 'orquestacion'] },
  { id: 'priorizar', titulo: 'Priorizar', columna: 2, fila: 3, columnas: 1, filas: 1, piezas: ['scoring'] },
  { id: 'ensenar', titulo: 'Enseñar', columna: 0, fila: 3, columnas: 2, filas: 1, piezas: ['api', 'portal'] },
  { id: 'guardar', titulo: 'Guardar', columna: 1, fila: 1, columnas: 1, filas: 2, piezas: ['clickhouse'] },
  { id: 'vigilar', titulo: 'Vigilar', columna: 0, fila: 1, columnas: 1, filas: 2, piezas: ['prometheus', 'grafana'] },
]

export const PIEZAS: readonly Pieza[] = [
  {
    id: 'telemetria',
    titulo: 'Telemetría',
    tecnologia: 'Capturas en JSON',
    resumen: 'Lo que registró Windows',
    queHace: [
      'Son los registros que dejó Windows durante un ejercicio público de MITRE, que imita paso a paso al grupo APT29.',
      'Se usan grabados y no en directo para poder repetir la prueba: con la misma entrada, el resultado tiene que ser siempre el mismo.',
    ],
    icono: FileJson,
    columna: 0,
    fila: 0,
    ficheros: ['docs/datasets-externos.md', 'scripts/load_f3_corpus.sh', 'emulation/'],
  },
  {
    id: 'replay',
    titulo: 'Envío',
    tecnologia: 'Redpanda y Python',
    resumen: 'Envía la captura como si llegara ahora',
    queHace: [
      'Lee la captura línea a línea y la publica en Redpanda como si estuviera llegando ahora.',
      'Cada línea lleva su número de orden. Si se vuelve a enviar, los datos se sobrescriben en vez de duplicarse.',
    ],
    icono: Play,
    columna: 1,
    fila: 0,
    ficheros: ['pipeline/replay_dataset.py'],
    servicio: { url: 'http://localhost:8080', nombre: 'Redpanda' },
  },
  {
    id: 'normalizador',
    titulo: 'Normalización',
    tecnologia: 'OCSF y Python',
    resumen: 'Traduce todo a un formato común',
    queHace: [
      'Cada programa escribe sus registros a su manera. Aquí se traducen a un esquema común, OCSF, para que una misma regla sirva para todos.',
      'También fija la hora de cada evento: la del momento en que ocurrió, no la de cuando llegó.',
    ],
    icono: Workflow,
    columna: 2,
    fila: 0,
    ficheros: ['pipeline/jobs/normalize_job.py', 'pipeline/normalize/'],
  },
  {
    id: 'dlq',
    titulo: 'Rechazados',
    tecnologia: 'Redpanda',
    resumen: 'Se apartan con su motivo',
    queHace: [
      'Un registro que no se sabe traducir no se tira: se aparta con el motivo. Es la lista de trabajo para ampliar la normalización.',
      'Los fallos de la detección van a otro canal, para no mezclarlos.',
    ],
    icono: ShieldAlert,
    columna: 3,
    fila: 0,
    ficheros: ['pipeline/jobs/normalize_job.py', 'pipeline/jobs/detect_job.py'],
  },
  {
    id: 'deteccion',
    titulo: 'Detección',
    tecnologia: 'Reglas Sigma',
    resumen: 'Busca señales en cada evento',
    queHace: [
      'Pasa cada evento por las reglas públicas de la comunidad Sigma. Cada una describe un comportamiento sospechoso.',
      'Mira los eventos de uno en uno, sin memoria. Unir lo que pasa en momentos distintos es trabajo de la pieza siguiente.',
    ],
    icono: Filter,
    columna: 2,
    fila: 1,
    ficheros: ['pipeline/jobs/detect_job.py', 'detection/pipelines/ocsf-tfg.yml'],
  },
  {
    id: 'cep',
    titulo: 'Correlación',
    tecnologia: 'Flink SQL',
    resumen: 'Une las alertas de un mismo ataque',
    queHace: [
      'Busca en las alertas la forma que deja un ataque: qué va detrás de qué, en qué equipos y en cuánto tiempo.',
      'Conoce tres: el robo de credenciales, el movimiento lateral, y la escalada seguida de exploración o persistencia. Cuando una se completa nace un incidente con todas sus pruebas.',
    ],
    icono: Activity,
    columna: 2,
    fila: 2,
    ficheros: ['infra/flink/jobs/v2/', 'detection/patterns/'],
    servicio: { url: 'http://localhost:8081', nombre: 'Flink' },
  },
  {
    id: 'cti',
    titulo: 'Inteligencia',
    tecnologia: 'STIX 2.1',
    resumen: 'Lo que se sabe de los atacantes',
    queHace: [
      'Reúne la base de conocimiento ATT&CK de MITRE, los indicadores de ThreatFox y las técnicas que un modelo propio extrae de informes escritos.',
      'Todo queda en el mismo grafo que la red. Así una técnica observada lleva a los grupos que la usan y a cómo se mitiga.',
    ],
    icono: BookOpenText,
    columna: 3,
    fila: 1,
    ficheros: ['cti/stix_loader/', 'cti/feeds/', 'cti/extract/'],
  },
  {
    id: 'grafo',
    titulo: 'Grafo de ataque',
    tecnologia: 'Neo4j y Datalog',
    resumen: 'Deduce por dónde puede seguir',
    queHace: [
      'Junta en un grafo los equipos, las cuentas, las conexiones, las vulnerabilidades y los incidentes.',
      'Un motor lógico deduce qué pasos puede dar el atacante y guarda por qué: qué regla se aplicó, con qué datos, y si está demostrado o solo es posible.',
    ],
    icono: BrainCircuit,
    columna: 3,
    fila: 2,
    ficheros: ['graph/pipeline.py', 'graph/datalog/attack_v2.dl', 'graph/situacion.py'],
    servicio: { url: 'http://localhost:7474', nombre: 'Neo4j' },
  },
  {
    id: 'orquestacion',
    titulo: 'Orquestación',
    tecnologia: 'Dagster',
    resumen: 'Rehace el grafo cuando hay novedades',
    queHace: [
      'Cuando aparecen incidentes nuevos lanza en orden los pasos que reconstruyen el grafo: el inventario, los hechos, las rutas y la situación en el tiempo.',
      'Una vez al día marca los indicadores que han caducado.',
    ],
    icono: RefreshCw,
    columna: 3,
    fila: 3,
    ficheros: ['orchestration/definitions.py'],
    servicio: { url: 'http://localhost:3000', nombre: 'Dagster' },
  },
  {
    id: 'scoring',
    titulo: 'Priorización',
    tecnologia: 'Python',
    resumen: 'Decide qué va primero',
    queHace: [
      'Da a cada incidente una puntuación de 0 a 1. Es la suma de cinco factores, y cada uno se guarda por separado para poder explicar el orden.',
      'Si falta un dato, el factor se declara sin dato en vez de contar como cero.',
    ],
    icono: ListOrdered,
    columna: 2,
    fila: 3,
    ficheros: ['scoring/score.py', 'scoring/factors.py', 'scoring/model.md'],
  },
  {
    id: 'api',
    titulo: 'API',
    tecnologia: 'FastAPI',
    resumen: 'La única puerta de salida, de solo lectura',
    queHace: ['Da los incidentes, sus pruebas, sus rutas y la situación en cada momento. Solo permite leer: desde aquí no se puede cambiar nada en la red.'],
    icono: Server,
    columna: 1,
    fila: 3,
    ficheros: ['api/main.py', 'api/datos.py'],
    servicio: { url: 'http://localhost:8000/docs', nombre: 'la API' },
  },
  {
    id: 'portal',
    titulo: 'Portal',
    tecnologia: 'React',
    resumen: 'Esta aplicación',
    queHace: ['Es lo que estás viendo. Pide los datos a la API y, si no responde, usa una copia guardada de sus respuestas.'],
    icono: LayoutDashboard,
    columna: 0,
    fila: 3,
    ficheros: ['frontend/'],
  },
  {
    id: 'clickhouse',
    titulo: 'Almacén',
    tecnologia: 'ClickHouse',
    resumen: 'Todo lo que pasa queda guardado',
    queHace: [
      'Guarda lo que produce cada pieza: eventos, alertas, incidentes y prioridades. Aquí es donde se investiga.',
      'También sirve para comprobar a Flink: las mismas secuencias se buscan aquí con consultas independientes y se comparan los resultados.',
    ],
    icono: Database,
    columna: 1,
    fila: 1,
    filas: 2,
    ficheros: ['infra/clickhouse/init/', 'pipeline/jobs/', 'detection/patterns/'],
    servicio: { url: 'http://localhost:8123/play', nombre: 'ClickHouse' },
  },
  {
    id: 'prometheus',
    titulo: 'Métricas',
    tecnologia: 'Prometheus',
    resumen: 'Mide cada servicio cada 15 s',
    queHace: ['Cada 15 segundos anota cómo van Redpanda, Flink y ClickHouse: tráfico, memoria, consultas. Mide las máquinas, no los ataques.'],
    icono: Gauge,
    columna: 0,
    fila: 1,
    ficheros: ['infra/prometheus/prometheus.yml'],
    servicio: { url: 'http://localhost:9090', nombre: 'Prometheus' },
  },
  {
    id: 'grafana',
    titulo: 'Cuadros',
    tecnologia: 'Grafana',
    resumen: 'Dibuja las métricas y los datos',
    queHace: ['Seis cuadros con la salud del sistema, la seguridad, la calidad de los datos, el movimiento lateral, las campañas y la validación externa.'],
    icono: LineChart,
    columna: 0,
    fila: 2,
    ficheros: ['infra/grafana/dashboards/'],
    servicio: { url: 'http://localhost:3001', nombre: 'Grafana' },
  },
]

export const PIEZA = Object.fromEntries(PIEZAS.map((p) => [p.id, p])) as Record<IdPieza, Pieza>
export const esPieza = (v: string | null): v is IdPieza => PIEZAS.some((p) => p.id === v)

/** `camino`: por donde pasa el dato hasta convertirse en un incidente. `apoyo`: lo demás. `rechazo`: lo que se aparta. */
export type TipoTramo = 'camino' | 'apoyo' | 'rechazo'

export interface Tramo {
  desde: IdPieza
  hasta: IdPieza
  /** Qué lleva. */
  que: string
  /** El canal de Redpanda o la tabla de ClickHouse por la que viaja. */
  canal?: string
  tipo: TipoTramo
}

export const TRAMOS: readonly Tramo[] = [
  { desde: 'telemetria', hasta: 'replay', que: 'ficheros', tipo: 'camino' },
  { desde: 'replay', hasta: 'normalizador', que: 'registros', canal: 'raw.host.windows', tipo: 'camino' },
  { desde: 'normalizador', hasta: 'deteccion', que: 'eventos', canal: 'norm.events', tipo: 'camino' },
  { desde: 'deteccion', hasta: 'cep', que: 'alertas', canal: 'det.alerts', tipo: 'camino' },
  { desde: 'cep', hasta: 'grafo', que: 'incidentes', tipo: 'camino' },
  { desde: 'grafo', hasta: 'scoring', que: 'rutas', tipo: 'camino' },
  { desde: 'scoring', hasta: 'api', que: 'prioridades', tipo: 'camino' },
  { desde: 'api', hasta: 'portal', que: 'respuestas', tipo: 'camino' },
  { desde: 'normalizador', hasta: 'clickhouse', que: 'eventos', canal: 'tfg.events', tipo: 'apoyo' },
  { desde: 'deteccion', hasta: 'clickhouse', que: 'alertas', canal: 'tfg.alerts_v2', tipo: 'apoyo' },
  { desde: 'cep', hasta: 'clickhouse', que: 'incidentes', canal: 'det.campaigns', tipo: 'apoyo' },
  { desde: 'cti', hasta: 'grafo', que: 'técnicas e indicadores', tipo: 'apoyo' },
  { desde: 'orquestacion', hasta: 'grafo', que: 'orden de rehacerlo', tipo: 'apoyo' },
  { desde: 'clickhouse', hasta: 'api', que: 'consultas', tipo: 'apoyo' },
  { desde: 'clickhouse', hasta: 'grafana', que: 'consultas', tipo: 'apoyo' },
  { desde: 'prometheus', hasta: 'grafana', que: 'métricas', tipo: 'apoyo' },
  { desde: 'grafana', hasta: 'portal', que: 'cuadros', tipo: 'apoyo' },
  { desde: 'normalizador', hasta: 'dlq', que: 'sin traducir', canal: 'dlq.normalize', tipo: 'rechazo' },
  { desde: 'deteccion', hasta: 'dlq', que: 'fallos', canal: 'dlq.detect', tipo: 'rechazo' },
]

export const claveTramo = (t: Pick<Tramo, 'desde' | 'hasta'>) => `${t.desde}-${t.hasta}`
