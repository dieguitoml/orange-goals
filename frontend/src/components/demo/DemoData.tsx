import { useState } from 'react'
import { X } from 'lucide-react'
import { useClearDemoData, useDemoStatus } from '@/services/queries'
import { ConfirmDialog } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

const DISMISS_KEY = 'goals-demo-banner-dismissed'

const readDismissed = () => {
  try {
    return localStorage.getItem(DISMISS_KEY) === '1'
  } catch {
    return false
  }
}

/** "Borrar datos de ejemplo" confirmation. Says plainly that the user's own records stay. */
export function ClearDemoDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const clear = useClearDemoData()
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title="¿Borrar los datos de ejemplo?"
      description="Se quitan las metas, planes, libros y tarjetas de ejemplo. Lo que hayas creado tú se queda tal cual, y las áreas también."
      confirmLabel="Borrar ejemplos"
      destructive
      busy={clear.isPending}
      confirmTestId="confirm-clear-demo"
      onConfirm={() => clear.mutate(undefined, { onSuccess: () => onOpenChange(false) })}
    />
  )
}

/** Small, dismissible note on the home screen while the example data is in the app. */
export function DemoBanner({ className }: { className?: string }) {
  const status = useDemoStatus()
  const [dismissed, setDismissed] = useState(readDismissed)
  const [confirming, setConfirming] = useState(false)
  if (!status.data?.active || dismissed) return <ClearDemoDialog open={confirming} onOpenChange={setConfirming} />

  const dismiss = () => {
    setDismissed(true)
    try {
      localStorage.setItem(DISMISS_KEY, '1')
    } catch {
      /* storage blocked: hide for this visit only */
    }
  }

  return (
    <>
      <div
        role="status"
        className={cn('mb-5 flex items-center gap-2 rounded-full bg-soft py-1.5 pl-4 pr-1.5 text-[13px] text-foreground/80', className)}
      >
        <span aria-hidden className="text-primary">✿</span>
        <span className="min-w-0 flex-1 truncate">Estás viendo datos de ejemplo</span>
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="h-8 shrink-0 rounded-full px-3 font-semibold text-primary hover:bg-surface/70"
        >
          Borrar
        </button>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Ocultar este aviso"
          title="Ocultar"
          className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-surface/70 hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      </div>
      <ClearDemoDialog open={confirming} onOpenChange={setConfirming} />
    </>
  )
}
