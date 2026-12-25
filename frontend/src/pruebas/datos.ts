/// <reference types="node" />
/** Las copias de `src/api/datos/`, leídas del disco: para comprobar que cumplen el contrato y que cuadran entre sí. */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { parsearJsonl } from '@/api/copia'

export const leerCopia = (nombre: string) => readFileSync(resolve(process.cwd(), 'src/api/datos', nombre), 'utf8')
export const filasDe = (nombre: string) => parsearJsonl(leerCopia(nombre), nombre)
export const jsonDe = <T>(nombre: string) => JSON.parse(leerCopia(nombre)) as T
