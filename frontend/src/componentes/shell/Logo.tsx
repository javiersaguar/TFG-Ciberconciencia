import { cn } from '@/lib/utils'

/** Zenit. La misma silueta se usa en public/favicon.svg y en el mando. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn('size-9 fill-[#3457eb] dark:fill-[#88a4ff]', className)} aria-hidden>
      <path d="M5 22Q5 6 21 6H55Q61 6 57 10L34 33L10 37L25 22Z M59 42Q59 58 43 58H9Q3 58 7 54L30 31L54 27L39 42Z" />
    </svg>
  )
}
