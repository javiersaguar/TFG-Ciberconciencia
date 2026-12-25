/**
 * Qué hacer con un incidente o con todo un ataque: acciones por orden, cada una con su prueba, su coste y su fuente.
 *
 * Son reglas escritas a mano: una acción aparece si se ha visto lo que la justifica (o si el razonador deduce que corta
 * el paso) y enseña esa prueba. No decide ningún modelo de lenguaje y nada se ejecuta.
 *
 * Las fases son las de respuesta a incidentes de NIST SP 800-61 y la familia de cada defensa, la de MITRE D3FEND.
 */
import { saltoDe, type Actividad, type ConexionVista } from './actividad'
import { esControlador, type Escenario } from './escenario'
import { contar, nombreFichero, nombreUsuario, PESO_IMPORTANTE, type Momento } from './historia'
import type { Evidencia, Incidente } from './incidente'
import { nombreMedida } from './pasos'
import { impactoDe, mismoPlan, recomendar } from './plan'
import { consecuencias } from './preguntas'
import type { Medida, Punto } from './razonador'
import { enumerar, hora, miles } from './texto'

export const FASES = ['contener', 'erradicar', 'recuperar', 'prevenir', 'avisar'] as const
export type Fase = (typeof FASES)[number]

export const NOMBRE_FASE: Record<Fase, string> = {
  contener: 'Contener',
  erradicar: 'Echar al atacante',
  recuperar: 'Recuperar',
  prevenir: 'Evitar que se repita',
  avisar: 'Avisar',
}

export type Defensa = 'Isolate' | 'Evict' | 'Restore' | 'Harden' | 'Detect'

/** Lo que justifica una acción: un hecho con su hora o una deducción. */
export interface Prueba {
  texto: string
  /** `08:04:25`. */
  cuando?: string
}

export interface Accion {
  clave: string
  titulo: string
  como: string
  porque: Prueba[]
  coste?: string
  fase: Fase
  defensa: Defensa
  /** De 0 a 100. Solo ordena la lista: no es la prioridad del incidente. */
  prioridad: number
  /** La medida equivalente del razonador, que sabe qué pasos corta. */
  medida?: Medida
  /** No hace falta para cortarle el paso, pero le quita algo que ya tiene. */
  adicional?: boolean
  /** Con cualquiera de estas acciones hecha, esta sobra. */
  sobraCon?: readonly string[]
  /** El coste afecta a toda la organización: se avisa antes de abrir la acción. */
  costeGeneral?: boolean
  fuente?: { nombre: string; url: string }
}

export interface Caso {
  incidentes: readonly Incidente[]
  evidencias: ReadonlyMap<string, Evidencia>
  /** Solo si la captura tiene mapa de la red: con él se sabe qué corta cada medida. */
  red?: { escenario: Escenario; punto: Punto; actividad: Actividad }
}

const mitigacion = (id: string) => ({ nombre: `MITRE ${id}`, url: `https://attack.mitre.org/mitigations/${id}/` })
const KRBTGT = {
  nombre: 'Microsoft',
  url: 'https://learn.microsoft.com/windows-server/identity/ad-ds/manage/forest-recovery-guide/ad-forest-recovery-reset-the-krbtgt-password',
}

const MAXIMO_PRUEBAS = 3

/** Un hecho importante con las técnicas de las reglas que lo vieron. */
interface Visto {
  momento: Momento
  tecnicas: ReadonlySet<string>
}

const con =
  (...familias: string[]) =>
  (v: Visto) =>
    [...v.tecnicas].some((t) => familias.some((f) => t === f || t.startsWith(`${f}.`)))
const ordenes = (v: Visto) => v.momento.hechos.map((h) => h.orden ?? '').join('\n')

interface Regla extends Omit<Accion, 'titulo' | 'porque' | 'medida'> {
  si: (v: Visto) => boolean
  /** De todo lo que la justifica, qué se entiende mejor como prueba. */
  mejor?: RegExp
  titulo: (equipos: string) => string
}

