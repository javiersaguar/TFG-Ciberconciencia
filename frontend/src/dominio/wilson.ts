/** Intervalo de confianza de Wilson para una proporción (95 % por defecto): `wilson(53, 69)` → `[0.66, 0.85]`. */
export function wilson(aciertos: number, total: number, z = 1.96): [number, number] {
  if (total === 0) return [0, 1]
  const p = aciertos / total
  const base = 1 + z ** 2 / total
  const centro = (p + z ** 2 / (2 * total)) / base
  const margen = (z / base) * Math.sqrt((p * (1 - p)) / total + z ** 2 / (4 * total ** 2))
  return [centro - margen, centro + margen]
}
