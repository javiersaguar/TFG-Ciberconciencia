/** Los cuadros de observabilidad: qué ha pasado por la plataforma, qué detecta y cómo de buenos son los datos. */
import type { NivelRegla } from './incidente'

export interface Plataforma {
  /** Cuándo se tomaron las métricas de la máquina. */
  medida: number
  /** Falso si Prometheus está parado: se ve la última medida guardada. */
  enDirecto: boolean
  servicios: { nombre: string; enMarcha: boolean }[]
  topics: number
  particiones: number
  cargas: Carga[]
  /** Mensajes que ha escrito la detección en el bus: alertas, flujos de cada patrón y campañas. */
  detectados: number
  flink: { gestores: number; huecosLibres: number; trabajos: number }
  series: Record<Metrica, Punto[]>
  tablas: { nombre: string; bytes: number; sinComprimir: number }[]
  nodos: { nombre: string; cuantos: number }[]
  relaciones: number
}

/** Una carga de datos en el bus: cada registro leído acaba normalizado o apartado. */
export interface Carga {
  id: string
  leidos: number
  normalizados: number
  apartados: number
}

export const METRICAS = [
  'flink_jobmanager_heap',
  'flink_taskmanager_heap',
  'flink_jobmanager_cpu',
  'flink_taskmanager_cpu',
  'clickhouse_memory',
  'clickhouse_queries',
  'kafka_bytes',
] as const
export type Metrica = (typeof METRICAS)[number]
/** Milisegundos y valor. */
export type Punto = readonly [en: number, valor: number]

export interface TipoEvento {
  canal: string
  evento: number
  clase: string
  eventos: number
  capturas: number
  sinProceso: number
}

export interface CapturaCargada {
  id: string
  titulo: string
  origen: string
  verdad: string
  eventos: number
  equipos: number
  alertas: number
  incidentes: number
}

export interface Calidad {
  eventos: number
  capturas: number
  equipos: number
  sinHora: number
  sinRegistro: number
  sinProceso: number
  /** Lo que ocupa de media un registro original. */
  bytesMedios: number
  tipos: TipoEvento[]
  tramos: { captura: string; canal: string; desde: number; hasta: number; eventos: number }[]
  cargadas: CapturaCargada[]
}

export interface Deteccion {
  alertas: number
  reglasVistas: number
  equipos: number
  capturas: number
  reglas: { id: string; titulo: string; nivel: NivelRegla; alertas: number; equipos: number; capturas: number }[]
  tecnicas: { id: string; alertas: number }[]
  niveles: { nivel: NivelRegla; alertas: number }[]
  senales: Record<Senal, number>
  clases: { nombre: string; cuantos: number }[]
  procesos: { nombre: string; cuantos: number }[]
}

export type Senal = 'lsass_access' | 'suspicious_access' | 'dump_module' | 'dump_file' | 'log_cleared' | 'remote_logon'
/** Marcas que pone el normalizador antes de que mire ninguna regla. */
export const NOMBRE_SENAL: Record<Senal, string> = {
  suspicious_access: 'Un proceso abre LSASS con permisos de lectura',
  lsass_access: 'Un proceso abre LSASS',
  remote_logon: 'Inicio de sesión desde otro equipo',
  dump_module: 'Se carga una librería que vuelca memoria',
  dump_file: 'Se guarda un volcado en el disco',
  log_cleared: 'Se borra el registro de eventos',
}

/** Qué cuenta cada clase de OCSF, el formato común al que se traducen los registros. */
const NOMBRE_CLASE: Record<string, string> = {
  'Process Activity: Open': 'Un proceso abre otro',
  'Process Activity: Launch': 'Arranca un programa',
  'Process Activity: Terminate': 'Termina un programa',
  'Process Activity: Inject': 'Un proceso crea un hilo en otro',
  'Registry Activity (unmapped in OCSF core)': 'Cambio en el Registro de Windows',
  'Script Activity: Execute': 'Se ejecuta un script',
  'Module Activity: Load': 'Se carga una librería',
  'Network Activity: Open': 'Conexión de red',
  'Network Activity: Traffic': 'Tráfico de red',
  'File System Activity: Create': 'Se crea un fichero',
  'File System Activity: Delete': 'Se borra un fichero',
  'File System Activity: Raw Access Read': 'Lectura directa del disco',
  'File System Activity: Timestamp Change': 'Se cambia la fecha de un fichero',
  'Object Handle Activity (4656)': 'Se pide acceso a un objeto',
  'Object Handle Activity (4658)': 'Se cierra el acceso a un objeto',
  'Object Handle Activity (4663)': 'Se usa el acceso a un objeto',
  'Object Handle Activity (4690)': 'Se copia el acceso a un objeto',
  'Named Pipe Activity': 'Conexión a una tubería con nombre',
  'Authorize Session (4672)': 'Sesión con privilegios de administrador',
  'Authorize Session (4673)': 'Se pide un privilegio',
  'Authorize Session (4703)': 'Cambian los privilegios de una sesión',
  'Authentication: Logon': 'Inicio de sesión',
  'Authentication: Logoff': 'Cierre de sesión',
  'Authentication: Group Membership': 'Grupos de una sesión nueva',
  'Audit Policy Change (4670)': 'Cambian los permisos de un objeto',
  'Audit Policy Change (4945)': 'Regla del cortafuegos al arrancar',
  'DNS Activity: Traffic': 'Tráfico DNS',
  'DNS Activity: Query': 'Consulta DNS',
  'Event Log Activity: Clear': 'Se borra el registro de eventos',
}
export const nombreClase = (clase: string) => NOMBRE_CLASE[clase] ?? clase

const NOMBRE_CARGA: Record<string, string> = {
  corpus: 'Corpus inicial',
  'fa-day2-20261107': 'APT29, día 2',
  'fa-comiset-lab': 'COMISET, laboratorio',
  'fa-comiset-20261107': 'COMISET real, prueba',
  'fa-vm-lab': 'Laboratorio propio',
  'fa-zeek-20261107': 'APT29, tráfico de red',
}
export function nombreCarga(id: string): string {
  const parte = /^fa-comiset-v2-b(\d+)$/.exec(id)
  return parte ? `COMISET real, parte ${parte[1]}` : (NOMBRE_CARGA[id] ?? id)
}

const NOMBRE_CANAL: Record<string, string> = {
  'microsoft-windows-sysmon/operational': 'Sysmon',
  security: 'Seguridad de Windows',
  'windows powershell': 'PowerShell, registro clásico',
  'microsoft-windows-powershell/operational': 'PowerShell, registro operativo',
  'zeek.conn': 'Zeek, conexiones',
  'zeek.dns': 'Zeek, DNS',
}
export const nombreCanal = (canal: string) => NOMBRE_CANAL[canal] ?? canal

/** Qué recoge cada grupo de capturas. */
export const GRUPOS_CAPTURA = {
  ataque: { nombre: 'Ataques', origenes: ['corpus', 'fa', 'atomico'] },
  normal: { nombre: 'Uso normal', origenes: ['fa_benigno'] },
  laboratorio: { nombre: 'Laboratorio', origenes: ['fa_lab', 'fa_vm', 'fa_art'] },
  red: { nombre: 'Red', origenes: ['fa_red'] },
} as const
export type GrupoCaptura = keyof typeof GRUPOS_CAPTURA
export const grupoDe = (origen: string) =>
  (Object.keys(GRUPOS_CAPTURA) as GrupoCaptura[]).find((g) => (GRUPOS_CAPTURA[g].origenes as readonly string[]).includes(origen))
