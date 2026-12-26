import { CircleExclamationPoint, LoaderCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import { Skeleton } from './ui/skeleton'
import { Button } from './ui/button'
import { errorMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'

export function EmptyState({
  emoji,
  title,
  message,
  action,
  className,
}: {
  emoji?: string
  title: string
  message?: string
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex flex-col items-center px-6 py-10 text-center', className)}>
      {emoji && (
        <div className="mb-4 grid size-16 place-items-center rounded-full bg-soft">
          <span aria-hidden className="emoji text-[32px]">
            {emoji}
          </span>
        </div>
      )}
      <p className="font-display text-[17px] font-medium">{title}</p>
      {message && <p className="mt-1 max-w-[32ch] text-sm leading-relaxed text-muted">{message}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function LoadingState({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn('space-y-3', className)} role="status" aria-label="Cargando">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-24 w-full rounded-[var(--radius-card)]" />
      ))}
    </div>
  )
}

export function Spinner({ className }: { className?: string }) {
  return <LoaderCircle className={cn('size-5 animate-spin text-muted', className)} aria-label="Cargando" />
}

export function ErrorState({ error, onRetry, className }: { error: unknown; onRetry?: () => void; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center rounded-3xl bg-danger-soft/60 px-6 py-8 text-center', className)} role="alert">
      <div className="mb-3 grid size-12 place-items-center rounded-full bg-danger-soft text-danger">
        <CircleExclamationPoint className="size-5" />
      </div>
      <p className="text-[15px] font-semibold">No se ha podido cargar</p>
      <p className="mt-1 max-w-[34ch] text-sm leading-relaxed text-muted">{errorMessage(error)}</p>
      {onRetry && (
        <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
          Reintentar
        </Button>
      )}
    </div>
  )
}

/** Shown instead of the whole app when the browser won't let us store anything. */
export function StorageUnavailable({ error }: { error: unknown }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-background px-6 pt-[var(--safe-top)] pb-[var(--safe-bottom)]">
      <div className="max-w-sm text-center" role="alert">
        <div className="mx-auto mb-5 grid size-20 place-items-center rounded-[28px] bg-warn-soft">
          <span aria-hidden className="emoji text-[40px]">
            🔒
          </span>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">No se puede guardar nada</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted">
          Este navegador no deja que Metas guarde datos en este dispositivo. Suele pasar en una ventana de incógnito. Abre la app
          en una pestaña normal, o añádela a tu pantalla de inicio, y tus metas se guardarán aquí.
        </p>
        <p className="mt-4 text-[12px] text-muted/80">{errorMessage(error)}</p>
        <Button className="mt-6" onClick={() => window.location.reload()}>
          Reintentar
        </Button>
      </div>
    </div>
  )
}
