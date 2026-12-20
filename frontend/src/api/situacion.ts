/**
 * Datos documentados de dos páginas:
 *
 *   const situacion = useSituacion()       // {fases, pipeline}, para Proyecto: es contexto del TFG, no del producto
 *   const actividad = useActividadDay1()   // los paneles de APT29 day1 de la portada (exportación de octubre)
 *
 * Los indicadores de la portada no salen de aquí, sino de la API (`resumen.ts`).
 */
import { useQuery } from '@tanstack/react-query'

import { formatearEntero } from '@/componentes/datos/formato'

import { desdeSimulado } from './fuente'
import { NIVELES_ORDEN, type MapaTacticaHost, type MinutoActividad } from './simulado/actividad'
import { CORPUS, REF, type NivelRegla } from './simulado/corpus'

export interface Fase {
  id: string
  titulo: string
  estado: 'hecha' | 'en-curso' | 'pendiente'
  /** Qué hay hecho y qué falta, en una línea. */
  nota: string
}

export interface EtapaPipeline {
  etapa: string
  /** Lo medido de esa etapa, con su fuente. */
  medida: string
  fuente: string
}

export interface Situacion {
  fases: Fase[]
  /** Etapas del pipeline con su cifra documentada. El estado EN VIVO no existe sin backend. */
  pipeline: EtapaPipeline[]
}

/** Estado de las fases a 23-09-2026 (ROADMAP rev. 3 + BITÁCORA hasta el 15-09). */
const FASES: Fase[] = [
  { id: 'F0', titulo: 'Entorno e infraestructura base', estado: 'hecha', nota: 'WSL2, Docker Engine, repositorios y hook de autoría.' },
  { id: 'F1', titulo: 'Ingesta, OCSF, persistencia y observabilidad', estado: 'hecha', nota: 'Redpanda, normalizador, ClickHouse, Prometheus y Grafana.' },
  { id: 'F2', titulo: 'Detección con reglas Sigma + ML-1', estado: 'hecha', nota: 'Pipeline Sigma → OCSF propia; cerrada el 30-07.' },
  { id: 'F3', titulo: 'Pilar A — detección multi-etapa (CEP)', estado: 'en-curso', nota: 'P1 en batch y en Flink; P2 en batch. Falta P2 en Flink, P3/P4 y falsos positivos.' },
  { id: 'F4', titulo: 'Plano CTI + extracción de TTPs', estado: 'pendiente', nota: 'OpenCTI, ATT&CK y ML-2.' },
  { id: 'F5', titulo: 'Pilar B — grafo de ataque razonado', estado: 'pendiente', nota: 'Neo4j + GDS y Datalog sobre Soufflé.' },
  { id: 'F6', titulo: 'Pilar C — priorización explicable + API', estado: 'pendiente', nota: 'Puntuación descompuesta y FastAPI.' },
  { id: 'F7', titulo: 'Evaluación cuantitativa', estado: 'pendiente', nota: 'Protocolo, líneas base B1–B5 y métricas.' },
  { id: 'F8', titulo: 'Frontend', estado: 'en-curso', nota: 'Base del portal con datos simulados (esta aplicación).' },
  { id: 'F9', titulo: 'Despliegue, memoria y defensa', estado: 'pendiente', nota: 'minikube, memoria y presentación.' },
]

function construirSituacion(): Situacion {
  return {
    fases: FASES,
    pipeline: [
      { etapa: 'Replay → raw.host.windows', medida: `${formatearEntero(CORPUS.lineasConsumidas)} líneas del corpus de F3`, fuente: REF.recarga },
      { etapa: 'Normalización OCSF → norm.events', medida: `${formatearEntero(CORPUS.eventosNormalizados)} eventos (96,4 %); ${formatearEntero(CORPUS.eventosDlq)} a la DLQ, todos sin mapeador`, fuente: REF.recarga },
      { etapa: 'Detección Sigma → det.alerts', medida: `${formatearEntero(CORPUS.alertas)} alertas; ~630 eventos/s con 6 instancias`, fuente: REF.alertas741 },
      { etapa: 'CEP (P1 en Flink, P2 en batch) → det.campaigns', medida: `${CORPUS.campanasP1} campañas P1 y ${CORPUS.campanasP2} de P2`, fuente: `${REF.p1Revalidado} · ${REF.p2Revalidado}` },
    ],
  }
}

export function useSituacion() {
  return useQuery({
    queryKey: ['situacion'],
    queryFn: () => desdeSimulado(construirSituacion),
    staleTime: 5 * 60_000,
  })
}

/**
 * Actividad de APT29 day1: los agregados que `npm run sincronizar-datos` deriva de sus 741 alertas (exportación del
 * 21-10-2026). La portada ya no descarga las alertas: carga unos pocos kB ya sumados (y un test comprueba que son los
 * mismos números que daba sumarlas en el navegador).
 */
export interface ActividadDay1 {
  porMinuto: MinutoActividad[]
  porNivel: { nivel: NivelRegla; alertas: number }[]
  mapa: MapaTacticaHost
  total: number
  fuente: string
}

export function useActividadDay1() {
  return useQuery({
    queryKey: ['actividad-day1'],
    queryFn: async (): Promise<ActividadDay1> => {
      const [porMinuto, porNivel, mapa] = await Promise.all([
        import('./datos/actividad-por-minuto.json'),
        import('./datos/severidad.json'),
        import('./datos/tacticas-por-host.json'),
      ])
      // lo generado se valida al leerlo: un nivel desconocido no llega a la interfaz
      const niveles = porNivel.default.filter((p): p is { nivel: NivelRegla; alertas: number } => (NIVELES_ORDEN as readonly string[]).includes(p.nivel))
      return {
        porMinuto: porMinuto.default as MinutoActividad[],
        porNivel: niveles,
        mapa: mapa.default,
        total: niveles.reduce((s, p) => s + p.alertas, 0),
        fuente: `derivado de ${REF.alertasDay1}`,
      }
    },
    staleTime: Infinity,
  })
}
