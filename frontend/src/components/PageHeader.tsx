import type { ReactNode } from 'react'
import { ChevronLeft } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { cn } from '@/lib/utils'

export function PageHeader({
  title,
  eyebrow,
  subtitle,
  actions,
  back,
  className,
}: {
  title: ReactNode
  eyebrow?: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
  back?: boolean
  className?: string
}) {
  const navigate = useNavigate()
  return (
    <header className={cn('pb-5 pt-2', className)}>
      {back && (
        <button
          type="button"
          onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
          className="-ml-2 mb-1 flex h-10 items-center gap-0.5 pr-3 text-[15px] font-medium text-muted hover:text-foreground"
        >
          <ChevronLeft className="size-5" /> Back
        </button>
      )}
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          {eyebrow && <div className="text-[13px] font-medium text-muted">{eyebrow}</div>}
          <h1 className="text-[30px] font-semibold leading-tight tracking-tight">{title}</h1>
          {subtitle && <div className="mt-1 text-sm text-muted">{subtitle}</div>}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-1.5">{actions}</div>}
      </div>
    </header>
  )
}

export const IconButton = ({
  label,
  children,
  onClick,
  className,
  disabled,
}: {
  label: string
  children: ReactNode
  onClick: () => void
  className?: string
  disabled?: boolean
}) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    onClick={onClick}
    disabled={disabled}
    className={cn(
      'grid size-10 place-items-center rounded-full border border-border/70 bg-surface text-foreground transition active:scale-95 disabled:opacity-35 disabled:pointer-events-none',
      className,
    )}
  >
    {children}
  </button>
)

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <h2 className="text-[17px] font-semibold tracking-tight">{children}</h2>
      {action}
    </div>
  )
}
