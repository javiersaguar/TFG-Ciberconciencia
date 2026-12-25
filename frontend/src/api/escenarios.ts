/**
 * Los ataques que están en el grafo, enteros: la red, las cuentas, los incidentes y cada paso posible con su hora.
 *
 *   const { data } = useEscenarios()   // { origen, escenarios, motivo }, el más reciente primero
 *
 * Salen de `GET /api/scenarios` y `GET /api/scenarios/{id}` y, si la API o Neo4j no están, de una copia. Cada uno pesa
 * unos 30 kB y con él el portal responde solo a «¿qué se sabía a esta hora?» y «¿qué pasa si aíslo este equipo?».
 */
import { useQuery } from '@tanstack/react-query'

import type { Escenario } from '@/dominio/escenario'
import { PATRONES } from '@/dominio/patrones'

import { campo, esLogico, esNumero, esNumeroONulo, esTexto, esTextoONulo, esUnoDe, instante, lista, objeto, sonTextos } from './contrato'
import { apiOCopia, parsearJsonl, unaVez } from './copia'
import { desdeApi } from './fuente'

const PAPELES = { workstation: 'puesto', domain_controller: 'controlador', external: 'externo', internet: 'internet' } as const
const claves = <T extends object>(o: T) => Object.keys(o) as (keyof T & string)[]

export function normalizarEscenario(v: unknown): Escenario {
  const e = objeto(v)
  return {
    id: campo(e, 'scenario_id', esTexto),
    titulo: campo(e, 'title', esTexto),
    captura: campo(e, 'dataset_id', esTexto),
    inicio: instante(e, 'starts_at'),
    fin: instante(e, 'ends_at'),
    equipos: lista(e, 'devices', (d) => ({
      nombre: campo(d, 'name', esTexto),
      papel: PAPELES[campo(d, 'role', esUnoDe(claves(PAPELES)))],
      interno: campo(d, 'zone_kind', esTexto) === 'interna',
      zona: campo(d, 'zone', esTexto),
      ips: campo(d, 'ips', sonTextos),
      vigilado: campo(d, 'monitored', esLogico),
      atacante: campo(d, 'attacker', esLogico),
    })),
    conexiones: lista(e, 'connections', (c) => ({
      origen: campo(c, 'source', esTexto),
      destino: campo(c, 'target', esTexto),
      puerto: campo(c, 'port', esNumero),
      servicio: campo(c, 'service', esTexto),
      eventos: campo(c, 'events', esNumero),
      desde: instante(c, 'first_seen'),
    })),
    cuentas: lista(e, 'accounts', (c) => ({
      nombre: campo(c, 'name', esTexto),
      dominio: campo(c, 'domain', esTexto),
      administradorIntegrado: campo(c, 'builtin_admin', esLogico),
    })),
    activos: lista(e, 'assets', (a) => ({
      nombre: campo(a, 'name', esTexto),
      equipo: campo(a, 'device', esTexto),
      criticidad: campo(a, 'criticality', esNumero),
      privilegio: campo(a, 'required_privilege', esUnoDe(['user', 'admin'])),
      motivo: campo(a, 'reason', esTexto),
    })),
    vulnerabilidades: lista(e, 'vulnerabilities', (x) => ({
      cve: campo(x, 'cve', esTexto),
      nombre: campo(x, 'name', esTexto),
      equipo: campo(x, 'device', esTexto),
      motivo: campo(x, 'reason', esTexto),
    })),
    incidentes: lista(e, 'incidents', (i) => ({
      id: campo(i, 'incident_id', esTexto),
      patron: campo(i, 'pattern_id', esUnoDe(PATRONES)),
      desde: instante(i, 'first_seen'),
      hasta: instante(i, 'last_seen'),
      equipos: lista(i, 'devices', (d) => ({ nombre: campo(d, 'name', esTexto), papel: campo(d, 'role', esTexto) })),
    })),
    pasos: lista(e, 'steps', (p) => ({
      id: campo(p, 'id', esTexto),
      regla: campo(p, 'rule', esTexto),
      en: campo(p, 'at', esTextoONulo),
      origen: campo(p, 'source', esTextoONulo),
      destino: campo(p, 'target', esTextoONulo),
      cuenta: campo(p, 'account', esTextoONulo),
      cve: campo(p, 'cve', esTextoONulo),
      puerto: campo(p, 'port', esNumeroONulo),
      requiere: campo(p, 'requires', sonTextos),
      concluye: campo(p, 'conclusion', esTexto),
      desde: instante(p, 'since'),
      bases: lista(p, 'basis', (b) => ({
        desde: instante(b, 'since'),
        base: campo(b, 'basis', esUnoDe(['observado', 'inferido', 'sintetico'])),
        detalle: campo(b, 'detail', esTexto),
      })),
      confirmaciones: lista(p, 'confirmed_by', (c) => ({
        desde: instante(c, 'since'),
        tipo: campo(c, 'kind', esUnoDe(['campana', 'primer_contacto'])),
        ref: campo(c, 'ref', esTexto),
      })),
    })),
  }
}

async function pedir(): Promise<{ escenarios: Escenario[] }> {
  const ids = lista({ escenarios: await desdeApi('/api/scenarios') }, 'escenarios', (e) => campo(e, 'scenario_id', esTexto))
  return { escenarios: await Promise.all(ids.map(async (id) => normalizarEscenario(await desdeApi(`/api/scenarios/${encodeURIComponent(id)}`)))) }
}

const cargarCopia = unaVez(async () => {
  const { default: crudo } = await import('./datos/escenarios.jsonl?raw')
  return { escenarios: parsearJsonl(crudo, 'escenarios.jsonl').map(normalizarEscenario) }
})

export function useEscenarios() {
  return useQuery({ queryKey: ['escenarios'], queryFn: () => apiOCopia(pedir, cargarCopia, 'escenarios.jsonl') })
}
