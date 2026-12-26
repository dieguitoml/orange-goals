import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return (
    <input
      className={cn(
        'h-12 w-full rounded-2xl border border-transparent bg-surface-2/70 px-4 text-base text-foreground placeholder:text-muted/80 outline-none transition-colors focus:border-primary focus:ring-4 focus:ring-primary/15 aria-[invalid=true]:border-danger',
        className,
      )}
      {...props}
    />
  )
}

export function Label({ className, ...props }: ComponentProps<'label'>) {
  return <label className={cn('text-[13px] font-medium text-muted', className)} {...props} />
}

export function FieldError({ children }: { children?: string }) {
  if (!children) return null
  return (
    <p role="alert" className="text-[13px] text-danger">
      {children}
    </p>
  )
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      className={cn(
        'min-h-20 w-full rounded-2xl border border-transparent bg-surface-2/70 px-4 py-3 text-base text-foreground placeholder:text-muted/80 outline-none transition-colors focus:border-primary focus:ring-4 focus:ring-primary/15 aria-[invalid=true]:border-danger',
        className,
      )}
      {...props}
    />
  )
}

/** Label + control + inline error, stacked. */
export function Field({
  label,
  htmlFor,
  error,
  hint,
  children,
  className,
}: {
  label: string
  htmlFor?: string
  error?: string
  hint?: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && !error && <p className="text-[12.5px] leading-snug text-muted">{hint}</p>}
      <FieldError>{error}</FieldError>
    </div>
  )
}
