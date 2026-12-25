import { Huecos } from '@/componentes/Cargando'

export function Espera() {
  return (
    <div role="status">
      <span className="sr-only">Cargando el cuadro</span>
      <Huecos alturas={[76, 380, 200]} className="gap-6" />
    </div>
  )
}
