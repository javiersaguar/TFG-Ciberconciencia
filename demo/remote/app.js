'use strict'
/**
 * Mando de la demostración. Lo lleva en la mano quien presenta: qué se ve en la pantalla, qué viene después y un botón
 * grande para pasar de hito. Solo mueve la presentación de resultados ya calculados, no actúa sobre ninguna red.
 * Los textos de los casos entran siempre como texto, nunca como HTML.
 */

const $ = (id) => document.getElementById(id)
const CONSULTA_MS = 800
/** Tras cada paso, los botones descansan un instante: un doble toque no salta dos hitos ni elige una opción recién salida. */
const REPOSO_MS = 250

// La clave llega en el fragmento del enlace: se guarda en la pestaña y desaparece de la barra de direcciones.
if (location.hash) {
  sessionStorage.setItem('d2', location.hash.slice(1))
  history.replaceState(null, '', location.pathname)
}
const clave = sessionStorage.getItem('d2')

let estado = null
let conectado = false
let ordenando = false
let consultando = false

/* ---------- Piezas ---------- */

function el(etiqueta, atributos = {}, ...hijos) {
  const nodo = document.createElement(etiqueta)
  for (const [nombre, valor] of Object.entries(atributos)) nodo.setAttribute(nombre, valor)
  nodo.append(...hijos.filter(Boolean))
  return nodo
}

function icono(nombre) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  const uso = document.createElementNS('http://www.w3.org/2000/svg', 'use')
  uso.setAttribute('href', `#i-${nombre}`)
  svg.setAttribute('aria-hidden', 'true')
  svg.append(uso)
  return svg
}

/* ---------- Textos ---------- */

const ESTADOS = { ready: 'Preparado', playing: 'En curso', paused: 'En curso', finished: 'Finalizado' }
const sinTildes = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const esFicticio = (c) => /ficci|ficticio/i.test(c.source)
/** «DMEVALS · D1 verificado · 1a2b3c4d» sin la huella, que a quien presenta no le dice nada. */
const procedencia = (c) => c.source.split(' · ').slice(0, 2).join(' · ')
const equipos = (hosts) => hosts.replaceAll(' · ', ', ')
const nombreDe = (id) => estado.catalog.find((c) => c.id === id).title

function marca(h) {
  const que = /^P\d$/.test(h.tag) ? `Detección ${h.tag}` : h.tag.replace(' · ', ': ')
  return h.time ? `${que}, ${h.time} UTC` : que
}

function detalle(h) {
  const f = h.finding
  if (!f) return h.detail.replaceAll(' · ', '. ')
  const evidencias = f.evidence_count === 1 ? '1 evidencia' : `${f.evidence_count} evidencias`
  const prioridad = f.score_before_review.toLocaleString('es-ES', { minimumFractionDigits: 4, maximumFractionDigits: 4 })
  return `${evidencias}, confianza ${f.confidence} de 100 y prioridad ${prioridad}.`
}

/* ---------- Presentar ---------- */

function ficha(h) {
  if (!h) return el('div', { class: 'hito' }, el('p', { class: 'nombre vacio' }, 'La pantalla espera el primer hito'))
  return el(
    'div',
    { class: 'hito' },
    el('p', { class: 'nombre' }, h.title),
    h.hosts && el('p', { class: 'equipos' }, equipos(h.hosts)),
    el('p', {}, detalle(h)),
    el('p', { class: 'marca' }, marca(h)),
  )
}

function pintarCaso(s, manda) {
  const llegados = s.steps.length
  $('title').textContent = s.title
  $('source').textContent = manda ? `${s.id}, ${procedencia(s)}` : procedencia(s)
  $('progress').textContent = `Hito ${llegados} de ${s.total}`
  $('status').textContent = ESTADOS[s.status]

  const tramos = $('segments')
  if (tramos.children.length !== s.total) tramos.replaceChildren(...Array.from({ length: s.total }, () => el('i')))
  ;[...tramos.children].forEach((tramo, i) => tramo.classList.toggle('done', i < llegados))

  // Solo se rehace al cambiar de hito: así la entrada se anima una vez y no con cada ajuste del mando.
  const momento = [s.run, llegados, s.title].join('/')
  if ($('now').dataset.momento === momento) return
  $('now').dataset.momento = momento
  $('now').replaceChildren(ficha(s.steps.at(-1)))
  const contados = s.steps.slice(0, -1).reverse()
  $('told').hidden = !contados.length
  $('events').replaceChildren(
    ...contados.map((h) =>
      el('li', {}, el('strong', {}, h.title), el('span', {}, [equipos(h.hosts), h.time].filter(Boolean).join(', ')), el('p', {}, detalle(h))),
    ),
  )
}

