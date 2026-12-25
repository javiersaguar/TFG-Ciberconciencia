/**
 * Convierte las pruebas de un incidente en una historia que se puede leer: qué pasó, dónde y cuándo.
 *
 *   contar(evidencia.hechos)   // Momento[], en orden, cada uno con una frase, su orden completa y sus reglas
 *
 * Windows apunta la misma acción varias veces (Security 4688 y Sysmon 1; PowerShell 4103 y 4104) y algunas se repiten
 * decenas de veces seguidas. Los hechos del mismo equipo que cuentan lo mismo sin apenas pausa forman un solo momento.
 *
 * Las frases salen de una lista ordenada de reglas de texto, no de un modelo de lenguaje: dicen lo que muestra el
 * registro y nada más. Si ninguna encaja, la frase describe el hecho tal cual («se inicia dllhost.exe»). Los textos del
 * registro son ENTRADA HOSTIL: se pintan siempre como texto.
 */
import type { Hecho } from './incidente'

export type Tema = 'credenciales' | 'lateral' | 'permisos' | 'persistencia' | 'ejecucion' | 'exploracion' | 'ocultacion' | 'otro'

export const NOMBRE_TEMA: Record<Tema, string> = {
  credenciales: 'Credenciales',
  lateral: 'Salto entre equipos',
  permisos: 'Más permisos',
  persistencia: 'Permanencia',
  ejecucion: 'Ejecución',
  exploracion: 'Exploración',
  ocultacion: 'Ocultación',
  otro: 'Otra actividad',
}

export interface Momento {
  id: string
  equipo: string
  desde: number
  hasta: number
  frase: string
  /** Por qué importa, si hace falta explicarlo. */
  porque?: string
  tema: Tema
  /** De 0 a 100: solo sirve para enseñar primero lo importante. No es una puntuación de riesgo. */
  peso: number
  /** El hecho que mejor lo cuenta: el que tiene más datos. */
  principal: Hecho
  hechos: Hecho[]
  /** Reglas que saltaron, sin repetir. */
  reglas: string[]
}

/** A partir de este peso un momento se enseña siempre; por debajo, solo si se pide verlo todo. */
export const PESO_IMPORTANTE = 50

/** Hechos iguales con una pausa mayor que esta son momentos distintos. */
const PAUSA_MS = 60_000

/* --- Lo que se mira de cada hecho ------------------------------------------------------------------------------ */

