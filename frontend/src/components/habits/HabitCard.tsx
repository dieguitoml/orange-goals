import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Check, RotateCcw } from 'lucide-react'
import { today, type Area, type GoalProgress, type HabitGoal, type LocalDate } from '@backend'
import { useCheckIn, useEntriesRange, useUndoCheckIn } from '@/services/queries'
import { frequencyLabel, plantStage } from '@/lib/habits'
import { pct } from '@/lib/format'
import { Emoji } from '@/lib/emoji'
import { cn } from '@/lib/utils'
import { areaStyle } from '../AreaBadge'
import { PaceChip } from '../PaceChip'
import { Plant } from './Plant'

type HabitProgress = NonNullable<GoalProgress['habit']>

/** "86%" adherence (or "New" before a period has passed). */
export const adherenceText = (h: HabitProgress) => (h.adherencePercent == null ? 'New' : pct(h.adherencePercent))

/** "🔥 4 · best 9" */
export function StreakText({ habit, className, hideBest }: { habit: HabitProgress; className?: string; hideBest?: boolean }) {
  return (
    <span className={cn('tabular inline-flex shrink-0 items-center gap-1 whitespace-nowrap', className)}>
      <Emoji className="text-[0.95em]">🔥</Emoji>
      <span className="font-semibold">{habit.streak}</span>
      {!hideBest && <span className="text-muted">· best {habit.bestStreak}</span>}
    </span>
  )
}

/** "2 of 3 this week" with a dot per needed check-in, or "Done today" for a daily habit. */
export function PeriodDots({ goal, habit, color, className }: { goal: HabitGoal; habit: HabitProgress; color: string; className?: string }) {
  const p = habit.thisPeriod
  if (!p) return <span className={cn('text-[12.5px] text-muted', className)}>Outside its dates</span>
  const daily = goal.frequency.per === 'day'
  return (
    <span className={cn('inline-flex items-center gap-2 text-[12.5px] text-muted', className)}>
      <span className="flex gap-1" aria-hidden>
        {Array.from({ length: p.target }, (_, i) => (
          <span
            key={i}
            className={cn('size-2.5 rounded-full', i < p.done ? '' : 'border-[1.5px] border-muted/45')}
            style={i < p.done ? { background: color } : undefined}
          />
        ))}
      </span>
      <span className="tabular">{daily ? (p.done >= p.target ? 'Done today' : 'Not yet today') : `${p.done} of ${p.target} this week`}</span>
    </span>
  )
}

/**
 * One-tap check-in for `date` (default today). Once checked in, the same button offers undo.
 * Undoing a check-in that a plan or card made is refused by the backend (CONFLICT → toast).
 */
export function CheckInButton({
  goal,
  date,
  size = 'md',
  className,
}: {
  goal: HabitGoal
  date?: LocalDate
  size?: 'sm' | 'md' | 'lg'
  className?: string
}) {
  const day = date ?? today()
  const entries = useEntriesRange(goal.id, day, day)
  const checkIn = useCheckIn()
  const undo = useUndoCheckIn()
  const entry = entries.data?.find((e) => e.date === day)
  const done = !!entry
  const busy = checkIn.isPending || undo.isPending || entries.isPending
  const archived = goal.status === 'archived'

  const onClick = () => {
    if (done) undo.mutate({ goalId: goal.id, date: day }, { onSuccess: () => toast('Check-in undone', { duration: 1800 }) })
    else checkIn.mutate({ goalId: goal.id, date: day }, { onSuccess: () => toast.success(`Checked in ✓ ${goal.title}`, { duration: 2200 }) })
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy || archived}
      aria-pressed={done}
      aria-label={done ? `Undo today’s check-in for ${goal.title}` : `Check in ${goal.title} for today`}
      title={done && entry?.source ? `Checked in by a linked ${entry.source.type}` : undefined}
      className={cn(
        'group/ci inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-semibold transition active:scale-95 disabled:opacity-50',
        size === 'sm' && 'h-8 px-3 text-[12.5px]',
        size === 'md' && 'h-9 px-3.5 text-[13px]',
        size === 'lg' && 'h-11 px-5 text-[15px]',
        done ? 'bg-good-soft text-good' : 'bg-ink text-ink-foreground',
        className,
      )}
    >
      {done ? (
        <>
          <Check className="size-4 group-hover/ci:hidden" strokeWidth={3} />
          <RotateCcw className="hidden size-4 group-hover/ci:block" />
          <span className="group-hover/ci:hidden">Checked in</span>
          <span className="hidden group-hover/ci:inline">Undo</span>
        </>
      ) : (
        <>
          <Check className="size-4" strokeWidth={3} /> Check in
        </>
      )}
    </button>
  )
}

/** Habit goal card for area tabs: the plant, adherence, streak, this week, and a check-in button. */
export function HabitCard({ goal, progress, area, className }: { goal: HabitGoal; progress: GoalProgress; area?: Area; className?: string }) {
  const color = area?.color ?? 'var(--primary)'
  const habit = progress.habit ?? { adherencePercent: null, streak: 0, bestStreak: 0, thisPeriod: null }
  return (
    <article
      className={cn(
        'rounded-[var(--radius-card)] border border-border/60 bg-surface p-4 shadow-[0_1px_2px_rgba(30,28,24,0.03),0_12px_32px_-18px_rgba(30,28,24,0.12)] transition hover:border-border',
        className,
      )}
    >
      <Link to={`/goal/${goal.id}`} className="flex items-center gap-4 rounded-2xl outline-none focus-visible:ring-4 focus-visible:ring-primary/20">
        <div style={areaStyle(area)} className="area-tint grid size-[76px] shrink-0 place-items-center rounded-full [--tint-strength:26%] dark:[--tint-strength:16%]">
          <Plant stage={plantStage(habit.streak, goal.frequency)} size={62} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="line-clamp-2 text-[16px] font-semibold leading-snug tracking-tight">{goal.title}</h3>
            <PaceChip goal={goal} progress={progress} className="shrink-0" />
          </div>
          <p className="mt-0.5 text-[12.5px] text-muted">{frequencyLabel(goal.frequency)}</p>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="tabular text-[22px] font-light leading-none tracking-tight">
              {adherenceText(habit)}
              <span className="ml-1 text-[12px] font-medium text-muted">adherence</span>
            </span>
            <StreakText habit={habit} className="text-[13px]" />
          </div>
        </div>
      </Link>
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/60 pt-3">
        <PeriodDots goal={goal} habit={habit} color={color} />
        <CheckInButton goal={goal} />
      </div>
    </article>
  )
}