function pintarControles(s) {
  const opciones = s.steps.at(-1)?.options
  const fin = s.status === 'finished'
  const deLaCola = fin ? s.queue[0] : undefined

  const [que, nombre, nota] = opciones
    ? ['Decisión', 'Elige una opción', '']
    : deLaCola
      ? ['Siguiente caso', nombreDe(deLaCola), deLaCola]
      : fin
        ? ['Después', 'Fin del caso', '']
        : ['Después', s.next.title, equipos(s.next.hosts)]
  const [etiqueta, titulo, apunte] = $('after').children
  etiqueta.textContent = que
  titulo.textContent = nombre
  apunte.textContent = nota

  $('choices').hidden = !opciones
  $('choices').replaceChildren(...(opciones ?? []).map((texto, i) => el('button', { type: 'button', 'data-answer': i }, texto)))

  const avanzar = $('forward')
  avanzar.hidden = Boolean(opciones)
  avanzar.dataset.op = deLaCola ? 'dequeue' : 'next'
  avanzar.disabled = fin && !deLaCola
  avanzar.firstElementChild.textContent = deLaCola ? 'Abrir caso' : s.status === 'ready' ? 'Empezar' : 'Siguiente'
  document.querySelector('[data-op="back"]').disabled = document.querySelector('[data-op="reset"]').disabled = !s.steps.length

  const solo = s.status === 'playing'
  const reproducir = $('play')
  reproducir.hidden = !s.speed || Boolean(opciones) || fin
  reproducir.dataset.op = solo ? 'pause' : 'play'
  reproducir.setAttribute('aria-label', solo ? 'Pausar el avance automático' : 'Avanzar solo')
  reproducir.replaceChildren(icono(solo ? 'pausar' : 'reproducir'))

  $('app').dataset.fin = fin
  $('speed').value = s.speed
  $('blind').checked = s.blind
  $('masked').hidden = !s.blind || fin
}

/* ---------- Casos ---------- */

const FILTROS = { todos: () => true, datos: (c) => !esFicticio(c), ficticios: esFicticio }

function pintarFiltros(casos) {
  const tipos = [...new Set(casos.map((c) => c.group))].map((g) => el('option', { value: g }, g))
  $('filters').replaceChildren(
    el('option', { value: 'todos' }, 'Todos'),
    el('option', { value: 'datos' }, 'Solo con datos'),
    el('option', { value: 'ficticios' }, 'Solo ficticios'),
    el('optgroup', { label: 'Por tipo' }, ...tipos),
  )
}

function pintarCasos() {
  const busca = sinTildes($('search').value.trim())
  const filtro = $('filters').value
  const pasa = FILTROS[filtro] ?? ((c) => c.group === filtro)
  const casos = estado.catalog.filter((c) => pasa(c) && sinTildes([c.title, c.id, c.source, c.group, c.keywords].join(' ')).includes(busca))
  const grupos = [...new Set(casos.map((c) => c.group))].map((g) => {
    const suyos = casos.filter((c) => c.group === g).sort((a, b) => a.id.localeCompare(b.id))
    // La procedencia se dice una vez por grupo; si varía dentro de él, en cada caso.
    const comun = new Set(estado.catalog.filter((c) => c.group === g).map(procedencia)).size === 1
    return el(
      'section',
      {},
      el('div', { class: 'rotulo' }, el('h2', {}, g), comun && el('p', {}, procedencia(suyos[0]))),
      el('ul', { class: 'lista' }, ...suyos.map((c) => fila(c, comun))),
    )
  })
  $('list').replaceChildren(...(grupos.length ? grupos : [el('p', { class: 'vacio' }, 'Ningún caso coincide. Prueba con otra palabra o quita el filtro.')]))
  marcarCasos()
}

