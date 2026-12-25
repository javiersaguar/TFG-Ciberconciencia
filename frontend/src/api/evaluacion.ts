/**
 * Lo que se ha medido del sistema. Es un fichero del proyecto que no cambia con los datos (`eval/portal/evaluacion.json`,
 * hecho con `python -m api.exportar_evaluacion`): va siempre con el portal.
 *
 *   const evaluacion = useEvaluacion()
 */
import { useQuery } from '@tanstack/react-query'

import { ETAPAS, type Campanas, type ConReglas, type Evaluacion, type Medida, type MetodoEnlaces, type OrdenIncidentes, type Percentiles, type Ventanas } from '@/dominio/evaluacion'
import { NIVELES } from '@/dominio/incidente'
import { PATRONES } from '@/dominio/patrones'

import { campo, esLogico, esNumero, esNumeroONulo, esTexto, esTextoONulo, esUnoDe, lista, objeto, sonTextos, type Objeto } from './contrato'

const esIntervalo = (v: unknown): v is [number, number] | null => v === null || (Array.isArray(v) && v.length === 2 && v.every(esNumero))
const medida = (o: Objeto, nombre: string): Medida => {
  const m = objeto(o[nombre])
  return { valor: campo(m, 'valor', esNumero), ic: campo(m, 'ic', esIntervalo) }
}

const esPareja = (v: unknown): v is [number, number] => esIntervalo(v) && v !== null
const esParejas = (v: unknown): v is [number, number][] => Array.isArray(v) && v.length > 0 && v.every(esPareja)
const percentiles = (o: Objeto): Percentiles => ({ p50: campo(o, 'p50', esNumero), p95: campo(o, 'p95', esNumero), p99: campo(o, 'p99', esNumero) })

const campanas = (v: unknown): Campanas => {
  const c = objeto(v)
  const n = (clave: string) => campo(c, clave, esNumero)
  return {
    campanas: n('campanas'),
    correctas: n('correctas'),
    otroPatron: n('otro_patron'),
    ruido: n('ruido'),
    precision: medida(c, 'precision'),
    maliciosas: medida(c, 'maliciosas'),
    esperados: n('esperados'),
    cubiertos: n('cubiertos'),
    cobertura: medida(c, 'cobertura'),
    alertas: n('alertas'),
    enCampanas: n('en_campanas'),
    reduccion: medida(c, 'reduccion'),
  }
}

const ventanas = (v: unknown): Ventanas => {
  const o = objeto(v)
  return { prueba: campo(o, 'prueba', esNumero), referencia: campo(o, 'referencia', esNumero), dia1: campo(o, 'dia1', esNumero), dia2: campo(o, 'dia2', esNumero) }
}

