/** Qué acciones de cada plan están hechas. Se apunta en este navegador: el portal no ejecuta ni comprueba nada. */
import { useMemo } from 'react'

import { crearAlmacen } from './almacen'

type Hechas = Readonly<Record<string, readonly string[]>>

function entender(texto: string | null): Hechas {
  try {
    const v: unknown = JSON.parse(texto ?? '{}')
    if (typeof v !== 'object' || v === null) return {}
    return Object.fromEntries(Object.entries(v).flatMap(([plan, claves]) => (Array.isArray(claves) ? [[plan, claves.filter((c) => typeof c === 'string')]] : [])))
  } catch {
    return {}
  }
}

const almacen = crearAlmacen('tfg-plan', entender)
export const olvidarHechas = almacen.olvidar

export function useHechas(plan: string) {
  const todas = almacen.useValor()
  const hechas = useMemo(() => new Set(todas[plan] ?? []), [todas, plan])
  return {
    hechas: hechas as ReadonlySet<string>,
    alternar: (clave: string) => {
      const { [plan]: suyas = [], ...resto } = almacen.actual()
      const nuevas = suyas.includes(clave) ? suyas.filter((c) => c !== clave) : [...suyas, clave]
      almacen.guardar(nuevas.length ? { ...resto, [plan]: nuevas } : resto)
    },
    vaciar: () => almacen.guardar(Object.fromEntries(Object.entries(almacen.actual()).filter(([otro]) => otro !== plan))),
  }
}
