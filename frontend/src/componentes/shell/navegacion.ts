/**
 * Las cinco secciones del portal y los apartados de cada una. Es la única lista: la usan el menú, el submenú de la
 * barra superior, las rutas, la búsqueda y el título de la página.
 *
 * Un apartado es una página con su propia ruta, así que se puede enlazar y los botones del navegador funcionan. Se
 * cambia de uno a otro con el submenú, sin salir de la sección.
 */
import { Crosshair, LayoutDashboard, LifeBuoy, ScanSearch, Workflow, type LucideIcon } from 'lucide-react'

export interface Apartado {
  ruta: string
  titulo: string
  /** Qué se hace aquí, en una frase. Sale en la búsqueda. */
  descripcion: string
  /** Un lienzo ocupa todo el alto de la ventana en vez de desplazarse. */
  lienzo?: boolean
  /** Otras palabras por las que se busca. */
  claves?: string
}

export interface Seccion {
  id: string
  titulo: string
  icono: LucideIcon
  apartados: readonly Apartado[]
}

export const SECCIONES: readonly Seccion[] = [
  {
    id: 'situacion',
    titulo: 'Situación',
    icono: LayoutDashboard,
    apartados: [
      { ruta: '/', titulo: 'Resumen', descripcion: 'Qué ha pasado, por dónde empezar y cómo se reparten las alertas.', claves: 'inicio portada situación cifras' },
      { ruta: '/conciencia', titulo: 'Red', descripcion: 'La red en 3D: cómo avanza el atacante, hasta dónde puede llegar y qué lo pararía.', lienzo: true, claves: 'conciencia situacional maqueta 3d simulador contención organización' },
      { ruta: '/mapa', titulo: 'Mundo', descripcion: 'De dónde vienen las alertas y por dónde entra y sale un ataque, en un globo o en un mapa.', lienzo: true, claves: 'mapa mundial globo geografía' },
    ],
  },
  {
    id: 'investigacion',
    titulo: 'Investigación',
    icono: ScanSearch,
    apartados: [
      { ruta: '/incidentes', titulo: 'Incidentes', descripcion: 'Las campañas detectadas, por prioridad, con lo que suma cada factor.', claves: 'campañas prioridad triaje' },
      { ruta: '/alertas', titulo: 'Alertas', descripcion: 'Las alertas de cada captura agrupadas por regla y equipo.', claves: 'reglas sigma cola' },
      { ruta: '/ataque', titulo: 'Grafo', descripcion: 'El ataque como grafo: equipos, cuentas, procesos y campañas, con lo observado, lo inferido y las hipótesis.', lienzo: true, claves: 'grafo de ataque relaciones neo4j' },
      { ruta: '/cronologia', titulo: 'Cronología', descripcion: 'Las alertas de un ataque en orden, por equipo, con las campañas encima.', claves: 'línea temporal tiempo' },
    ],
  },
  {
    id: 'respuesta',
    titulo: 'Respuesta',
    icono: LifeBuoy,
    apartados: [
      { ruta: '/respuesta', titulo: 'Plan', descripcion: 'Qué hacer ante cada incidente, por qué y a qué coste.', claves: 'asistente de respuesta recomendaciones nist d3fend' },
      { ruta: '/copiloto', titulo: 'Copiloto', descripcion: 'Preguntas sobre los datos, con una cita en cada afirmación.', lienzo: true, claves: 'chat preguntar asistente' },
    ],
  },
  {
    id: 'amenazas',
    titulo: 'Amenazas',
    icono: Crosshair,
    apartados: [
      { ruta: '/attack', titulo: 'Matriz ATT&CK', descripcion: 'Qué técnicas sabemos detectar, cuáles se han visto y qué huecos quedan.', lienzo: true, claves: 'cobertura técnicas navigator mitre' },
      { ruta: '/inteligencia', titulo: 'Actores', descripcion: 'A qué grupos conocidos se parece lo que se está viendo y qué más convendría buscar.', lienzo: true, claves: 'inteligencia de amenazas cti grupos apt atribución rueda caza hunting' },
      { ruta: '/informes', titulo: 'Informes', descripcion: 'Qué técnicas cuenta cada informe público y si aquí las detectaríamos.', claves: 'inteligencia de amenazas cti microsoft ml-2 extracción' },
      { ruta: '/indicadores', titulo: 'Indicadores', descripcion: 'Comprobar una dirección, un dominio o un hash, y cuánto valen los que hay guardados.', claves: 'inteligencia de amenazas ioc threatfox hash dominio ip feed' },
    ],
  },
  {
    id: 'plataforma',
    titulo: 'Plataforma',
    icono: Workflow,
    apartados: [
      { ruta: '/grafo', titulo: 'Flujo de datos', descripcion: 'Por dónde pasan los datos: qué hace cada pieza y qué ocurre al reproducir un ataque.', lienzo: true, claves: 'grafo del pipeline arquitectura' },
      { ruta: '/observabilidad', titulo: 'Observabilidad', descripcion: 'Si todo llega, qué se detecta, cómo de buenos son los datos y quién se conecta con quién.', claves: 'grafana prometheus métricas paneles salud calidad conexiones' },
      { ruta: '/evaluacion', titulo: 'Evaluación', descripcion: 'Lo medido en el proyecto, con sus controles.', claves: 'resultados ml precisión' },
      { ruta: '/proyecto', titulo: 'Proyecto', descripcion: 'Qué está hecho, qué queda y para cuándo, y de quién son los datos.', claves: 'fases roadmap hoja de ruta calendario licencias tfg' },
    ],
  },
]

export const APARTADOS: readonly Apartado[] = SECCIONES.flatMap((s) => s.apartados)

export interface Lugar {
  seccion: Seccion
  apartado: Apartado
}

/** La sección y el apartado de una ruta (`/attack/…` cuenta como `/attack`); `undefined` si no es ninguno. */
export function lugarDe(pathname: string): Lugar | undefined {
  for (const seccion of SECCIONES) {
    const apartado = seccion.apartados.find((a) => pathname === a.ruta || (a.ruta !== '/' && pathname.startsWith(`${a.ruta}/`)))
    if (apartado) return { seccion, apartado }
  }
  return undefined
}

/**
 * Hacia dónde se va al cambiar de página: 1 al apartado de la derecha, -1 al de la izquierda y 0 si se cambia de
 * sección. La página nueva entra desde ese lado.
 */
export function sentido(antes: string, ahora: string): -1 | 0 | 1 {
  const a = lugarDe(antes)
  const b = lugarDe(ahora)
  if (!a || !b || a.seccion !== b.seccion || a.apartado === b.apartado) return 0
  const { apartados } = a.seccion
  return apartados.indexOf(b.apartado) > apartados.indexOf(a.apartado) ? 1 : -1
}
