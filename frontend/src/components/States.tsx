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
    <div className={cn('flex flex-col items-center px-6 py-8 text-center', className)}>
      {emoji && (
        <div className="mb-3 grid size-16 place-items-center rounded-3xl bg-surface-2">
          <span aria-hidden className="emoji text-[32px]">
            {emoji}
          </span>
        </div>
      )}
      <p className="text-[15px] font-semibold">{title}</p>
      {message && <p className="mt-1 max-w-[32ch] text-sm leading-relaxed text-muted">{message}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function LoadingState({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn('space-y-3', className)} role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-24 w-full rounded-[var(--radius-card)]" />
      ))}
    </div>
  )
}

export function Spinner({ className }: { className?: string }) {
  return <LoaderCircle className={cn('size-5 animate-spin text-muted', className)} aria-label="Loading" />
}

export function ErrorState({ error, onRetry, className }: { error: unknown; onRetry?: () => void; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center rounded-3xl bg-danger-soft/60 px-6 py-8 text-center', className)} role="alert">
      <div className="mb-3 grid size-12 place-items-center rounded-full bg-danger-soft text-danger">
        <CircleExclamationPoint className="size-5" />
      </div>
      <p className="text-[15px] font-semibold">Couldn’t load this</p>
      <p className="mt-1 max-w-[34ch] text-sm leading-relaxed text-muted">{errorMessage(error)}</p>
      {onRetry && (
        <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
          Try again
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
        <h1 className="text-2xl font-semibold tracking-tight">Storage is unavailable</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted">
          This browser won’t let Goals save data on this device. That usually happens in a private browsing window. Open the app
          in a normal tab, or add it to your Home Screen, and your goals will be kept here.
        </p>
        <p className="mt-4 text-[12px] text-muted/80">{errorMessage(error)}</p>
        <Button className="mt-6" onClick={() => window.location.reload()}>
          Try again
        </Button>
      </div>
    </div>
  )
}
