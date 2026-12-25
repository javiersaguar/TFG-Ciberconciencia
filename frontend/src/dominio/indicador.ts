/**
 * Un valor sospechoso, tal como se copia de un aviso. Las direcciones suelen venir desactivadas (`hxxps://malo[.]com`)
 * para que nadie las abra sin querer: aquí se aceptan así y se enseñan así.
 *
 *   limpiar(' hxxps://malo[.]com/a ')   // 'https://malo.com/a'
 *   tipoDe('1.2.3.4')                   // 'direccion'
 *   desactivar('https://malo.com/a')    // 'hxxps://malo[.]com/a'
 */
export type TipoValor = 'direccion' | 'dominio' | 'url' | 'hash'

export function limpiar(texto: string): string {
  return texto
    .trim()
    .replace(/^["'<]+|["'>]+$/g, '')
    .replace(/[[({](?:\.|dot|punto)[\])}]/gi, '.')
    .replace(/\[(:|:\/\/)\]/g, '$1')
    .replace(/^h(?:xx|\*\*|tt)p(s?):\/\//i, 'http$1://')
}

const BYTE = '(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)'
const DIRECCION = new RegExp(`^${BYTE}(?:\\.${BYTE}){3}(?::\\d{1,5})?$`)
const DOMINIO = /^(?=.{4,253}$)(?:[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/i
/** El nombre de un fichero tiene la misma forma que un dominio. */
const FICHERO = /\.(?:exe|dll|sys|ps1|bat|cmd|vbs|js|lnk|scr|msi|docx?|xlsx?|pdf|txt|log|dat|tmp|json|dmp)$/i
/** MD5, SHA-1 o SHA-256. */
const HASH = /^(?:[0-9a-f]{32}|[0-9a-f]{40}|[0-9a-f]{64})$/i

/** De un valor ya limpio. `undefined`: no se parece a nada que se pueda comprobar. */
export function tipoDe(valor: string): TipoValor | undefined {
  if (HASH.test(valor)) return 'hash'
  if (DIRECCION.test(valor)) return 'direccion'
  if (/^https?:\/\/[^\s/]+\S*$/i.test(valor)) return 'url'
  if (DOMINIO.test(valor) && !FICHERO.test(valor)) return 'dominio'
  return undefined
}

/** El servidor de una URL, sin puerto. */
const servidor = (url: string) => /^https?:\/\/(?:[^/@]*@)?([^/:?#]+)/i.exec(url)?.[1] ?? ''

/** Lo que también merece la pena mirar si no está el valor entero: de una URL, su servidor; de una dirección con puerto, sin él. */
export function parteDe(valor: string): string | undefined {
  const tipo = tipoDe(valor)
  if (tipo === 'url') return servidor(valor) || undefined
  return tipo === 'direccion' && valor.includes(':') ? valor.split(':')[0] : undefined
}

/** Las que solo existen dentro de una red (RFC 1918, bucle local, enlace local y las reservadas a operadores). */
export function esPrivada(valor: string): boolean {
  const tipo = tipoDe(valor)
  const direccion = tipo === 'url' ? servidor(valor) : tipo === 'direccion' ? valor.split(':')[0] : ''
  if (tipoDe(direccion) !== 'direccion') return false
  const [a, b] = direccion.split('.').map(Number)
  return a === 10 || a === 127 || a === 0 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127)
}

/** Para enseñarlo sin que se pueda abrir por error. Un hash no se puede abrir: se queda igual. */
export function desactivar(valor: string): string {
  if (HASH.test(valor)) return valor
  const [, esquema = '', resto] = /^(https?:\/\/)?(.*)$/is.exec(valor)!
  const fin = resto.search(/[/?#]/)
  const [sitio, camino] = fin < 0 ? [resto, ''] : [resto.slice(0, fin), resto.slice(fin)]
  return `${esquema.replace(/^http/i, 'hxxp')}${sitio.replaceAll('.', '[.]')}${camino}`
}
