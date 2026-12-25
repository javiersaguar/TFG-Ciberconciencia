/**
 * Los cuadros de observabilidad: `GET /api/dashboards/{platform,quality,detection}` o su copia.
 *
 *   const { data } = usePlataforma()   // { origen, medida, enDirecto, cargas, series… }
 *
 * El de la plataforma se vuelve a pedir solo cada 30 s, y solo si Prometheus está en marcha: los otros no cambian mientras
 * se miran.
 */
import { useQuery } from '@tanstack/react-query'

import { METRICAS, type Calidad, type Deteccion, type Metrica, type Plataforma, type Punto, type Senal } from '@/dominio/cuadros'
import { NIVELES } from '@/dominio/incidente'

import { campo, esLogico, esNumero, esTexto, esUnoDe, instante, lista, objeto } from './contrato'
import { apiOCopia } from './copia'
import { desdeApi } from './fuente'

const SENALES: readonly Senal[] = ['lsass_access', 'suspicious_access', 'dump_module', 'dump_file', 'log_cleared', 'remote_logon']

const esPuntos = (v: unknown): v is [number, number][] =>
  Array.isArray(v) && v.every((p) => Array.isArray(p) && p.length === 2 && esNumero(p[0]) && esNumero(p[1]))

export function normalizarPlataforma(v: unknown): Plataforma {
  const p = objeto(v)
  const flink = objeto(p.flink)
  const series = new Map(lista(p, 'series', (s) => [campo(s, 'metric', esTexto), campo(s, 'points', esPuntos).map(([t, x]): Punto => [t * 1000, x])] as const))
  return {
    medida: instante(p, 'measured_at'),
    enDirecto: campo(p, 'live', esLogico),
    servicios: lista(p, 'services', (s) => ({ nombre: campo(s, 'name', esTexto), enMarcha: campo(s, 'up', esLogico) })),
    topics: campo(p, 'topics', esNumero),
    particiones: campo(p, 'partitions', esNumero),
    cargas: lista(p, 'loads', (c) => ({
      id: campo(c, 'load', esTexto),
      leidos: campo(c, 'raw', esNumero),
      normalizados: campo(c, 'normalized', esNumero),
      apartados: campo(c, 'rejected', esNumero),
    })),
    detectados: lista(p, 'stages', (e) => ({ etapa: campo(e, 'stage', esTexto), mensajes: campo(e, 'messages', esNumero) })).find((e) => e.etapa === 'detected')?.mensajes ?? 0,
    flink: { gestores: campo(flink, 'task_managers', esNumero), huecosLibres: campo(flink, 'slots_free', esNumero), trabajos: campo(flink, 'running_jobs', esNumero) },
    series: Object.fromEntries(METRICAS.map((m) => [m, series.get(m) ?? []])) as Record<Metrica, Punto[]>,
    tablas: lista(p, 'tables', (t) => ({ nombre: campo(t, 'name', esTexto), bytes: campo(t, 'bytes', esNumero), sinComprimir: campo(t, 'raw_bytes', esNumero) })),
    nodos: lista(p, 'graph', (n) => ({ nombre: campo(n, 'name', esTexto), cuantos: campo(n, 'nodes', esNumero) })),
    relaciones: campo(p, 'relationships', esNumero),
  }
}

