import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export function Card({ className, ...props }: ComponentProps<'section'>) {
  return (
    <section
      className={cn('rounded-[var(--radius-card)] border border-border/60 bg-surface p-5 shadow-[0_1px_2px_rgba(30,28,24,0.03),0_12px_32px_-18px_rgba(30,28,24,0.12)]', className)}
      {...props}
    />
  )
}
