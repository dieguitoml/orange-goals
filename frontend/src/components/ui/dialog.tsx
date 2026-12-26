import * as D from '@radix-ui/react-dialog'
import type { ReactNode } from 'react'
import { Button } from './button'

/** Centered confirmation dialog (used for destructive actions). */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Confirmar',
  destructive,
  onConfirm,
  busy,
  children,
  confirmTestId,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  title: string
  description?: string
  confirmLabel?: string
  destructive?: boolean
  onConfirm: () => void
  busy?: boolean
  children?: ReactNode
  /** For scripted UI checks. */
  confirmTestId?: string
}) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-[60] bg-[#3b1a2c]/30 backdrop-blur-[2px] data-[state=open]:animate-fade-up" />
        <D.Content className="fixed left-1/2 top-1/2 z-[60] w-[min(92vw,380px)] -translate-x-1/2 -translate-y-1/2 rounded-[28px] bg-surface p-7 shadow-[0_24px_60px_-20px_rgba(90,20,60,0.35)] outline-none">
          <D.Title className="font-display text-xl font-medium tracking-tight">{title}</D.Title>
          {description && <D.Description className="mt-1.5 text-[15px] leading-relaxed text-muted">{description}</D.Description>}
          {children}
          <div className="mt-6 grid grid-cols-2 gap-3">
            <D.Close asChild>
              <Button variant="soft">Cancelar</Button>
            </D.Close>
            <Button
              variant={destructive ? 'danger' : 'primary'}
              disabled={busy}
              onClick={onConfirm}
              data-testid={confirmTestId}
              className={destructive ? 'bg-danger text-white hover:bg-danger/90 dark:text-background' : undefined}
            >
              {confirmLabel}
            </Button>
          </div>
        </D.Content>
      </D.Portal>
    </D.Root>
  )
}