function fila(c, comun) {
  return el(
    'li',
    { class: 'case', 'data-caso': c.id, 'data-nota': [c.id, `${c.total} hitos`, !comun && procedencia(c).split(' · ').at(-1)].filter(Boolean).join(', ') },
    el('button', { type: 'button', 'data-select': c.id }, el('strong', {}, c.title), el('span')),
    el('button', { type: 'button', 'data-add': c.id, 'aria-label': `Añadir ${c.id} a la cola` }, icono('anadir')),
  )
}

/** Lo que cambia en la lista sin rehacerla, para no perder el foco: cuál está en pantalla y cuáles esperan en la cola. */
function marcarCasos() {
  for (const li of $('list').querySelectorAll('.case')) {
    const { caso, nota } = li.dataset
    const enPantalla = caso === estado.id
    li.firstElementChild.setAttribute('aria-current', enPantalla)
    li.querySelector('span').textContent = nota + (enPantalla ? ', en pantalla' : estado.queue.includes(caso) ? ', en la cola' : '')
  }
}

function pintarCola(s) {
  $('playlist').hidden = !s.queue.length
  $('queue').replaceChildren(
    ...s.queue.map((id, i) =>
      el('li', {}, el('span', {}, nombreDe(id)), el('button', { type: 'button', 'data-remove': i, 'aria-label': `Quitar ${nombreDe(id)} de la cola` }, icono('quitar'))),
    ),
  )
  $('past').hidden = !s.history.length
  $('history').replaceChildren(
    ...s.history.map(([id, run]) => el('li', {}, el('button', { type: 'button', 'data-select': id }, el('strong', {}, nombreDe(id)), el('span', {}, `Sesión ${run}`)))),
  )
}

/* ---------- Sesión ---------- */

