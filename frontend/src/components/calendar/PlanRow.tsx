import { toast } from 'sonner'
import { Check, Repeat, SkipForward, Undo2 } from 'lucide-react'
import { today, type PlanOccurrence } from '@backend'
import { useSetPlanSkipped, useTogglePlanDone } from '@/services/queries'
import { PLAN_META, timeRange } from '@/lib/plans'
import { Emoji } from '@/lib/emoji'
import { cn } from '@/lib/utils'

/**
 * One plan occurrence: a tick, its type emoji, title, time range and linked goal. Ticking a plan
 * linked to a goal checks the habit in (or adds +1) on that day. Future days can't be ticked.
 */
export function PlanRow({
  occ,
  goalTitle,
  onOpen,
  showSkip,
  compact,
}: {
  occ: PlanOccurrence
  goalTitle?: string
  onOpen?: () => void
  showSkip?: boolean
  compact?: boolean
}) {
  const toggle = useTogglePlanDone()
  const skip = useSetPlanSkipped()
  const { plan, date, done, skipped } = occ
  const future = date > today()
  const meta = PLAN_META[plan.type]
  const time = timeRange(plan)

  const tick = () =>
    toggle.mutate(
      { planId: plan.id, date },
      {
        onSuccess: (o) => {
          if (o.done && goalTitle) toast.success(`✓ ${plan.title} → ${goalTitle}`, { duration: 2200 })
          else if (!o.done && goalTitle) toast(`Desmarcado · quitado de ${goalTitle}`, { duration: 2200 })
        },
      },
    )

  return (
    <div className={cn('flex items-center gap-3 rounded-2xl', compact ? 'px-1.5 py-1.5' : 'px-2.5 py-2', skipped && 'opacity-55')}>
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        aria-label={`${plan.title}${time ? ` a las ${time}` : ''}: ${done ? 'hecho' : 'sin hacer'}`}
        disabled={future || toggle.isPending}
        title={future ? 'Podrás marcarlo ese día' : undefined}
        onClick={tick}
        className={cn(
          'grid shrink-0 place-items-center rounded-full border-2 transition active:scale-90 disabled:opacity-40',
          compact ? 'size-7' : 'size-8',
          done ? 'border-transparent text-white dark:text-background' : 'border-muted/50 hover:border-foreground',
        )}
        style={done ? { background: meta.tint } : undefined}
      >
        {done && <Check className="size-4" strokeWidth={3} />}
      </button>
      <button type="button" onClick={onOpen} disabled={!onOpen} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl text-left disabled:cursor-default">
        <Emoji className={compact ? 'text-[16px]' : 'text-[18px]'}>{meta.emoji}</Emoji>
        <span className="min-w-0 flex-1">
          <span className={cn('block truncate font-medium leading-snug', compact ? 'text-[14px]' : 'text-[15px]', (done || skipped) && 'text-muted', skipped && 'line-through')}>
            {plan.title}
          </span>
          <span className="flex min-w-0 items-center gap-1.5 text-[12.5px] text-muted">
            {time && <span className="tabular shrink-0">{time}</span>}
            {plan.repeat && <Repeat className="size-3 shrink-0" aria-label="Se repite" />}
            {skipped && <span className="shrink-0">Saltado</span>}
            {goalTitle && <span className="truncate font-medium text-primary">→ {goalTitle}</span>}
          </span>
        </span>
      </button>
      {showSkip && !done && (
        <button
          type="button"
          aria-label={skipped ? `Recuperar ${plan.title}` : `Saltar ${plan.title}`}
          title={skipped ? 'Recuperar' : 'Saltar'}
          disabled={skip.isPending}
          onClick={() => skip.mutate({ planId: plan.id, date, skipped: !skipped })}
          className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-foreground"
        >
          {skipped ? <Undo2 className="size-4" /> : <SkipForward className="size-4" />}
        </button>
      )}
    </div>
  )
}
