/**
 * Lo que el sistema puede ver y cuánto acierta.
 *
 *   const cobertura = useCobertura()      // reglas cargadas y vistas, por técnica
 *   const catalogo = useCatalogo()        // ATT&CK Enterprise v19: tácticas y técnicas
 *   const fiabilidad = useFiabilidad()    // la revisión a mano de los incidentes
 *
 * La cobertura sale de `GET /api/coverage` y, si la API no está, de una copia. El catálogo de ATT&CK y la revisión son
 * ficheros del proyecto que no cambian con los datos: van siempre con el portal.
 */
import { useQuery } from '@tanstack/react-query'

import type { Catalogo, Cobertura } from '@/dominio/cobertura'
import { PATRONES, type Patron } from '@/dominio/patrones'
import type { Fiabilidad } from '@/dominio/preguntas'

import { campo, esLista, esLogico, esNumero, esTexto, esTextoONulo, lista, objeto, sonTextos } from './contrato'
import { apiOCopia } from './copia'
import { desdeApi } from './fuente'

export function normalizarCobertura(v: unknown): Cobertura {
  const c = objeto(v)
  const tecnicas = (clave: string) =>
    lista(c, clave, (t) => ({
      id: campo(t, 'technique_id', esTexto),
      reglas: campo(t, 'rules', esNumero),
      reglasVistas: campo(t, 'rules_fired', esNumero),
      alertas: campo(t, 'alerts', esNumero),
      capturas: campo(t, 'datasets', esNumero),
    }))
  return {
    reglas: campo(c, 'rules', esNumero),
    reglasVistas: campo(c, 'rules_fired', esNumero),
    capturas: campo(c, 'datasets', esNumero),
    tecnicas: tecnicas('techniques'),
    familias: tecnicas('families'),
  }
}

export function normalizarCatalogo(v: unknown): Catalogo {
  const c = objeto(v)
  return {
    version: campo(objeto(c.procedencia), 'version_attack', esTexto),
    tacticas: campo(c, 'tacticas', esLista).map((x) => ({ id: campo(objeto(x), 'id', esTexto), nombre: campo(objeto(x), 'nombre', esTexto), clave: campo(objeto(x), 'shortname', esTexto) })),
    tecnicas: Object.fromEntries(
      Object.entries(objeto(c.tecnicas)).map(([id, x]) => {
        const t = objeto(x)
        return [id, { nombre: campo(t, 'nombre', esTexto), tacticas: campo(t, 'tacticas', sonTextos), padre: campo(t, 'subtecnica', esLogico) ? campo(t, 'padre', esTextoONulo) : null }]
      }),
    ),
  }
}

export interface FiabilidadPorPatron extends Fiabilidad {
  porPatron: Record<Patron, { reales: number; falsas: number }>
}

export function normalizarFiabilidad(v: unknown): FiabilidadPorPatron {
  const f = objeto(v)
  const patrones = objeto(f.por_patron)
  return {
    campanas: campo(f, 'campanas', esNumero),
    reales: campo(f, 'reales', esNumero),
    falsas: campo(f, 'falsas', esNumero),
    dudosas: campo(f, 'dudosas', esNumero),
    porPatron: Object.fromEntries(
      PATRONES.map((p) => [p, { reales: campo(objeto(patrones[p]), 'reales', esNumero), falsas: campo(objeto(patrones[p]), 'falsas', esNumero) }]),
    ) as FiabilidadPorPatron['porPatron'],
  }
}

export function useCobertura() {
  return useQuery({
    queryKey: ['cobertura'],
    queryFn: () =>
      apiOCopia(
        async () => normalizarCobertura(await desdeApi('/api/coverage')),
        async () => normalizarCobertura((await import('./datos/cobertura.json')).default),
        'cobertura.json',
      ),
  })
}

export function useCatalogo() {
  return useQuery({ queryKey: ['catalogo'], staleTime: Infinity, queryFn: async () => normalizarCatalogo((await import('./datos/attack-catalogo-v19.json')).default) })
}

export function useFiabilidad() {
  return useQuery({ queryKey: ['fiabilidad'], staleTime: Infinity, queryFn: async () => normalizarFiabilidad((await import('./datos/fiabilidad.json')).default) })
}
