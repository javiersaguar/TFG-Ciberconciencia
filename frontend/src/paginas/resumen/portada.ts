/** Lo que dice la portada y en qué orden se cuenta el ataque al abrirla. */
import type { Escenario } from '@/dominio/escenario'
import { nombreVulnerabilidad } from '@/dominio/pasos'
import type { Recomendacion } from '@/dominio/plan'
import type { Medida, Punto } from '@/dominio/razonador'
import { llamar, titular, tomados } from '@/dominio/situacion'
import { enumerar } from '@/dominio/texto'

export interface Portada {
  titulo: string
  /** Lo que tiene y a dónde puede llegar. */
  detalle: string
  /** Lo mínimo para pararlo, si hay algo que parar. */
  medidas?: string
}

/** `aislar NASHUA y SCRANTON y cambiar la contraseña de pbeesly`: las del mismo tipo, juntas. */
export function medidasEnFrase(e: Escenario, medidas: readonly Medida[]): string {
  const de = (tipo: Medida['tipo']) => medidas.filter((m) => m.tipo === tipo).map((m) => m.valor)
  const [equipos, cuentas, fallos] = [de('aislar'), de('cuenta'), de('parche')]
  return enumerar([
    ...(equipos.length ? [`aislar ${enumerar(equipos)}`] : []),
    ...(cuentas.length ? [`cambiar ${cuentas.length === 1 ? 'la contraseña' : 'las contraseñas'} de ${enumerar(cuentas)}`] : []),
    ...(fallos.length ? [`corregir ${enumerar(fallos.map((v) => nombreVulnerabilidad(e, v)))}`] : []),
  ])
}

export function portada(e: Escenario, punto: Punto, { actual, minimo }: Recomendacion): Portada {
  const suyos = tomados(e, punto)
  const domina = suyos.some((x) => x.papel === 'controlador')
  const { titulo, detalle } = titular(e, punto, actual)
  const alcance = actual.equipos.length ? `puede llegar a ${enumerar(actual.equipos.map((x) => llamar(e, x)))}` : 'no se conoce ninguna forma de que llegue a más equipos'
  return {
    titulo: domina ? 'El atacante controla el dominio' : titulo,
    detalle: domina ? `Ha tomado ${enumerar(suyos.map((x) => x.nombre))}, y ${alcance}.` : detalle,
    medidas: minimo.medidas.length ? `${minimo.avances.length ? 'Lo que más lo frena' : 'Para que no avance más'}: ${medidasEnFrase(e, minimo.medidas)}.` : undefined,
  }
}