const REGLAS: readonly Regla[] = [
  {
    clave: 'registros',
    si: con('T1070'),
    titulo: (x) => `Sacar los registros de ${x}`,
    como: 'Copiar los registros de eventos a un sitio que el atacante no controle, antes de tocar nada más: ya ha borrado parte de su rastro.',
    fase: 'contener',
    defensa: 'Detect',
    prioridad: 84,
  },
  {
    clave: 'krbtgt',
    si: (v) => /krbtgt|kerberos::golden|dcsync/i.test(ordenes(v)),
    titulo: () => 'Cambiar dos veces la clave krbtgt',
    como: 'Con esa clave se fabrican accesos falsos a todo el dominio. Se cambia dos veces porque el dominio recuerda las dos últimas, y entre un cambio y otro hay que esperar 10 horas, lo que dura un acceso por defecto.',
    coste: 'Todas las personas del dominio tendrán que volver a iniciar sesión.',
    costeGeneral: true,
    fase: 'erradicar',
    defensa: 'Evict',
    prioridad: 80,
    fuente: KRBTGT,
  },
  {
    clave: 'credenciales',
    si: (v) => v.momento.tema === 'credenciales',
    titulo: (x) => `Cambiar las contraseñas usadas en ${x}`,
    como: 'Las de todas las cuentas con sesión abierta mientras el atacante estaba dentro, también las de servicio: hay que darlas por copiadas.',
    coste: 'Esas personas y servicios tendrán que volver a iniciar sesión.',
    fase: 'erradicar',
    defensa: 'Evict',
    prioridad: 76,
    fuente: mitigacion('M1027'),
  },
  {
    clave: 'persistencia',
    si: (v) => v.momento.tema === 'persistencia',
    titulo: (x) => `Quitar lo que dejó en ${x}`,
    como: 'Borrar cada cosa que le permite volver y buscar otras parecidas antes de devolver el equipo.',
    fase: 'erradicar',
    defensa: 'Evict',
    prioridad: 70,
  },
  {
    clave: 'copias',
    si: con('T1485', 'T1486', 'T1490'),
    titulo: (x) => `Recuperar los ficheros de ${x}`,
    como: 'Desde una copia anterior al ataque, comprobada, y en un equipo limpio.',
    fase: 'recuperar',
    defensa: 'Restore',
    prioridad: 60,
    fuente: mitigacion('M1053'),
  },
  {
    clave: 'defensas',
    si: con('T1685'),
    titulo: (x) => `Comprobar las defensas de ${x}`,
    como: 'Que el antivirus y el registro de eventos sigan activos y sin exclusiones nuevas.',
    fase: 'prevenir',
    defensa: 'Harden',
    prioridad: 58,
  },
  {
    clave: 'lsass',
    si: con('T1003.001'),
    mejor: /LSASS|memoria/,
    titulo: (x) => `Proteger la memoria de contraseñas de ${x}`,
    como: 'Activar la protección de LSA y Credential Guard, para que ningún programa pueda leer las contraseñas de la memoria.',
    fase: 'prevenir',
    defensa: 'Harden',
    prioridad: 50,
    fuente: mitigacion('M1025'),
  },
  {
    clave: 'uac',
    si: con('T1548.002'),
    titulo: (x) => `Subir el control de cuentas de ${x}`,
    como: 'Poner el control de cuentas de usuario (UAC) en «Notificar siempre» y sacar a las personas del grupo de administradores del equipo.',
    fase: 'prevenir',
    defensa: 'Harden',
    prioridad: 48,
    fuente: mitigacion('M1052'),
  },
  {
    clave: 'powershell',
    si: con('T1059.001'),
    mejor: /PowerShell|script/i,
    titulo: (x) => `Limitar PowerShell en ${x}`,
    como: 'Modo de lenguaje restringido para quien no administra y registro de los bloques de script.',
    fase: 'prevenir',
    defensa: 'Harden',
    prioridad: 46,
    fuente: mitigacion('M1038'),
  },
]

/** Las más graves, y la primera de todas delante: es la que resume la acción. */
function pruebas(vistos: readonly Visto[], conEquipo = false): Prueba[] {
  const elegidas = new Map<string, Prueba>()
  for (const { momento: m } of vistos.toSorted((a, b) => b.momento.peso - a.momento.peso || a.momento.desde - b.momento.desde)) {
    const texto = conEquipo ? `${m.equipo}: ${m.frase}` : m.frase
    if (!elegidas.has(texto) && elegidas.size < MAXIMO_PRUEBAS) elegidas.set(texto, { texto, cuando: hora(m.desde) })
  }
  return [...elegidas.values()]
}

const equiposDe = (vistos: readonly Visto[]) => [...new Set(vistos.map((v) => v.momento.equipo))].sort()
const enEquipo = (vistos: readonly Visto[], equipo: string) => vistos.filter((v) => v.momento.equipo === equipo)
const conCuenta = (vistos: readonly Visto[], cuenta: string) => vistos.filter((v) => v.momento.hechos.some((h) => h.usuario && nombreUsuario(h.usuario) === cuenta))

