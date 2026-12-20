/**
 * De dónde salen los datos de una página que lee la API. Con la copia, dice el motivo y deja volver a probar.
 */
import { Database, HardDrive, RefreshCw } from 'lucide-react'

import type { Procedente } from '@/api/copia'
import { Button } from '@/componentes/ui/button'
import { cn } from '@/lib/utils'

import { Ayuda } from './Ayuda'

export function Fuente({ datos, alReintentar, reintentando }: { datos: Procedente; alReintentar: () => void; reintentando: boolean }) {
  const enVivo = datos.origen === 'api'
  const Icono = enVivo ? Database : HardDrive
  return (
    <>
      <Ayuda texto={enVivo ? 'Datos leídos de la API del proyecto.' : `${datos.motivo}. Esto es una copia de lo que da la API, con las mismas cifras.`}>
        <p role="status" tabIndex={0} className={cn('flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-medium', enVivo ? 'bg-ok/12 text-ok' : 'bg-aviso/10 text-aviso')}>
          <Icono className="size-3.5" aria-hidden />
          {enVivo ? 'Datos de la API' : `API no disponible · copia ${datos.fechaCopia ? `del ${datos.fechaCopia}` : 'local'}`}
        </p>
      </Ayuda>
      {!enVivo && (
        <Button variant="outline" size="sm" onClick={alReintentar} disabled={reintentando}>
          <RefreshCw className={cn(reintentando && 'animate-spin motion-reduce:animate-none')} aria-hidden />
          Probar la API
        </Button>
      )}
    </>
  )
}
