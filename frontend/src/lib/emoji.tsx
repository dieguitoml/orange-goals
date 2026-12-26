import { cn } from './utils'

/** Decorative emoji: hidden from screen readers (the adjacent text carries the meaning). */
export function Emoji({ children, className }: { children: string; className?: string }) {
  return (
    <span aria-hidden="true" className={cn('emoji inline-block', className)}>
      {children}
    </span>
  )
}
