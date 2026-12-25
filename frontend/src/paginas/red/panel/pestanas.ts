export const PESTANAS = [
  { valor: 'situacion', texto: 'Situación' },
  { valor: 'medidas', texto: 'Medidas' },
  { valor: 'historia', texto: 'Historia' },
] as const
export type Pestana = (typeof PESTANAS)[number]['valor']

/** La pestaña que pide la URL (`?ver=`), si es una de las que hay. */
export const leerPestana = (valor: string | null): Pestana | undefined => PESTANAS.find((p) => p.valor === valor)?.valor
