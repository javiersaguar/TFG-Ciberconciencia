/**
 * Grupos, informes e indicadores.
 *
 *   const amenazas = useAmenazas()                 // `GET /api/threats` o, si la API no está, la copia
 *   const hallados = useIndicador('1.2.3.4')       // `GET /api/indicators`: hace falta la API, son 135.737
 */
import { useQuery } from '@tanstack/react-query'

import type { Amenazas, GrupoAtaque, Indicador, Indicadores } from '@/dominio/amenazas'

import { campo, esFecha, esLista, esLogico, esNumero, esNumeroONulo, esTexto, esTextoONulo, esUnoDe, instante, lista, objeto, sonTextos, type Objeto } from './contrato'
import { apiOCopia } from './copia'
import { desdeApi } from './fuente'

const METODOS = ['model', 'dictionary', 'both'] as const
const sonNumeros = (v: unknown): v is number[] => esLista(v) && v.every(esNumero)

function leerGrupo(g: Objeto): GrupoAtaque {
  const campanas = lista(g, 'campaigns', (c) => ({
    id: campo(c, 'campaign_id', esTexto),
    nombre: campo(c, 'name', esTexto),
    desde: campo(c, 'first_seen', esTextoONulo),
    hasta: campo(c, 'last_seen', esTextoONulo),
    tecnicas: campo(c, 'technique_ids', sonTextos),
  }))
  return {
    id: campo(g, 'group_id', esTexto),
    nombre: campo(g, 'name', esTexto),
    alias: campo(g, 'aliases', sonTextos),
    resumen: campo(g, 'summary', esTexto),
    tecnicas: new Set([...campo(g, 'technique_ids', sonTextos), ...campanas.flatMap((c) => c.tecnicas)]),
    campanas: campanas.map(({ id, nombre, desde, hasta }) => ({ id, nombre, desde, hasta })),
    programas: campo(g, 'software_ids', sonTextos),
    leidas: lista(g, 'learned', (x) => ({
      tecnica: campo(x, 'technique_id', esTexto),
      confianza: campo(x, 'confidence', esNumero),
      frases: campo(x, 'sentences', esNumero),
      metodo: campo(x, 'method', esUnoDe(METODOS)),
    })),
  }
}

function leerIndicadores(i: Objeto): Indicadores {
  const cruce = objeto(i.seen)
  return {
    fuente: campo(i, 'source', esTexto),
    foto: campo(i, 'snapshot', esFecha),
    revisado: campo(i, 'checked_at', esFecha),
    total: campo(i, 'total', esNumero),
    caducados: campo(i, 'expired', esNumero),
    tipos: lista(i, 'types', (t) => ({
      tipo: campo(t, 'type', esTexto),
      total: campo(t, 'total', esNumero),
      caducados: campo(t, 'expired', esNumero),
      dias: campo(t, 'days', esNumeroONulo),
      vivos: campo(t, 'alive', sonNumeros),
    })),
    familias: campo(i, 'families', esNumero),
    mayores: lista(i, 'top', (f) => ({ nombre: campo(f, 'name', esTexto), total: campo(f, 'total', esNumero), caducados: campo(f, 'expired', esNumero), programa: campo(f, 'software_id', esTextoONulo) })),
    familiasEnAttack: campo(i, 'linked_families', esNumero),
    enAttack: campo(i, 'linked', esNumero),
    ejemplos: campo(i, 'examples', sonTextos),
    cruce: { hashes: campo(cruce, 'hashes', esNumero), direcciones: campo(cruce, 'addresses', esNumero), coinciden: campo(cruce, 'matches', sonTextos) },
  }
}

export function normalizarAmenazas(v: unknown): Amenazas {
  const a = objeto(v)
  return {
    version: campo(a, 'attack_version', esTexto),
    grupos: lista(a, 'groups', leerGrupo),
    programas: lista(a, 'software', (p) => ({
      id: campo(p, 'software_id', esTexto),
      nombre: campo(p, 'name', esTexto),
      herramienta: campo(p, 'tool', esLogico),
      indicadores: campo(p, 'indicators', esNumero),
      vigentes: campo(p, 'active_indicators', esNumero),
    })),
    mitigaciones: lista(a, 'mitigations', (m) => ({ id: campo(m, 'mitigation_id', esTexto), nombre: campo(m, 'name', esTexto), tecnicas: campo(m, 'technique_ids', sonTextos) })),
    informes: lista(a, 'reports', (r) => ({
      id: campo(r, 'report_id', esTexto),
      titulo: campo(r, 'title', esTexto),
      fecha: campo(r, 'published', esFecha),
      url: campo(r, 'url', esTextoONulo),
      grupo: campo(r, 'group_id', esTextoONulo),
      tecnicas: campo(r, 'technique_ids', sonTextos),
    })),
    indicadores: leerIndicadores(objeto(a.indicators)),
  }
}

export function normalizarHallados(v: unknown): Indicador[] {
  return lista({ v }, 'v', (i) => ({
    valor: campo(i, 'value', esTexto),
    tipo: campo(i, 'type', esTexto),
    familia: campo(i, 'family', esTextoONulo),
    programa: campo(i, 'software_id', esTextoONulo),
    confianza: campo(i, 'confidence', esNumero),
    desde: instante(i, 'first_seen'),
    hasta: i.valid_until === null ? null : instante(i, 'valid_until'),
    caducado: campo(i, 'expired', esLogico),
  }))
}

export function useAmenazas({ activa = true }: { activa?: boolean } = {}) {
  return useQuery({
    queryKey: ['amenazas'],
    enabled: activa,
    queryFn: () =>
      apiOCopia(
        async () => normalizarAmenazas(await desdeApi('/api/threats')),
        async () => normalizarAmenazas((await import('./datos/amenazas.json')).default),
        'amenazas.json',
      ),
  })
}

/** Los indicadores con ese valor exacto. Sin copia posible: si la API no está, el error lo dice. */
export function useIndicador(valor: string) {
  return useQuery({ queryKey: ['indicador', valor], enabled: valor.length >= 4, retry: false, staleTime: Infinity, queryFn: async () => normalizarHallados(await desdeApi('/api/indicators', { value: valor })) })
}