export function normalizarEvaluacion(v: unknown): Evaluacion {
  const e = objeto(v)
  const [acciones, tecnicas, grupo, prioridad, modelos] = ['acciones', 'tecnicas', 'campanas', 'prioridad', 'modelos'].map((clave) => objeto(e[clave]))
  const [comparacion, contraste, normal, porPatron] = ['comparacion', 'contraste', 'normal', 'patrones'].map((clave) => objeto(grupo[clave]))
  const alertas = objeto(prioridad.alertas)
  const [anomalias, informes, gasto] = [objeto(modelos.anomalias), objeto(modelos.informes), objeto(modelos.gasto)]
  const ritmo = objeto(e.ritmo)
  const capacidad = objeto(ritmo.capacidad)
  const dias = lista(acciones, 'dias', (d) => ({ sin: campo(d, 'sin_reglas_propias', esNumero), alertas: campo(d, 'alertas', esNumero) }))
  const cuenta = (prefijo: string) => Object.entries(contraste).reduce((n, [clave, x]) => (clave.endsWith(prefijo) && esNumero(x) ? n + x : n), 0)
  return {
    fecha: campo(e, 'fecha', esTexto),
    fuentes: campo(e, 'fuentes', sonTextos),
    acciones: {
      sinReglasPropias: dias.reduce((n, d) => n + d.sin, 0),
      alertas: dias.reduce((n, d) => n + d.alertas, 0),
      pasos: lista(acciones, 'pasos', (p) => ({
        id: campo(p, 'id', esTexto),
        dia: campo(p, 'dia', (x): x is 1 | 2 => x === 1 || x === 2),
        tecnica: campo(p, 'tecnica', esTexto),
        familia: campo(p, 'familia', esTextoONulo),
        equipo: campo(p, 'equipo', esTextoONulo),
        desde: campo(p, 'desde', esTextoONulo),
        hasta: campo(p, 'hasta', esTextoONulo),
        etapa: campo(p, 'etapa', esUnoDe(ETAPAS)),
        conAlerta: campo(p, 'con_alerta', esLogico),
        mismaTecnica: campo(p, 'misma_tecnica', esLogico),
        eventos: campo(p, 'eventos', sonTextos),
        criterio: lista(p, 'criterio', (c) => ({ campo: campo(c, 'campo', esTexto), op: campo(c, 'op', esUnoDe(['es', 'contiene'])), valor: campo(c, 'valor', esTexto) })),
        motivo: campo(p, 'motivo', esTextoONulo),
        patron: campo(p, 'patron', (x) => x === null || esUnoDe(PATRONES)(x)),
        puesto: campo(p, 'puesto', esNumeroONulo),
      })),
    },
    tecnicas: {
      capturas: campo(tecnicas, 'capturas', esNumero),
      esperadas: campo(tecnicas, 'esperadas', esNumero),
      vistas: campo(tecnicas, 'vistas', esNumero),
      cobertura: medida(tecnicas, 'cobertura'),
      porTactica: lista(tecnicas, 'por_tactica', (t) => ({ tactica: campo(t, 'tactica', esTexto), esperadas: campo(t, 'esperadas', esNumero), vistas: campo(t, 'vistas', esNumero) })),
      lsass: { vistas: campo(objeto(tecnicas.lsass), 'vistas', esNumero), total: campo(objeto(tecnicas.lsass), 'total', esNumero) },
    },
    campanas: {
      total: campanas(grupo.total),
      patrones: { P1: campanas(porPatron.P1), P2: campanas(porPatron.P2), P3: campanas(porPatron.P3) },
      comparacion: {
        capturas: campo(comparacion, 'capturas', esNumero),
        antes: campanas(comparacion.antes),
        ahora: campanas(comparacion.ahora),
        diferencia: { precision: medida(objeto(comparacion.diferencia), 'precision'), cobertura: medida(objeto(comparacion.diferencia), 'cobertura'), reduccion: medida(objeto(comparacion.diferencia), 'reduccion') },
      },
      contraste: { compatibles: cuenta('compatible'), otroPatron: cuenta('otro'), dudosos: cuenta('duda') },
      normal: { equipos: campo(normal, 'equipos', esNumero), horas: campo(normal, 'horas', esNumero), alertas: campo(normal, 'alertas', esNumero), campanas: campo(normal, 'campanas', esNumero), porHora: medida(normal, 'por_hora') },
    },
    prioridad: {
      incidentes: lista(prioridad, 'incidentes', (o) => ({
        orden: campo(o, 'orden', esUnoDe<OrdenIncidentes>(['severidad', 'confianza', 'avance', 'zenit'])),
        auc: { valor: campo(o, 'auc', esNumero), ic: campo(o, 'ic', esIntervalo) },
        entre10: campo(o, 'entre_10', esNumero),
        valores: campo(o, 'valores', esNumero),
      })),
      diferencia: medida(prioridad, 'diferencia'),
      alertas: {
        severidad: campo(alertas, 'severidad', esNumero),
        variedad: campo(alertas, 'variedad', esNumero),
        p: campo(alertas, 'p', esNumero),
        escenarios: lista(alertas, 'escenarios', (s) => ({ nombre: campo(s, 'nombre', esTexto), severidad: campo(s, 'severidad', esNumero), variedad: campo(s, 'variedad', esNumero) })),
      },
      primeras: lista(prioridad, 'primeras', (d) => ({
        dia: campo(d, 'dia', esNumero),
        filas: campo(d, 'filas', esNumero),
        pasos: campo(d, 'pasos', esNumero),
        cortes: lista(d, 'cortes', (c) => ({ filas: campo(c, 'filas', esNumero), severidad: campo(c, 'severidad', esNumero), variedad: campo(c, 'variedad', esNumero) })),
      })),
    },
    razonador: lista(e, 'razonador', (r) => ({ escenario: campo(r, 'escenario', esTexto), total: campo(r, 'total', esNumero), antes: campo(r, 'antes', esNumero), ahora: campo(r, 'ahora', esNumero), conPatronEquivocado: campo(r, 'con_patron_equivocado', esNumero) })),
    siguiente: { aciertos: campo(objeto(e.siguiente), 'aciertos', esNumero), total: campo(objeto(e.siguiente), 'total', esNumero) },
    modelos: {
      anomalias: {
        minutos: campo(anomalias, 'minutos', esNumero),
        resultados: lista(anomalias, 'resultados', (r) => ({
          clave: campo(r, 'estrategia', esTexto).split(':')[0].trim(),
          aucRoc: campo(r, 'auc_roc', esNumero),
          aucPr: campo(r, 'auc_pr', esNumero),
          positivos: campo(r, 'positivos', esNumero),
          muestras: campo(r, 'muestras', esNumero),
          entrenamiento: campo(r, 'n_entrenamiento', esNumero),
          variables: campo(r, 'n_features', esNumero),
        })),
      },
      informes: Object.fromEntries((['diccionario', 'zenit'] as const).map((s) => [s, { frase: campo(objeto(informes[s]), 'frase', esNumero), informe: campo(objeto(informes[s]), 'informe', esNumero) }])) as Evaluacion['modelos']['informes'],
      coste: {
        ventanas: ventanas(objeto(modelos.coste).ventanas),
        opciones: lista(objeto(modelos.coste), 'opciones', (o) => ({ nivel: campo(o, 'nivel', esUnoDe(NIVELES)), con: campo(o, 'con', esUnoDe<ConReglas>(['nada', 'anomalias', 'volumen'])), ...ventanas(o) })),
      },
      gasto: {
        anomalias: campo(gasto, 'anomalias_ms', esNumero),
        informe: campo(gasto, 'informe_ms', esNumero),
        frases: campo(gasto, 'frases', esNumero),
        memoriaMib: campo(gasto, 'memoria_mib', esNumero),
        entrenar: campo(gasto, 'entrenar_s', esNumero),
        enlaces: campo(gasto, 'enlaces_ms', esNumero),
      },
      enlaces: lista(modelos, 'enlaces', (m) => ({
        metodo: campo(m, 'metodo', esUnoDe<MetodoEnlaces>(['popularidad', 'knn_tecnicas', 'knn_entidades', 'fastrp', 'combinado'])),
        mrr: campo(m, 'mrr', esNumero),
        entre10: campo(m, 'entre_10', esNumero),
        auc: campo(m, 'auc', esNumero),
      })),
    },
    ritmo: {
      dias: lista(ritmo, 'dias', (d) => ({
        dia: campo(d, 'dia', esNumero),
        repeticiones: campo(d, 'repeticiones', esNumero),
        desde: campo(d, 'desde', esNumero),
        porSegundo: campo(d, 'por_segundo', esNumero),
        minutoPico: campo(d, 'minuto_pico', esNumero),
        visible: percentiles(objeto(d.visible)),
        cola: campo(d, 'cola', esParejas),
        esperas: campo(d, 'esperas', esParejas),
      })),
      capacidad: {
        normalizar: campo(capacidad, 'normalizar', esNumero),
        unDetector: campo(capacidad, 'un_detector', esNumero),
        seisDetectores: campo(capacidad, 'seis_detectores', esNumero),
        guardarEventos: campo(capacidad, 'guardar_eventos', esNumero),
      },
      consultas: lista(ritmo, 'consultas', (c) => ({ consulta: campo(c, 'consulta', esTexto), ...percentiles(c) })),
    },
  }
}

export function useEvaluacion() {
  return useQuery({ queryKey: ['evaluacion'], staleTime: Infinity, queryFn: async () => normalizarEvaluacion((await import('./datos/evaluacion.json')).default) })
}