const deReglas = (vistos: readonly Visto[]): Accion[] =>
  REGLAS.flatMap(({ si, mejor, titulo, ...resto }) => {
    const suyos = vistos.filter(si)
    if (!suyos.length) return []
    const equipos = equiposDe(suyos)
    const claros = suyos.filter((v) => mejor?.test(v.momento.frase))
    return [{ ...resto, titulo: titulo(enumerar(equipos)), porque: pruebas(claros.length ? claros : suyos, equipos.length > 1) }]
  })

const COMO_AISLAR = 'Desde el EDR o el conmutador: que solo pueda hablar con la consola de seguridad. Sin apagarlo, para no perder lo que hay en la memoria.'
const COMO_CUENTA = 'Contraseña nueva y cierre de todas sus sesiones abiertas.'
const COSTE_CUENTA = 'Pierde el acceso hasta que la cambie.'

/** Con mapa de la red, lo que corta el paso lo decide el razonador. */
function contenerConMapa(incidentes: readonly Incidente[], { escenario: e, punto, actividad }: NonNullable<Caso['red']>, vistos: readonly Visto[]): Accion[] {
  const { actual, minimo, completo } = recomendar(e, punto)
  const deMas = (completo?.medidas ?? []).filter((m) => !minimo.medidas.some((x) => mismoPlan([x], [m])))
  const medidas = [...minimo.medidas, ...deMas].map((m, n): Accion => {
    const adicional = n >= minimo.medidas.length
    const suyas = pruebas(m.tipo === 'aislar' ? enEquipo(vistos, m.valor) : conCuenta(vistos, m.valor))
    const impacto = impactoDe(e, punto, [m])
    return {
      clave: `${m.tipo}-${m.valor}`,
      titulo: nombreMedida(e, m),
      como: m.tipo === 'aislar' ? COMO_AISLAR : COMO_CUENTA,
      porque: suyas.length ? suyas : [{ texto: m.tipo === 'aislar' ? 'El atacante ya puede ejecutar programas en este equipo' : 'El atacante tiene su contraseña o puede copiarla' }],
      coste: m.tipo === 'aislar' ? consecuencias(e, impacto)[0] : COSTE_CUENTA,
      costeGeneral: impacto.sinInicioDeSesion,
      fase: 'contener',
      defensa: m.tipo === 'aislar' ? 'Isolate' : 'Evict',
      prioridad: (adicional ? 30 : 98) - n,
      medida: m,
      adicional,
    }
  })

  const suyos = new Set(incidentes.flatMap((i) => i.equipos))
  const fuera = e.equipos
    .filter((x) => x.atacante)
    .flatMap((a): Accion[] => {
      const contactos = e.conexiones.filter((c) => c.destino === a.nombre && c.desde <= punto.momento && suyos.has(c.origen))
      if (!contactos.length) return []
      const eventos = contactos.reduce((n, c) => n + c.eventos, 0)
      const puertos = [...new Set(contactos.map((c) => String(c.puerto)))]
      const quien = enumerar([...new Set(contactos.map((c) => c.origen))])
      return [
        {
          clave: `fuera-${a.nombre}`,
          titulo: `Bloquear ${a.nombre} en el cortafuegos`,
          como: 'Corta las órdenes que recibe el atacante y lo que pueda sacar. Antes conviene mirar si algún otro equipo habla con esa dirección.',
          porque: [{ texto: `${quien} ${new Set(contactos.map((c) => c.origen)).size === 1 ? 'le ha hecho' : 'le han hecho'} ${eventos === 1 ? 'una conexión' : `${miles(eventos)} conexiones`} (${puertos.length === 1 ? 'puerto' : 'puertos'} ${enumerar(puertos)})`, cuando: hora(Math.min(...contactos.map((c) => c.desde))) }],
          fase: 'contener',
          defensa: 'Isolate',
          prioridad: 91,
          fuente: mitigacion('M1037'),
        },
      ]
    })

  const sinVigilar = actual.equipos.filter((x) => e.equipos.some((y) => y.nombre === x && y.interno && !y.vigilado) && !actividad.alertas.some((a) => a.equipo === x))
  const vigilar = sinVigilar.map(
    (x): Accion => ({
      clave: `vigilar-${x}`,
      titulo: `Recoger los registros de ${x}`,
      como: 'Está en la red y no envía nada: si el atacante llega a él, nadie lo verá.',
      porque: [{ texto: 'El atacante puede llegar a él con lo que ya tiene' }],
      fase: 'prevenir',
      defensa: 'Detect',
      prioridad: 56,
    }),
  )
  return [...medidas, ...fuera, ...vigilar]
}

