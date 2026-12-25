/** Los grupos, los informes y los indicadores reales, leídos de la copia. */
import { normalizarAmenazas } from '@/api/amenazas'
import { normalizarCatalogo, normalizarCobertura } from '@/api/cobertura'
import crudo from '@/api/datos/amenazas.json'
import crudoCatalogo from '@/api/datos/attack-catalogo-v19.json'
import crudoCobertura from '@/api/datos/cobertura.json'
import { usoDe } from '@/dominio/amenazas'

export const AMENAZAS = normalizarAmenazas(crudo)
export const CATALOGO = normalizarCatalogo(crudoCatalogo)
export const COBERTURA = normalizarCobertura(crudoCobertura)
export const USO = usoDe(AMENAZAS.grupos)
export const grupoDe = (id: string) => AMENAZAS.grupos.find((g) => g.id === id)!
