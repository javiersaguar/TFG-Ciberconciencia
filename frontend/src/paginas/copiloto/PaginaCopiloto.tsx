/**
 * El Copiloto a página completa: el mismo componente que el panel lateral, con la misma conversación.
 *
 *   /copiloto?caso=dia1     una captura real
 *   /copiloto?caso=helios   la simulación, en su instante
 */
import { SelectorCaso } from '@/componentes/shell/SelectorCaso'
import { CASOS_COPILOTO } from '@/copiloto/estado'
import PanelCopiloto from '@/copiloto/PanelCopiloto'
import { CASOS } from '@/estado/caso'
import { useCaso, useParametros } from '@/estado/useCaso'

export default function PaginaCopiloto() {
  const [, cambiar] = useParametros()
  const caso = useCaso(CASOS_COPILOTO)
  return (
    <>
      <SelectorCaso opciones={CASOS_COPILOTO.map((id) => CASOS[id])} valor={caso} alElegir={(id) => cambiar({ caso: id, t: undefined })} />
      <PanelCopiloto modo="completo" caso={caso} />
    </>
  )
}
