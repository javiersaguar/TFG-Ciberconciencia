import { cn } from '@/lib/utils'

/** Zenit. Dos planos forman la diagonal de la Z. El mando usa la misma silueta en public/favicon.svg. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn('size-9', className)} aria-hidden>
      <path fill="var(--primario)" d="M14 7H62L34 20H3Z M30 44H61L50 57H2Z" />
      <path fill="#0666ea" d="M62 7 32 44 2 57 32 20Z" />
      <path fill="var(--logo-cian)" d="M62 7 32 44 2 57Z" />
    </svg>
  )
}