/** Las cuentas de equipo acaban en `$`; las del sistema no son de nadie. */
const esPersona = (usuario: string) => !usuario.endsWith('$') && !/^(system|local service|network service|anonymous logon|(dwm|umfd)-\d+)$/i.test(nombreUsuario(usuario))

/** Sin mapa, se contiene donde ha pasado: los equipos del incidente y las cuentas con las que se saltó. */
function contenerSinMapa(incidentes: readonly Incidente[], vistos: readonly Visto[]): Accion[] {
  const equipos = [...new Set(incidentes.flatMap((i) => i.equipos))]
  const aislar = equipos.map((x, n): Accion => {
    const suyas = pruebas(enEquipo(vistos, x))
    return {
      clave: `aislar-${x}`,
      titulo: `Aislar ${x}`,
      como: COMO_AISLAR,
      porque: suyas.length ? suyas : [{ texto: 'De este equipo salió el salto al otro' }],
      coste: `${x} deja de dar servicio mientras dure la investigación.`,
      fase: 'contener',
      defensa: 'Isolate',
      prioridad: 97 - n,
    }
  })
  const alLlegar = incidentes.filter((i) => i.patron === 'P2').flatMap((i) => enEquipo(vistos, i.equipos[1]))
  const cuentas = [...new Set(alLlegar.flatMap((v) => v.momento.hechos.flatMap((h) => (h.usuario && esPersona(h.usuario) ? [nombreUsuario(h.usuario)] : []))))]
  return [
    ...aislar,
    ...cuentas.map(
      (u): Accion => ({
        clave: `cuenta-${u}`,
        titulo: `Cambiar la contraseña de ${u}`,
        como: COMO_CUENTA,
        porque: pruebas(conCuenta(alLlegar, u)),
        coste: COSTE_CUENTA,
        fase: 'contener',
        defensa: 'Evict',
        prioridad: 82,
      }),
    ),
  ]
}

const SERVICIOS: readonly { clave: string; puertos: readonly number[]; nombre: string; programa: RegExp; como: string; prioridad: number; mitiga: string }[] = [
  {
    clave: 'winrm',
    puertos: [5985, 5986],
    nombre: 'WinRM',
    programa: /^wsmprovhost\.exe$/i,
    como: 'Una regla en el cortafuegos del equipo de destino: que solo acepte WinRM desde los equipos que administran.',
    prioridad: 90,
    mitiga: 'M1030',
  },
  {
    clave: 'smb',
    puertos: [445, 135],
    nombre: 'SMB y RPC',
    programa: /^(psexesvc|wmiprvse|services)\.exe$/i,
    como: 'Cerrar los puertos 445 y 135 entre los dos equipos y quitar del destino el servicio que instala PsExec.',
    prioridad: 89,
    mitiga: 'M1037',
  },
]

/** Cerrar el camino por el que saltó: con mapa, según sus conexiones; sin él, según qué programa apareció al otro lado. */
function cortarSaltos({ incidentes, red }: Caso, vistos: readonly Visto[]): Accion[] {
  return incidentes
    .filter((i) => i.patron === 'P2' && i.equipos.length > 1)
    .flatMap((i) => {
      const [origen, destino] = i.equipos
      const suyas = red?.actividad.conexiones.filter((c) => saltoDe(c, red.escenario.incidentes)?.id === i.id) ?? []
      const alLlegar = enEquipo(vistos, destino)
      const corte = (clave: string, nombre: string, como: string, prioridad: number, mitiga: string, porque: Prueba[]): Accion => ({
        clave: `${clave}-${origen}-${destino}`,
        titulo: `Cortar ${nombre} de ${origen} a ${destino}`,
        como,
        porque,
        coste: 'Se pierde la administración remota entre esos dos equipos.',
        fase: 'contener',
        defensa: 'Isolate',
        prioridad,
        fuente: mitigacion(mitiga),
        sobraCon: [`aislar-${origen}`, `aislar-${destino}`],
      })
      const cortes = SERVICIOS.flatMap(({ clave, puertos, nombre, programa, como, prioridad, mitiga }) => {
        // Todos los equipos hablan por SMB y RPC con el controlador de dominio: cortarlo los dejaría sin iniciar sesión.
        if (clave === 'smb' && red && esControlador(red.escenario, destino)) return []
        const conexiones = suyas.filter((c) => puertos.includes(c.puerto))
        if (conexiones.length) return [corte(clave, nombre, como, prioridad, mitiga, [resumir(conexiones)])]
        const huellas = alLlegar.filter((v) => v.momento.hechos.some((h) => [h.proceso, h.padre].some((p) => p && programa.test(nombreFichero(p)))))
        return !red && huellas.length ? [corte(clave, nombre, como, prioridad, mitiga, pruebas(huellas))] : []
      })
      return cortes.length ? cortes : [corte('remoto', 'el acceso remoto', 'Cerrar entre los dos equipos los puertos de administración remota: 445, 135, 3389, 5985 y 5986.', 89, 'M1030', pruebas(alLlegar))]
    })
}

