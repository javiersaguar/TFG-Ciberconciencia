/**
 * De dónde sale lo que enseña cada página y qué conviene saber al leerlo. Se cuenta una vez, en el botón «Datos» de la
 * barra superior, y no en cada tarjeta.
 */
export interface Procedencia {
  /** `real`: medido o leído del sistema. `mixta`: real, con alguna parte inventada. `ejemplo`: inventado para la demo. */
  tipo: 'real' | 'mixta' | 'ejemplo'
  notas: readonly string[]
}

const CRITICIDAD = 'La criticidad de los activos y las vulnerabilidades del inventario son sintéticas: las capturas no las traen.'
const MITRE = '© 2026 The MITRE Corporation. This work is reproduced and distributed with the permission of The MITRE Corporation.'
const HORAS = 'Las horas son UTC, las del laboratorio en el que se grabó el ataque.'

const HELIOS: Procedencia = {
  tipo: 'ejemplo',
  notas: ['Helios es una organización inventada: su red, su ataque y sus cifras sirven para ensayar.', 'Nada de lo que se aplica aquí actúa sobre una red de verdad.'],
}

const RUTAS: Record<string, Procedencia> = {
  '/': {
    tipo: 'real',
    notas: [
      'Son capturas públicas (APT29, LSASS y COMISET) y una de un laboratorio propio, reproducidas por la plataforma. No es tráfico en directo.',
      'Todo es del ataque elegido, menos el último bloque, que suma todas las capturas.',
      'Los eventos de las pruebas de una sola técnica no se guardaron, pero sus alertas sí cuentan: no se pueden dividir unas entre otros.',
      CRITICIDAD,
      HORAS,
    ],
  },
  '/conciencia': {
    tipo: 'mixta',
    notas: ['Los equipos, las conexiones y los pasos salen de la telemetría de APT29 y de las reglas del grafo.', CRITICIDAD, 'Las medidas se prueban sobre el modelo: el portal propone y no ejecuta nada.', HORAS],
  },
  '/mapa': {
    tipo: 'ejemplo',
    notas: [
      'Las alertas, el ataque y los lugares son de Helios, una organización inventada. Las capturas reales solo traen direcciones privadas, que no están en ningún sitio del mundo.',
      'El flujo se genera en este navegador y se repite: no es tráfico en directo.',
      'Situar una dirección no dice quién ataca: puede estar en cualquier otra parte.',
      'Las alertas de verdad están en Alertas y en Cronología.',
    ],
  },
  '/incidentes': {
    tipo: 'real',
    notas: ['La prioridad la calcula el sistema. Solo se comparan entre sí los incidentes con los mismos datos disponibles.', CRITICIDAD, 'Los campos de la evidencia los escribe quien genera el registro, también el atacante: se muestran tal cual llegaron.'],
  },
  '/alertas': {
    tipo: 'real',
    notas: [
      'Cada fila junta las alertas de una misma regla en un mismo equipo. Si pasa una hora sin ninguna, empieza otra fila.',
      'La variedad cuenta las otras reglas que saltan en el mismo equipo a menos de 30 minutos; las más cercanas pesan más.',
      'En siete redes de prueba ordenó mejor que el nivel. En las primeras filas de APT29 enseña antes el ataque el nivel: está medido en Evaluación.',
      'El nivel lo pone el autor de la regla; aquí no se cambia.',
      HORAS,
    ],
  },
  '/ataque': { tipo: 'real', notas: ['Observado: está en la telemetría. Deducido: lo concluye un patrón de correlación. Hipótesis: es posible, pero no hay prueba.', 'La hora a la que se toma un equipo es la de la confirmación, no la del primer indicio.', 'Las direcciones del atacante se conocen por el plan del ejercicio de MITRE.', HORAS] },
  '/cronologia': { tipo: 'real', notas: ['Una hora marcada con † está reconstruida: el registro no la traía completa.', HORAS] },
  '/respuesta': { tipo: 'real', notas: ['Las recomendaciones salen de reglas escritas a mano, con la fase de NIST SP 800-61 y la táctica de D3FEND.', 'El portal propone y no ejecuta nada.'] },
  '/copiloto': { tipo: 'real', notas: ['Responde un motor de reglas con plantillas: cada afirmación lleva su cita.', 'Está previsto un modelo de lenguaje en el servidor que solo redacte. Hoy no está conectado.', 'No ejecuta nada.'] },
  '/attack': {
    tipo: 'real',
    notas: [
      'Vista: alguna regla que nombra la técnica ha saltado. Que haya una regla no garantiza detectar todas las formas de usarla.',
      'Las cifras de una técnica juntan las de sus variantes. Una alerta con varias variantes se cuenta una vez.',
      'De las 6927 alertas, 755 son de reglas que no nombran ninguna técnica: no salen aquí.',
      `Las técnicas y las tácticas son de MITRE ATT&CK, versión 19. ${MITRE}`,
    ],
  },
  '/inteligencia': {
    tipo: 'real',
    notas: [
      'El parecido cuenta más las técnicas que usan pocos grupos. No dice quién ha atacado: muchas las usan casi todos, y de unos grupos hay mucho más documentado que de otros.',
      'Una técnica de varias tácticas sale una sola vez en la rueda, en la primera de ellas.',
      `Los grupos, sus técnicas y sus programas son de MITRE ATT&CK, versión 19.2. ${MITRE}`,
    ],
  },
  '/informes': {
    tipo: 'real',
    notas: [
      'Son 15 informes públicos del blog de seguridad de Microsoft. Aquí solo están las técnicas que describen; el texto se lee en el original.',
      'Las técnicas las encuentran un modelo y un diccionario, sin llegar a las variantes, y a veces se equivocan. Cuánto, está medido en Evaluación.',
      'Que haya una regla no garantiza detectar todas las formas de usar una técnica.',
    ],
  },
  '/indicadores': {
    tipo: 'real',
    notas: [
      'Los indicadores son de ThreatFox, de abuse.ch. Se descargaron una vez y no se renuevan solos.',
      'Cada tipo vale los días que fijan las reglas de serie de OpenCTI: 47 una dirección o una URL, 300 un dominio y 460 el hash de un fichero.',
      'Que un valor esté en la lista es una pista, no una prueba.',
    ],
  },
  '/grafo': {
    tipo: 'real',
    notas: [
      'Cada cifra es lo que había pasado por esa pieza en el momento del ataque que se mira.',
      'Dentro de un minuto los eventos se reparten por igual: el almacén los cuenta minuto a minuto.',
      'Los registros leídos y los rechazados se apuntaron al cargar cada captura, porque el almacén solo guarda los traducidos.',
      HORAS,
    ],
  },
  '/observabilidad': {
    tipo: 'real',
    notas: [
      'Los eventos, las alertas y las capturas se cuentan en el almacén.',
      'Lo que hace la máquina lo mide Prometheus. Si está parado se ve la última medida guardada, con su fecha.',
      'Un mensaje se cuenta al escribirse en su cola, y en el almacén no se guardan los repetidos: por eso hay menos eventos guardados que traducidos.',
      HORAS,
    ],
  },
  '/evaluacion': {
    tipo: 'real',
    notas: [
      'Son los resultados publicados en el repositorio: esta página los copia y no calcula ninguno.',
      'Las pruebas usan capturas públicas que en parte ya se habían visto al escribir las reglas. Con otros ataques las cifras pueden ser peores.',
      'Si un incidente es correcto lo ha decidido el autor. Falta que lo revisen otras dos personas.',
      'Lo que no se ha medido se dice, sin poner un número.',
    ],
  },
  '/proyecto': { tipo: 'real', notas: ['El avance sale de la hoja de ruta del repositorio.'] },
}

/** Las páginas que cambian de datos reales a la simulación según el caso elegido. */
const CON_HELIOS = ['/conciencia', '/respuesta', '/copiloto']

export function procedenciaDe(pathname: string, caso: string | null): Procedencia {
  if (caso === 'helios' && CON_HELIOS.includes(pathname)) return HELIOS
  return RUTAS[pathname] ?? { tipo: 'real', notas: [] }
}
