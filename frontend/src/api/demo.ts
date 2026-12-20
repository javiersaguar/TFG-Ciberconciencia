import local from './demo-local.json'

export interface Hallazgo {
  id: string
  confidence: number
  coverage: number
  evidence_count: number
  stages: string[]
  score_before_review: number
  exclude_from_automatic_response: boolean
  factors: { name: string; origin: string; contribution: number }[]
  missing: string[]
  routes?: { asset: string; hosts: string[]; confirmed: number; total: number }[]
}

export interface Hito {
  title: string
  detail: string
  tag: string
  hosts: string
  time: string
  finding?: Hallazgo
  options?: string[]
}

export interface Sesion {
  caseId?: string
  revision: number
  run: string
  title: string
  source: string
  status: string
  total: number
  steps: Hito[]
}

export function respaldo(n: number): Sesion {
  const steps = local.steps.slice(0, n)
  return { ...local, steps, status: n === local.total ? 'finished' : n === 0 ? 'ready' : 'paused' }
}

// Consumir el fragmento antes de montar la vista. Nunca registrar la clave ni enviarla en la URL.
export function clavePantalla() {
  const { hash, pathname } = window.location
  if (hash) {
    window.history.replaceState(window.history.state, '', pathname)
    window.sessionStorage.setItem('d3-screen', hash.slice(1))
  }
  return window.sessionStorage.getItem('d3-screen')
}

export async function leerSesion(clave: string, signal: AbortSignal): Promise<Sesion> {
  const res = await fetch('/demo-state', { signal, cache: 'no-store', headers: { Authorization: 'Bearer ' + clave } })
  if (res.status === 403) throw new Error('caducada')
  if (!res.ok) throw new Error('desconectado')
  return res.json()
}