export function normalizarCalidad(v: unknown): Calidad {
  const c = objeto(v)
  return {
    eventos: campo(c, 'events', esNumero),
    capturas: campo(c, 'datasets', esNumero),
    equipos: campo(c, 'devices', esNumero),
    sinHora: campo(c, 'without_time', esNumero),
    sinRegistro: campo(c, 'without_record', esNumero),
    sinProceso: campo(c, 'without_process', esNumero),
    bytesMedios: campo(c, 'mean_bytes', esNumero),
    tipos: lista(c, 'types', (t) => ({
      canal: campo(t, 'channel', esTexto),
      evento: campo(t, 'event_id', esNumero),
      clase: campo(t, 'class_name', esTexto),
      eventos: campo(t, 'events', esNumero),
      capturas: campo(t, 'datasets', esNumero),
      sinProceso: campo(t, 'without_process', esNumero),
    })),
    tramos: lista(c, 'spans', (s) => ({
      captura: campo(s, 'dataset_id', esTexto),
      canal: campo(s, 'channel', esTexto),
      desde: instante(s, 'first_seen'),
      hasta: instante(s, 'last_seen'),
      eventos: campo(s, 'events', esNumero),
    })),
    cargadas: lista(c, 'captures', (x) => ({
      id: campo(x, 'dataset_id', esTexto),
      titulo: campo(x, 'title', esTexto),
      origen: campo(x, 'origin', esTexto),
      verdad: campo(x, 'truth', esTexto),
      eventos: campo(x, 'events', esNumero),
      equipos: campo(x, 'devices', esNumero),
      alertas: campo(x, 'alerts', esNumero),
      incidentes: campo(x, 'incidents', esNumero),
    })),
  }
}

export function normalizarDeteccion(v: unknown): Deteccion {
  const d = objeto(v)
  const senales = objeto(d.signals)
  const cuentas = (nombre: string) => lista(d, nombre, (x) => ({ nombre: campo(x, 'name', esTexto), cuantos: campo(x, 'n', esNumero) }))
  return {
    alertas: campo(d, 'alerts', esNumero),
    reglasVistas: campo(d, 'rules_fired', esNumero),
    equipos: campo(d, 'devices', esNumero),
    capturas: campo(d, 'datasets', esNumero),
    reglas: lista(d, 'rules', (r) => ({
      id: campo(r, 'rule_id', esTexto),
      titulo: campo(r, 'title', esTexto),
      nivel: campo(r, 'level', esUnoDe(NIVELES)),
      alertas: campo(r, 'alerts', esNumero),
      equipos: campo(r, 'devices', esNumero),
      capturas: campo(r, 'datasets', esNumero),
    })),
    tecnicas: lista(d, 'techniques', (t) => ({ id: campo(t, 'technique_id', esTexto), alertas: campo(t, 'alerts', esNumero) })),
    niveles: lista(d, 'levels', (n) => ({ nivel: campo(n, 'name', esUnoDe(NIVELES)), alertas: campo(n, 'n', esNumero) })),
    senales: Object.fromEntries(SENALES.map((s) => [s, campo(senales, s, esNumero)])) as Record<Senal, number>,
    clases: cuentas('classes'),
    procesos: cuentas('processes'),
  }
}

export function usePlataforma() {
  return useQuery({
    queryKey: ['cuadro', 'plataforma'],
    queryFn: () =>
      apiOCopia(
        async () => normalizarPlataforma(await desdeApi('/api/dashboards/platform')),
        async () => normalizarPlataforma((await import('./datos/cuadro-plataforma.json')).default),
        'cuadro-plataforma.json',
      ),
    refetchInterval: (q) => (q.state.data?.enDirecto ? 30_000 : false),
  })
}

export function useCalidad() {
  return useQuery({
    queryKey: ['cuadro', 'calidad'],
    queryFn: () =>
      apiOCopia(
        async () => normalizarCalidad(await desdeApi('/api/dashboards/quality')),
        async () => normalizarCalidad((await import('./datos/cuadro-calidad.json')).default),
        'cuadro-calidad.json',
      ),
  })
}

export function useDeteccion() {
  return useQuery({
    queryKey: ['cuadro', 'deteccion'],
    queryFn: () =>
      apiOCopia(
        async () => normalizarDeteccion(await desdeApi('/api/dashboards/detection')),
        async () => normalizarDeteccion((await import('./datos/cuadro-deteccion.json')).default),
        'cuadro-deteccion.json',
      ),
  })
}