function resumir(conexiones: readonly ConexionVista[]): Prueba {
  const programas = [...new Set(conexiones.map((c) => (c.proceso ? nombreFichero(c.proceso) : 'un programa sin nombre')))]
  const ultima = conexiones.at(-1)!
  return { texto: conexiones.length === 1 ? `Una conexión de ${programas[0]}` : `${conexiones.length} conexiones de ${enumerar(programas)}, la última a las ${hora(ultima.en)}`, cuando: hora(conexiones[0].en) }
}

/** Todas las acciones, por fases y, dentro de cada una, de más a menos urgente. */
export function acciones(caso: Caso): Accion[] {
  const vistos = verImportantes(caso)
  const equipos = [...new Set(caso.incidentes.flatMap((i) => i.equipos))]
  const contencion = caso.red ? contenerConMapa(caso.incidentes, caso.red, vistos) : contenerSinMapa(caso.incidentes, vistos)
  // Con mapa, las cuentas que hay que cambiar ya van una a una.
  const porNombre = caso.red && contencion.some((a) => a.medida?.tipo === 'cuenta')
  return ordenar([
    ...contencion,
    ...cortarSaltos(caso, vistos),
    ...deReglas(vistos).filter((a) => !(porNombre && a.clave === 'credenciales')),
    {
      clave: 'avisar',
      titulo: `Avisar a quien responde de ${enumerar(equipos)}`,
      como: 'Con este plan y sus pruebas, a quien lleva los equipos y a quien decide si se corta un servicio.',
      porque: [{ texto: caso.incidentes.length === 1 ? 'Hay un incidente abierto' : `Hay ${caso.incidentes.length} incidentes abiertos` }],
      fase: 'avisar',
      defensa: 'Detect',
      prioridad: 40,
    },
  ])
}

export const ordenar = (lista: readonly Accion[]): Accion[] =>
  lista.toSorted((a, b) => FASES.indexOf(a.fase) - FASES.indexOf(b.fase) || b.prioridad - a.prioridad || a.titulo.localeCompare(b.titulo))

/** Lo importante de cada incidente, sin repetir lo que es prueba de varios. */
function verImportantes({ incidentes, evidencias }: Caso): Visto[] {
  const vistos = new Map<string, Visto>()
  for (const i of incidentes) {
    const evidencia = evidencias.get(i.id)
    if (!evidencia) continue
    const tecnicas = new Map(evidencia.reglas.map((r) => [r.id, r.tecnicas]))
    const momentos = contar(evidencia.hechos)
    const importantes = momentos.filter((m) => m.peso >= PESO_IMPORTANTE)
    // Un incidente sin ningún hecho de peso se explica con lo más grave que tenga.
    for (const m of importantes.length ? importantes : momentos.toSorted((a, b) => b.peso - a.peso).slice(0, 1)) {
      if (!vistos.has(m.principal.id)) vistos.set(m.principal.id, { momento: m, tecnicas: new Set(m.reglas.flatMap((r) => tecnicas.get(r) ?? [])) })
    }
  }
  return [...vistos.values()].sort((a, b) => a.momento.desde - b.momento.desde)
}

/** Lo que se ha visto, para enseñarlo junto al plan. */
export const observado = (caso: Caso): Momento[] => verImportantes(caso).map((v) => v.momento)

export const porFase = (lista: readonly Accion[]): { fase: Fase; acciones: Accion[] }[] =>
  FASES.map((fase) => ({ fase, acciones: lista.filter((a) => a.fase === fase) })).filter((g) => g.acciones.length > 0)
