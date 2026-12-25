/** Los programas de ATT&CK que tienen indicadores y los grupos que los usan. */
import { gruposQueUsan, type Amenazas, type GrupoAtaque, type Programa } from '@/dominio/amenazas'

/** Los grupos que usan un programa, primero los que más técnicas tienen documentadas. */
export const masConocidos = (programa: string, grupos: readonly GrupoAtaque[]) => gruposQueUsan(programa, grupos).toSorted((a, b) => b.tecnicas.size - a.tecnicas.size || a.nombre.localeCompare(b.nombre))

export interface ProgramaConGrupos extends Programa {
  grupos: readonly GrupoAtaque[]
}

/** Los que más indicadores tienen. */
export function programasConIndicadores({ programas, grupos }: Amenazas, cuantos: number): ProgramaConGrupos[] {
  return programas
    .filter((p) => p.indicadores > 0)
    .toSorted((a, b) => b.indicadores - a.indicadores || a.nombre.localeCompare(b.nombre))
    .slice(0, cuantos)
    .map((p) => ({ ...p, grupos: masConocidos(p.id, grupos) }))
}