function ver(vista) {
  if ($('app').dataset.tab !== vista) window.scrollTo(0, 0)
  $('app').dataset.tab = vista
  document.querySelectorAll('#tabs button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.tab === vista))
}

function pintar(s) {
  const antes = estado
  const manda = Boolean(s.catalog)
  estado = s
  $('run').textContent = s.run
  pintarCaso(s, manda)
  if (manda) {
    pintarControles(s)
    if (!antes) {
      pintarFiltros(s.catalog)
      pintarCasos()
      $('unavailable').hidden = !s.missing.length
      $('reason').replaceChildren(...s.missing.map((m) => el('li', {}, m.replace(' · ', ': '))))
    }
    if (String([antes?.queue, antes?.history]) !== String([s.queue, s.history]) || !antes) pintarCola(s)
    $('loadNext').disabled = s.status === 'playing'
    marcarCasos()
  }
  if (antes) return
  $('role').textContent = manda ? 'Mando' : 'Pantalla del SOC'
  $('app').classList.toggle('viewer', !manda)
  $('auth').hidden = true
  $('app').hidden = false
  ver('deck')
}

function conexion(hay) {
  if (hay === conectado) return
  conectado = hay
  $('connection').firstElementChild.textContent = hay ? 'Conectado' : 'Sin conexión'
  if (estado) $('run').textContent = hay ? estado.run : 'Reintentando'
  $('app').classList.toggle('offline', !hay)
  $('library').inert = $('deck').inert = !hay
}

function avisar(texto) {
  const aviso = $('notice')
  aviso.textContent = texto
  aviso.dataset.visible = 'true'
  clearTimeout(avisar.reloj)
  avisar.reloj = setTimeout(() => (aviso.dataset.visible = 'false'), 3200)
}

function sinEnlace() {
  clearInterval(reloj)
  const [titulo, texto] = clave
    ? ['Este enlace ha caducado', 'Escanea de nuevo el código en el equipo que presenta.']
    : ['Vincula este dispositivo', 'Escanea el código del equipo que presenta o abre su enlace completo.']
  $('auth').querySelector('h1').textContent = titulo
  $('auth').querySelector('p').textContent = texto
  $('auth').hidden = false
  $('app').hidden = true
}

const pedir = (ruta, opciones) =>
  fetch(ruta, { ...opciones, headers: { Authorization: `Bearer ${clave}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(4500) })

async function consultar() {
  if (ordenando || consultando || document.hidden) return
  consultando = true
  try {
    const respuesta = await pedir('/state')
    if (respuesta.status === 403) return sinEnlace()
    if (!respuesta.ok) throw new Error('estado')
    const s = await respuesta.json()
    if (ordenando) return // ha salido una orden entretanto: vale su respuesta
    conexion(true)
    if (!estado || s.revision > estado.revision) pintar(s)
  } catch {
    conexion(false)
  } finally {
    consultando = false
  }
}

const PASOS = ['next', 'back', 'answer']
const CAMBIAN_DE_CASO = ['select', 'random', 'dequeue']

async function ordenar(op, valor) {
  if (ordenando || !conectado) return
  if (CAMBIAN_DE_CASO.includes(op) && estado.status === 'playing') return avisar('Pausa el avance antes de cambiar de caso.')
  ordenando = true
  try {
    const respuesta = await pedir('/command', { method: 'POST', body: JSON.stringify({ op, value: valor, revision: estado.revision }) })
    if (respuesta.status === 403) return sinEnlace()
    if (respuesta.status === 400) return avisar(op === 'enqueue' ? 'La cola está llena: caben 12 casos.' : 'Ahora no se puede hacer eso.')
    if (!respuesta.ok && respuesta.status !== 409) throw new Error('orden')
    conexion(true)
    pintar(await respuesta.json())
    if (respuesta.status === 409) return avisar('La sesión ha cambiado desde otro mando. Mira el hito actual.')
    if (op === 'enqueue') avisar(`${nombreDe(valor)}, en la cola.`)
    if (PASOS.includes(op)) navigator.vibrate?.(12) // en la mano se nota que el paso ha llegado, sin mirar
    if (CAMBIAN_DE_CASO.includes(op)) {
      sortear(false)
      ver('deck')
    } else if (!PASOS.includes(op)) return
    $('transport').dataset.reposo = ''
    setTimeout(() => delete $('transport').dataset.reposo, REPOSO_MS)
  } catch {
    conexion(false)
  } finally {
    ordenando = false
  }
}

/* ---------- Entradas ---------- */

function sortear(abierto) {
  $('lottery').hidden = !abierto
  $('draw').setAttribute('aria-expanded', abierto)
  if (abierto) $('seed').value = Math.floor(Math.random() * 1_000_000)
}

document.addEventListener('click', (e) => {
  const boton = e.target.closest('button')
  if (!boton || !estado?.catalog || boton.closest('[data-reposo]')) return
  const { tab, select, add, remove, answer, op } = boton.dataset
  if (tab) ver(tab)
  else if (select && select === estado.id && boton.closest('#list')) ver('deck')
  else if (select) ordenar('select', select)
  else if (add) ordenar('enqueue', add)
  else if (remove) ordenar('remove', Number(remove))
  else if (answer) ordenar('answer', Number(answer))
  else if (boton.id === 'draw') sortear($('lottery').hidden)
  else if (op) ordenar(op)
})

// Las mismas teclas que manda un pasador de diapositivas.
const TECLAS = { ArrowRight: 'next', PageDown: 'next', ArrowLeft: 'back', PageUp: 'back' }
document.addEventListener('keydown', (e) => {
  const op = TECLAS[e.key]
  if (!op || e.repeat || e.altKey || e.ctrlKey || e.metaKey || !estado?.catalog || e.target.closest('input, select')) return
  e.preventDefault()
  const boton = $('transport').querySelector(`[data-op="${op}"]`)
  if (boton && !boton.hidden && !boton.disabled && !boton.closest('[data-reposo]')) ordenar(op)
})

$('search').addEventListener('input', pintarCasos)
$('filters').addEventListener('change', pintarCasos)
/** Si la orden no llega a salir, el control vuelve a enseñar lo que hay. */
async function ajustar(op, valor) {
  await ordenar(op, valor)
  pintarControles(estado)
}
$('speed').addEventListener('change', (e) => ajustar('speed', Number(e.target.value)))
$('blind').addEventListener('change', (e) => ajustar('blind', e.target.checked))
$('lottery').addEventListener('submit', (e) => {
  e.preventDefault()
  ordenar('random', Number($('seed').value))
})
// Al desbloquear el móvil, el hito tiene que ser el de ahora, no el de cuando se apagó.
document.addEventListener('visibilitychange', consultar)

const reloj = setInterval(consultar, CONSULTA_MS)
if (clave) consultar()
else sinEnlace()