/** `C:\Windows\System32\cmd.exe` → `cmd.exe`. */
export const nombreFichero = (ruta: string) => ruta.replace(/\//g, '\\').split('\\').pop() ?? ruta

const ENTIDADES: Record<string, string> = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&amp;': '&' }
/** Algunas capturas guardaron el texto con los signos escapados. */
export const sinEntidades = (texto: string) => texto.replace(/&(?:lt|gt|quot|amp);/g, (e) => ENTIDADES[e])

/** `DMEVALS\pbeesly` → `pbeesly`. */
export const nombreUsuario = (usuario: string) => usuario.split('\\').pop() ?? usuario

interface Pista {
  accion: Hecho['accion']
  programa: string
  padre: string
  orden: string
  sobre: string
  /** Con sus mayúsculas, para enseñarlo. */
  visible: { programa: string; padre: string; orden: string; sobre: string }
}

function pista(h: Hecho): Pista {
  const visible = {
    programa: h.proceso ? nombreFichero(h.proceso) : '',
    padre: h.padre ? nombreFichero(h.padre) : '',
    orden: h.orden ? sinEntidades(h.orden) : '',
    sobre: h.sobre ?? '',
  }
  return {
    accion: h.accion,
    programa: visible.programa.toLowerCase(),
    padre: visible.padre.toLowerCase(),
    orden: visible.orden.toLowerCase(),
    sobre: visible.sobre.toLowerCase(),
    visible,
  }
}

/* --- Las frases, de más a menos concreta -------------------------------------------------------------------------- */

interface Regla {
  si: (p: Pista) => boolean
  tema: Tema
  peso: number
  frase: string | ((p: Pista) => string)
  porque?: string
}

const orden = (patron: RegExp) => (p: Pista) => patron.test(p.orden)
const escribe = (patron: RegExp) => (p: Pista) => p.accion === 'fichero' && patron.test(p.sobre)
const registra = (patron: RegExp) => (p: Pista) => p.accion === 'registro' && patron.test(p.sobre)
const captura = (patron: RegExp, texto: string) => patron.exec(texto)?.[1] ?? ''

const EN_LSASS = 'LSASS es el proceso en el que Windows guarda las contraseñas de quien ha iniciado sesión.'
const FICHERO_BLOQUEADO = 'Permite copiar ficheros que Windows tiene bloqueados, como los de contraseñas.'
const SIN_AVISO = 'Así un programa consigue permisos de administrador sin que Windows pregunte.'

const REGLAS: readonly Regla[] = [
  // Credenciales
  { si: orden(/lsadump::lsa.*krbtgt/), tema: 'credenciales', peso: 100, frase: 'Mimikatz copia la clave krbtgt del dominio', porque: 'Con esa clave se pueden falsificar accesos a cualquier equipo del dominio.' },
  { si: orden(/lsadump::dcsync/), tema: 'credenciales', peso: 100, frase: 'Mimikatz pide al controlador de dominio una copia de las claves', porque: 'Se hace pasar por otro controlador de dominio (DCSync).' },
  { si: orden(/lsadump::zerologon/), tema: 'credenciales', peso: 100, frase: 'Mimikatz ataca al controlador de dominio con Zerologon', porque: 'La vulnerabilidad CVE-2020-1472 permite dejar en blanco la contraseña del controlador.' },
  { si: orden(/kerberos::golden/), tema: 'credenciales', peso: 100, frase: 'Mimikatz fabrica un acceso falso al dominio', porque: 'Un «golden ticket» vale para cualquier equipo hasta que se cambia dos veces la clave krbtgt.' },
  { si: orden(/processherpaderping/), tema: 'ocultacion', peso: 95, frase: 'Mimikatz se ejecuta disfrazado de otro programa', porque: 'La técnica «process herpaderping» cambia el fichero en el disco mientras se ejecuta otra cosa.' },
  { si: orden(/sekurlsa::minidump/), tema: 'credenciales', peso: 95, frase: 'Mimikatz saca contraseñas de una copia de LSASS', porque: EN_LSASS },
  { si: orden(/sekurlsa::logonpasswords/), tema: 'credenciales', peso: 95, frase: 'Mimikatz lee las contraseñas guardadas en memoria', porque: EN_LSASS },
  { si: (p) => /procdump/.test(p.orden + p.programa) && /-m[am]\b.*lsass/.test(p.orden), tema: 'credenciales', peso: 90, frase: 'ProcDump guarda en disco la memoria de LSASS', porque: EN_LSASS },
  { si: orden(/comsvcs\.dll.*minidump/), tema: 'credenciales', peso: 90, frase: 'rundll32 guarda en disco la memoria de otro proceso', porque: 'Usa comsvcs.dll, una biblioteca de Windows que se aprovecha para copiar las contraseñas de LSASS.' },
  { si: (p) => /nanodump/.test(p.orden) || (p.programa.startsWith('nanodump') && p.accion !== 'fichero'), tema: 'credenciales', peso: 90, frase: 'NanoDump copia la memoria de LSASS', porque: EN_LSASS },
  { si: orden(/xordump/), tema: 'credenciales', peso: 90, frase: 'XORDump copia la memoria de LSASS', porque: EN_LSASS },
  { si: orden(/invoke-mimikatz|mimikatz\.exe/), tema: 'credenciales', peso: 90, frase: 'Se ejecuta Mimikatz, una herramienta para robar contraseñas' },
  { si: escribe(/(lsass|dumpert).*\.dmp$/), tema: 'credenciales', peso: 85, frase: 'Queda en el disco una copia de la memoria de LSASS', porque: EN_LSASS },
  { si: orden(/reg(\.exe)?"?\s+save\s+"?hklm\\sam/), tema: 'credenciales', peso: 90, frase: 'reg.exe copia las contraseñas de las cuentas locales', porque: 'Están en la rama SAM del registro.' },
  { si: orden(/reg(\.exe)?"?\s+save\s+"?hklm\\system/), tema: 'credenciales', peso: 80, frase: 'reg.exe copia la clave que cifra las contraseñas locales', porque: 'Está en la rama SYSTEM del registro y hace falta para leer la SAM.' },
  { si: orden(/reg(\.exe)?"?\s+save\s+"?hklm\\security/), tema: 'credenciales', peso: 85, frase: 'reg.exe copia los secretos que guarda el sistema', porque: 'Incluyen contraseñas de servicios y de las últimas sesiones del dominio.' },
  { si: (p) => p.accion !== 'registro' && /ntds\.dit|ntdsutil.*ifm/.test(`${p.orden} ${p.sobre}`), tema: 'credenciales', peso: 95, frase: 'Se copia la base de datos de contraseñas del dominio', porque: 'El fichero ntds.dit guarda las claves de todas las cuentas.' },
  { si: orden(/certutil.*config\\sam/), tema: 'credenciales', peso: 90, frase: 'certutil copia las contraseñas de las cuentas locales', porque: 'Las lee de una instantánea del disco, porque el original está bloqueado.' },
  { si: escribe(/\\sam$/), tema: 'credenciales', peso: 85, frase: 'Queda en el disco una copia de las contraseñas locales' },
  { si: orden(/vssadmin.*create shadow|shadowcopy.*create|win32_shadowcopy/), tema: 'credenciales', peso: 70, frase: 'Se crea una instantánea del disco', porque: FICHERO_BLOQUEADO },
  { si: registra(/nppspy/), tema: 'credenciales', peso: 85, frase: 'Se instala NPPSpy, que captura contraseñas al iniciar sesión' },
  { si: (p) => p.programa === 'mimikatz.exe', tema: 'credenciales', peso: 90, frase: 'Se ejecuta Mimikatz, una herramienta para robar contraseñas' },
  { si: (p) => p.programa === 'rubeus.exe', tema: 'credenciales', peso: 85, frase: 'Se ejecuta Rubeus, una herramienta para robar tickets de Kerberos' },
  { si: (p) => p.accion === 'acceso' && /lsass\.exe$/.test(p.sobre) && p.programa === 'wsmprovhost.exe', tema: 'credenciales', peso: 85, frase: 'Una sesión remota abre la memoria de LSASS', porque: EN_LSASS },
  { si: (p) => p.accion === 'acceso' && /lsass\.exe$/.test(p.sobre), tema: 'credenciales', peso: 80, frase: (p) => `${p.visible.programa || 'Un programa'} abre la memoria de LSASS`, porque: EN_LSASS },

  // Ocultación
  { si: (p) => p.programa === 'svchost.exe' && p.accion === 'proceso' && /^(powershell|cmd)\.exe$/.test(p.padre), tema: 'ocultacion', peso: 85, frase: 'Un programa se hace pasar por svchost.exe', porque: 'El svchost.exe de Windows no lo inicia una consola.' },
  { si: orden(/fsutil.*deletejournal/), tema: 'ocultacion', peso: 85, frase: 'fsutil borra el diario de cambios del disco', porque: 'El diario permite saber qué ficheros se han creado y borrado.' },
  { si: orden(/fsutil.*setzerodata/), tema: 'ocultacion', peso: 80, frase: 'fsutil rellena un fichero con ceros', porque: 'Impide recuperar su contenido.' },

  // Más permisos
  { si: (p) => p.programa === 'sdclt.exe' || p.padre === 'sdclt.exe' || registra(/folder\\shell\\open\\command/)(p), tema: 'permisos', peso: 85, frase: 'Se usa sdclt para saltarse el control de cuentas', porque: SIN_AVISO },
  { si: (p) => p.padre === 'fodhelper.exe' || registra(/ms-settings\\shell\\open\\command/)(p), tema: 'permisos', peso: 85, frase: 'Se usa fodhelper para saltarse el control de cuentas', porque: SIN_AVISO },
  { si: (p) => p.programa === 'cmstp.exe', tema: 'permisos', peso: 85, frase: 'Se usa cmstp para saltarse el control de cuentas', porque: SIN_AVISO },

  // Salto entre equipos
  { si: (p) => escribe(/\\psexesvc\.exe$/)(p) || orden(/psexec(64)?\.exe/)(p), tema: 'lateral', peso: 85, frase: 'PsExec ejecuta programas desde otro equipo', porque: 'Instala un servicio temporal en el equipo de destino.' },
  { si: orden(/wmic.*\/node:.*process call create/), tema: 'lateral', peso: 80, frase: 'WMI inicia un programa de forma remota' },
  { si: orden(/invoke-command.*session/), tema: 'lateral', peso: 80, frase: 'PowerShell ejecuta órdenes en otro equipo' },
  { si: (p) => p.programa === 'wsmprovhost.exe', tema: 'lateral', peso: 75, frase: 'Se abre una sesión remota de PowerShell', porque: 'Alguien trabaja en este equipo desde otro, por WinRM.' },
  { si: (p) => /iertutil\.dll$/.test(p.sobre), tema: 'lateral', peso: 75, frase: 'Internet Explorer usa una biblioteca que no es la suya', porque: 'Una iertutil.dll en la carpeta del programa se carga en lugar de la de Windows.' },
  { si: (p) => p.accion === 'registro' && p.programa === 'services.exe' && /\\services\\[^\\]+\\imagepath$/.test(p.sobre), tema: 'lateral', peso: 75, frase: (p) => `Se instala el servicio ${captura(/\\Services\\([^\\]+)\\ImagePath$/i, p.visible.sobre)}`, porque: 'Un servicio nuevo es la forma habitual de ejecutar algo en otro equipo.' },

  // Permanencia
  { si: orden(/net1?(\.exe)?"?\s+user\s+.*\/add|net1?(\.exe)?"?\s+user\s+\/add/), tema: 'persistencia', peso: 90, frase: (p) => `Se crea la cuenta ${captura(/user\s+\/add\s+(\S+)/i, p.visible.orden) || captura(/user\s+(\S+)/i, p.visible.orden)}`, porque: 'Una cuenta propia permite volver a entrar.' },
  { si: orden(/schtasks.*\/create|^"?at(\.exe)?"?\s+\d/), tema: 'persistencia', peso: 80, frase: 'Se programa una tarea', porque: 'Una tarea programada vuelve a ejecutar el programa cuando toque o al iniciar sesión.' },
  { si: orden(/\bsc(\.exe)?"?\s+(create|config)/), tema: 'persistencia', peso: 80, frase: (p) => `Se ${/\bcreate\b/.test(p.orden) ? 'crea' : 'cambia'} el servicio ${captura(/\b(?:create|config)\s+(\S+)/i, p.visible.orden)}`, porque: 'Un servicio arranca con el equipo y con permisos del sistema.' },
  { si: (p) => /userinitmprlogonscript/.test(`${p.orden} ${p.sobre}`), tema: 'persistencia', peso: 80, frase: 'Se prepara un programa para cada inicio de sesión' },
  { si: escribe(/\\programs\\startup\\/), tema: 'persistencia', peso: 80, frase: (p) => `Se deja ${nombreFichero(p.visible.sobre)} en la carpeta de inicio`, porque: 'Windows ejecuta esa carpeta cada vez que alguien inicia sesión.' },

  // Ejecución
  { si: orden(/wmic.*\/format:"?https?:/), tema: 'ejecucion', peso: 85, frase: 'wmic descarga código de Internet y lo ejecuta' },
  { si: orden(/downloadstring|downloadfile/), tema: 'ejecucion', peso: 80, frase: 'PowerShell descarga código y lo ejecuta' },
  { si: orden(/servercertificatevalidationcallback/), tema: 'ejecucion', peso: 70, frase: 'PowerShell se conecta a un servidor sin comprobar su certificado' },
  { si: orden(/\s-e(nc|ncodedcommand)?\s+[a-z0-9+/=]{20}/), tema: 'ejecucion', peso: 75, frase: 'PowerShell ejecuta una orden codificada', porque: 'Codificarla sirve para que no se lea a simple vista.' },
  { si: (p) => p.programa === 'rundll32.exe' && p.padre === 'services.exe', tema: 'ejecucion', peso: 75, frase: (p) => `Un servicio ejecuta la biblioteca ${nombreFichero(captura(/(\S+\.dll)/i, p.visible.orden))}` },
  { si: (p) => p.programa === 'purplesharp.exe', tema: 'ejecucion', peso: 80, frase: 'Se ejecuta PurpleSharp, una herramienta que simula ataques' },
  { si: orden(/davclnt\.dll/), tema: 'ejecucion', peso: 60, frase: 'rundll32 abre un fichero de Internet por WebDAV' },
  { si: orden(/shell32\.dll.*\.cpl/), tema: 'ejecucion', peso: 60, frase: 'rundll32 abre un elemento del Panel de control' },
  { si: orden(/name="name"; value="screenshot"/), tema: 'ejecucion', peso: 65, frase: 'PowerShell deja una tarea haciendo capturas de pantalla' },
  { si: orden(/function invoke-screencapture/), tema: 'ejecucion', peso: 65, frase: 'Un script hace capturas de pantalla' },
  { si: orden(/function keystroke-check/), tema: 'ejecucion', peso: 65, frase: 'Un script busca antivirus antes de registrar el teclado' },
  { si: (p) => p.accion === 'conexion' && p.programa === 'notepad.exe', tema: 'ejecucion', peso: 75, frase: 'El Bloc de notas se conecta a la red', porque: 'No lo hace nunca por sí solo: suele llevar dentro código de otro programa.' },
  { si: (p) => p.accion === 'acceso' && /\\(notepad|calc|calculator)\.exe$/.test(p.sobre), tema: 'ejecucion', peso: 60, frase: (p) => `${p.visible.programa} abre ${nombreFichero(p.visible.sobre)} con permisos para modificarlo`, porque: 'Es el primer paso para meter código dentro de otro programa.' },
  { si: escribe(/\\procdump(64a?)?\.exe$/), tema: 'ejecucion', peso: 50, frase: 'Se guarda ProcDump en el disco', porque: 'Es una herramienta legítima que también sirve para copiar la memoria de LSASS.' },
  { si: registra(/\\runmru$/), tema: 'ejecucion', peso: 45, frase: 'Alguien escribe una orden en el cuadro Ejecutar' },

  // Exploración
  { si: orden(/function invoke-discovery/), tema: 'exploracion', peso: 65, frase: 'Un script reúne datos del equipo y del dominio' },
  { si: orden(/function primer/), tema: 'exploracion', peso: 55, frase: 'Un script comprueba si tiene permisos de administrador' },
  { si: orden(/function software/), tema: 'exploracion', peso: 55, frase: 'Un script lista los programas instalados' },
  { si: (p) => p.programa === 'sharpview.exe', tema: 'exploracion', peso: 65, frase: 'Se ejecuta SharpView, que explora el dominio' },
  { si: (p) => p.programa === 'whoami.exe', tema: 'exploracion', peso: 40, frase: 'whoami mira con qué usuario y permisos se está trabajando' },
  { si: orden(/get-process.*lsass/), tema: 'exploracion', peso: 55, frase: 'PowerShell localiza el proceso LSASS', porque: EN_LSASS },
  { si: orden(/^get-process|get-process\): "get-process"/), tema: 'exploracion', peso: 40, frase: 'PowerShell lista los programas en marcha' },
  { si: orden(/net1?(\.exe)?"?\s+(use|sessions?)|qwinsta/), tema: 'exploracion', peso: 45, frase: 'Se consultan las sesiones y conexiones abiertas' },
  { si: orden(/wmic.*process/), tema: 'exploracion', peso: 45, frase: 'wmic lista los programas en marcha' },
  { si: orden(/wmic.*useraccount/), tema: 'exploracion', peso: 45, frase: 'wmic lista las cuentas de usuario' },
  { si: orden(/reg(\.exe)?"?\s+export/), tema: 'exploracion', peso: 25, frase: 'reg.exe guarda una parte del registro en un fichero' },

  // Ruido conocido
  { si: (p) => p.programa === 'conhost.exe', tema: 'otro', peso: 10, frase: 'Windows abre la consola del programa' },
  { si: registra(/\\services\\vss\\diag/), tema: 'otro', peso: 10, frase: 'Windows anota los pasos de una instantánea del disco' },
]

/** Describe el hecho sin interpretarlo. */
function literal(p: Pista): Omit<Regla, 'si'> {
  const quien = p.visible.programa || 'Un programa'
  const sobre = p.visible.sobre ? nombreFichero(p.visible.sobre) : ''
  switch (p.accion) {
    case 'proceso':
      if (p.visible.programa) return { tema: 'otro', peso: 30, frase: `Se inicia ${p.visible.programa}${p.visible.padre ? ` desde ${p.visible.padre}` : ''}` }
      return { tema: 'otro', peso: p.orden ? 30 : 10, frase: p.orden ? 'Se inicia un programa' : 'Se inicia un programa del que no se guardó el nombre' }
    case 'acceso':
      return { tema: 'otro', peso: 40, frase: sobre ? `${quien} abre ${sobre}` : `${quien} abre otros programas` }
    case 'biblioteca':
      return { tema: 'otro', peso: 40, frase: `${quien} carga ${sobre || 'una biblioteca'}` }
    case 'registro':
      return { tema: 'otro', peso: 30, frase: `${quien} cambia el registro de Windows` }
    case 'fichero':
      return { tema: 'otro', peso: 40, frase: `${quien} escribe ${sobre || 'un fichero'}` }
    case 'script': {
      const orden = captura(/^CommandInvocation\(([\w-]+)\)/, p.visible.orden)
      if (orden) return { tema: 'ejecucion', peso: 30, frase: `PowerShell ejecuta ${orden}` }
      return { tema: 'ejecucion', peso: 50, frase: p.orden ? 'PowerShell ejecuta un script' : 'PowerShell ejecuta un script cuyo texto no se guardó' }
    }
    case 'conexion':
      return { tema: 'otro', peso: 40, frase: `${quien} se conecta a la red` }
    default:
      return { tema: 'otro', peso: 20, frase: `Actividad de ${quien}` }
  }
}

export function interpretar(h: Hecho): { frase: string; tema: Tema; peso: number; porque?: string } {
  const p = pista(h)
  const { frase, tema, peso, porque } = REGLAS.find((r) => r.si(p)) ?? literal(p)
  return { frase: typeof frase === 'string' ? frase : frase(p), tema, peso, porque }
}

/* --- De hechos a momentos ------------------------------------------------------------------------------------------ */

const datos = (h: Hecho) =>
  (h.nombreOriginal ? 4 : 0) + (h.orden ? 2 : 0) + (h.usuario?.includes('\\') ? 1 : 0) + (h.padre ? 1 : 0) + (h.hora % 1000 ? 0.5 : 0)

export function contar(hechos: readonly Hecho[]): Momento[] {
  const momentos: Momento[] = []
  const abiertos = new Map<string, Momento>()
  for (const h of [...hechos].sort((a, b) => a.hora - b.hora)) {
    const { frase, tema, peso, porque } = interpretar(h)
    const clave = `${h.equipo}|${frase}`
    const abierto = abiertos.get(clave)
    if (abierto && h.hora - abierto.hasta <= PAUSA_MS) {
      abierto.hasta = h.hora
      abierto.hechos.push(h)
      if (datos(h) > datos(abierto.principal)) abierto.principal = h
      for (const r of h.reglas) if (!abierto.reglas.includes(r)) abierto.reglas.push(r)
      continue
    }
    const nuevo: Momento = { id: h.id, equipo: h.equipo, desde: h.hora, hasta: h.hora, frase, porque, tema, peso, principal: h, hechos: [h], reglas: [...h.reglas] }
    momentos.push(nuevo)
    abiertos.set(clave, nuevo)
  }
  return momentos
}

/** Lo más importante que pasó; si hay empate, lo primero. */
export const masGrave = (momentos: readonly Momento[]) => momentos.reduce<Momento | undefined>((m, x) => (!m || x.peso > m.peso ? x : m), undefined)

/**
 * El texto de una orden de PowerShell codificada (`-enc SQBFAFgA…`), o `undefined` si no lleva ninguna. PowerShell
 * codifica en base64 sobre UTF-16; si la orden se guardó cortada, se decodifica lo que haya.
 */
export function decodificar(texto: string): string | undefined {
  const codigo = /\s-e(?:nc|ncodedcommand)?\s+([A-Za-z0-9+/=]{20,})/i.exec(texto)?.[1]
  if (!codigo) return undefined
  try {
    // Un carácter suelto al final no llega a formar un byte: solo aparece si la orden se guardó cortada.
    const entero = codigo.replace(/=+$/, '')
    const bytes = Uint8Array.from(atob(entero.length % 4 === 1 ? entero.slice(0, -1) : entero), (c) => c.charCodeAt(0))
    return new TextDecoder('utf-16le').decode(bytes.slice(0, bytes.length - (bytes.length % 2)))
  } catch {
    return undefined
  }
}
