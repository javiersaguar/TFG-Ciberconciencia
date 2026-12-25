import { cambios } from '@/componentes/tiempo/marcas'
import type { AlertaSuelta } from '@/dominio/actividad'
import { TACTICA_ES } from '@/dominio/cobertura'
import { recomendar } from '@/dominio/plan'
import { situar } from '@/dominio/razonador'
import { hora } from '@/dominio/texto'
import { ACTIVIDAD_DIA1, ACTIVIDAD_DIA2, DIA1, DIA2, EVIDENCIAS, INCIDENTES } from '@/pruebas/escenarios'

import { hechosClave } from './cola'
import { caidas, escalones } from './minutos'
import { medidasEnFrase, portada } from './portada'

const al = (e: typeof DIA1, t: number) => {
  const punto = situar(e, t)
  return portada(e, punto, recomendar(e, punto))
}

describe('la portada', () => {
  it('si tiene el controlador de dominio lo dice en pocas palabras, con los equipos debajo', () => {
    expect(al(DIA2, DIA2.fin)).toEqual({
      titulo: 'El atacante controla el dominio',
      detalle: 'Ha tomado NEWYORK, SCRANTON y UTICA, y puede llegar a NASHUA y 10.0.1.10 (sin vigilar).',
      medidas: 'Para que no avance más: aislar NEWYORK y cambiar la contraseña de kmalone.',
    })
  })
  it('si no, nombra los equipos y junta las medidas del mismo tipo', () => {
    expect(al(DIA1, DIA1.fin)).toMatchObject({ titulo: 'El atacante ha tomado NASHUA y SCRANTON', medidas: 'Para que no avance más: aislar NASHUA y SCRANTON.' })
  })
  it('antes del primer incidente no propone nada', () => {
    expect(al(DIA2, DIA2.inicio).medidas).toBeUndefined()
  })
  it('las medidas se leen como una frase', () => {
    expect(
      medidasEnFrase(DIA2, [
        { tipo: 'cuenta', valor: 'mscott' },
        { tipo: 'aislar', valor: 'UTICA' },
        { tipo: 'cuenta', valor: 'dschrute' },
        { tipo: 'parche', valor: 'CVE-2020-1472' },
      ]),
    ).toBe('aislar UTICA, cambiar las contraseñas de mscott y dschrute y corregir Zerologon')
  })
  it('el relato de entrada empieza en calma y acaba en el final de la captura', () => {
    expect(cambios(DIA2).at(-1)).toBe(DIA2.fin)
  })
})

describe('las alertas por minuto', () => {
  it('el eje usa números redondos y cubre siempre el máximo', () => {
    expect([1, 3, 7, 38, 67, 291].map((n) => escalones(n))).toEqual([[0, 1], [0, 1, 2, 3], [0, 2, 4, 6, 8], [0, 10, 20, 30, 40], [0, 20, 40, 60, 80], [0, 100, 200, 300]])
    for (let n = 1; n < 2000; n += 7) expect(escalones(n).at(-1)).toBeGreaterThanOrEqual(n)
  })
  it('marca la primera vez que cae cada equipo', () => {
    expect(caidas(DIA2).map((c) => `${hora(c.en)} ${c.como} ${c.equipo}`)).toEqual(['07:55:27 Entra en UTICA', '08:02:44 Salta a NEWYORK', '08:18:15 Salta a SCRANTON'])
    expect(caidas(DIA1).map((c) => c.equipo)).toEqual(['SCRANTON', 'NASHUA'])
  })
})

describe('la cola', () => {
  const del = (captura: string) => INCIDENTES.filter((i) => i.captura === captura)
  it('explica cada incidente con un hecho de su tipo y no repite los que comparten', () => {
    const suyos = del(DIA2.captura)
    const hechos = hechosClave(suyos, new Map(EVIDENCIAS.map((e) => [e.incidente, e])))
    expect(hechos.size).toBe(suyos.length)
    const frases = suyos.map((i) => `${hechos.get(i.id)?.frase} ${hechos.get(i.id)?.desde}`)
    expect(new Set(frases).size).toBe(frases.length)
    for (const i of suyos.filter((x) => x.patron === 'P2')) expect(hechos.get(i.id)?.tema).toBe('lateral')
  })
  it('sin pruebas no inventa nada', () => {
    expect(hechosClave(del(DIA1.captura), new Map()).size).toBe(0)
  })
})

it.each([
  ['día 1', ACTIVIDAD_DIA1],
  ['día 2', ACTIVIDAD_DIA2],
])('cada casilla de las tácticas del %s lleva a tantas alertas como dice', (_, { alertas }) => {
  // La cronología busca por palabras en estos mismos textos.
  const texto = (a: AlertaSuelta) => [a.regla, a.equipo, a.proceso, a.usuario, ...a.tecnicas, ...a.tacticas.map((t) => TACTICA_ES[t])].join(' ').toLowerCase()
  for (const equipo of new Set(alertas.map((a) => a.equipo))) {
    for (const tactica of new Set(alertas.flatMap((a) => a.tacticas))) {
      const palabras = TACTICA_ES[tactica].toLowerCase().split(' ')
      const suyas = alertas.filter((a) => a.equipo === equipo)
      expect(suyas.filter((a) => palabras.every((p) => texto(a).includes(p)))).toHaveLength(suyas.filter((a) => a.tacticas.includes(tactica)).length)
    }
  }
})
