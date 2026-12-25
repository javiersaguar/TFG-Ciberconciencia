/** Guarda el estado del Copiloto (`estado.ts`). Vive en el marco del portal, dentro del enrutador. */
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'

import { leerCaso, type IdCaso } from '@/estado/caso'

import { acotarAncho, ANCHO_PANEL, CASOS_COPILOTO, CLAVE_ABIERTO, CLAVE_ANCHO, claveDescartadas, ContextoEstadoCopiloto, guardar, leer, leerDescartadas, type PeticionCopiloto, type ValorCopiloto } from './estado'

export function ProveedorEstadoCopiloto({ children }: { children: ReactNode }) {
  const [params] = useSearchParams()
  const dePagina = leerCaso(params, CASOS_COPILOTO)
  const [abierto, setAbierto] = useState(() => leer(CLAVE_ABIERTO) === '1')
  const [ancho, setAncho] = useState(() => {
    const guardado = Number(leer(CLAVE_ANCHO))
    return Number.isFinite(guardado) && guardado > 0 ? acotarAncho(guardado) : ANCHO_PANEL.inicial
  })
  // El caso elegido en el panel deja de valer en cuanto la página cambia el suyo.
  const [elegido, setElegido] = useState<{ caso: IdCaso; con: IdCaso }>()
  const caso = elegido?.con === dePagina ? elegido.caso : dePagina
  const [peticion, setPeticion] = useState<PeticionCopiloto | null>(null)
  const [cuentas, setCuentas] = useState<Partial<Record<IdCaso, number>>>({})
  const [descartadas, setDescartadas] = useState<Partial<Record<IdCaso, string[]>>>(() => Object.fromEntries(CASOS_COPILOTO.map((c) => [c, leerDescartadas(c)])))
  const refBoton = useRef<HTMLButtonElement | null>(null)
  const contador = useRef(0)

  const fijarAbierto = useCallback((v: boolean) => {
    // Al cerrar, el foco vuelve al botón que lo abre, pero solo si estaba dentro del panel: a quien seguía en la página no se le mueve.
    const dentro = !v && Boolean(document.activeElement?.closest('[aria-label="Copiloto"]'))
    setAbierto(v)
    guardar(CLAVE_ABIERTO, v ? '1' : '0')
    if (dentro) requestAnimationFrame(() => refBoton.current?.focus())
  }, [])
  const fijarCaso = useCallback((nuevo: IdCaso) => setElegido({ caso: nuevo, con: dePagina }), [dePagina])
  const abrir = useCallback<ValorCopiloto['abrir']>(
    ({ pregunta, seleccion, caso: pedido, enviar = true } = {}) => {
      if (pedido) fijarCaso(pedido)
      if (pregunta) setPeticion({ id: ++contador.current, pregunta, enviar, seleccion })
      fijarAbierto(true)
    },
    [fijarAbierto, fijarCaso],
  )
  const cerrar = useCallback(() => fijarAbierto(false), [fijarAbierto])
  const alternar = useCallback(() => fijarAbierto(!abierto), [abierto, fijarAbierto])
  const fijarAncho = useCallback((px: number) => {
    const valor = acotarAncho(px)
    setAncho(valor)
    guardar(CLAVE_ANCHO, String(valor))
  }, [])
  const atenderPeticion = useCallback((id: number) => setPeticion((p) => (p?.id === id ? { ...p, pregunta: '', enviar: false } : p)), [])
  const limpiarPeticion = useCallback(() => setPeticion(null), [])
  const fijarAvisos = useCallback((c: IdCaso, n: number) => setCuentas((a) => (a[c] === n ? a : { ...a, [c]: n })), [])
  const descartar = useCallback(
    (c: IdCaso, id: string) =>
      setDescartadas((d) => {
        const lista = [...new Set([...(d[c] ?? []), id])]
        try {
          globalThis.sessionStorage?.setItem(claveDescartadas(c), JSON.stringify(lista))
        } catch {
          // Sin almacenamiento, se recuerda mientras la página siga abierta.
        }
        return { ...d, [c]: lista }
      }),
    [],
  )
  const avisos = cuentas[caso] ?? 0

  const valor = useMemo<ValorCopiloto>(
    () => ({ abierto, ancho, caso, fijarCaso, peticion, avisos, descartadas, descartar, refBoton, abrir, cerrar, alternar, fijarAncho, atenderPeticion, limpiarPeticion, fijarAvisos }),
    [abierto, ancho, caso, fijarCaso, peticion, avisos, descartadas, descartar, abrir, cerrar, alternar, fijarAncho, atenderPeticion, limpiarPeticion, fijarAvisos],
  )
  return <ContextoEstadoCopiloto value={valor}>{children}</ContextoEstadoCopiloto>
}
