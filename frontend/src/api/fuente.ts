/**
 * La única puerta de datos de la SPA. Hay dos fuentes:
 *
 *   - `desdeApi`: la API de lectura (FastAPI, `/api`, por el mismo origen). De momento solo la usa la lista de alertas.
 *   - `desdeSimulado`: resuelve contra `src/api/simulado` con una latencia ficticia, para que las páginas que aún no
 *     leen la API pasen por sus estados de carga igual que lo harán con red.
 *
 * Ninguna página llama a esto directamente: todas consumen los hooks de `src/api/*.ts`.
 */

/** Latencia ficticia de cada «petición» simulada. En los tests es 0 para no esperar. */
export const LATENCIA_SIMULADA_MS = import.meta.env.MODE === 'test' ? 0 : 250

/** Más que lo que espera la API a ClickHouse (5 s): así da tiempo a que conteste que no está disponible. */
const ESPERA_API_MS = 8000

/** La API no está (apagada, sin base de datos o detrás de un servidor que no la sirve). No es un error de la petición. */
export class ApiNoDisponible extends Error {
  override name = 'ApiNoDisponible'
}

export function desdeSimulado<T>(producir: () => T, latenciaMs = LATENCIA_SIMULADA_MS): Promise<T> {
  return new Promise((resolver, rechazar) => {
    setTimeout(() => {
      try {
        resolver(producir())
      } catch (error) {
        rechazar(error)
      }
    }, latenciaMs)
  })
}

/** El `detail` con el que FastAPI explica un error, si viene como texto. */
async function detalle(respuesta: Response): Promise<string | undefined> {
  try {
    const cuerpo: unknown = await respuesta.json()
    const d = typeof cuerpo === 'object' && cuerpo !== null && 'detail' in cuerpo ? cuerpo.detail : undefined
    return typeof d === 'string' ? d : undefined
  } catch {
    return undefined
  }
}

/**
 * GET de JSON. Lanza `ApiNoDisponible` si no hay API con la que hablar y un `Error` corriente si la API rechaza la
 * petición. Los parámetros sin valor no se envían.
 */
export async function desdeApi(ruta: `/api/${string}`, parametros: Record<string, string | number | undefined> = {}): Promise<unknown> {
  const consulta = new URLSearchParams()
  for (const [clave, valor] of Object.entries(parametros)) if (valor !== undefined) consulta.set(clave, String(valor))
  const url = consulta.size ? `${ruta}?${consulta}` : ruta

  let respuesta: Response
  try {
    respuesta = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(ESPERA_API_MS) })
  } catch {
    throw new ApiNoDisponible('La API no responde')
  }
  if (respuesta.status >= 500) {
    throw new ApiNoDisponible((await detalle(respuesta)) ?? `La API no responde (error ${respuesta.status})`)
  }
  if (!respuesta.ok) throw new Error((await detalle(respuesta)) ?? `La API ha rechazado la petición (error ${respuesta.status})`)
  // El portal compilado contesta a cualquier ruta con su index.html: un 200 que no es JSON significa que no hay API.
  if (!respuesta.headers.get('content-type')?.includes('json')) throw new ApiNoDisponible('Este servidor no tiene la API')
  return respuesta.json()
}
