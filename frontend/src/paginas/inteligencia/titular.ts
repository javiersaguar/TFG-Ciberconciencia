/** Lo más importante de la rueda, en una frase, y lo que hay que saber para no leerla mal. */
import { IMITADO, puestoPorSemejanza, type Parecido, type Pista } from '@/dominio/amenazas'

export interface Frase {
  titulo: string
  detalle: string
}

export const usaDe = (n: number, vistas: number) => (vistas === 1 ? `usa ${n === 1 ? 'la única técnica vista' : 'otras técnicas'}` : `usa ${n} de las ${vistas} técnicas vistas`)

export function titularActor(orden: readonly Parecido[], elegido: Parecido | undefined, vistas: number): Frase {
  if (vistas === 0) return { titulo: 'Todavía no ha saltado ninguna técnica', detalle: 'Avanza en el tiempo para ver a quién se parece.' }
  const primero = orden[0]
  if (primero.explica === 0) return { titulo: 'Ningún grupo conocido usa lo que se ha visto', detalle: 'Avanza en el tiempo para ver a quién se parece.' }
  const p = elegido ?? primero
  const puesto = orden.indexOf(p) + 1
  if (puesto > 1) return { titulo: `${p.grupo.nombre} ${usaDe(p.comunes.length, vistas)}`, detalle: `Es el ${puesto}.º de ${orden.length} grupos en parecido.` }
  const titulo = `${p.grupo.nombre} es quien más se parece: ${usaDe(p.comunes.length, vistas)}`
  if (p.grupo.id === IMITADO) return { titulo, detalle: `La captura lo imita. Con otra medida es el ${puestoPorSemejanza(orden, IMITADO)}.º: parecerse no prueba quién ha sido.` }
  const imitado = orden.findIndex((x) => x.grupo.id === IMITADO)
  return { titulo, detalle: `La captura imita a ${orden[imitado].grupo.nombre}, que aquí es el ${imitado + 1}.º: parecerse no prueba quién ha sido.` }
}

export function titularBusqueda(pistas: readonly Pista[]): Frase {
  if (pistas.length === 0) return { titulo: 'Todavía no hay nada que buscar', detalle: 'Avanza en el tiempo hasta que salte alguna técnica.' }
  const sin = pistas.filter((p) => p.reglas === 0).length
  const detalle = 'Las usan los 10 grupos que más se parecen, y aquí no se han visto.'
  if (sin === 0) return { titulo: `Estas ${pistas.length} técnicas tienen regla y no han saltado`, detalle }
  return { titulo: sin === 1 ? `Una de estas ${pistas.length} técnicas no la busca ninguna regla` : `${sin} de estas ${pistas.length} técnicas no las busca ninguna regla`, detalle }
}
