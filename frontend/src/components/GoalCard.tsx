import type { Area, GoalWithProgress } from '@backend'
import { Link } from 'react-router-dom'
import { Flag, CalendarClock } from 'lucide-react'
import { currentLabel, remainingLabel, shortDate } from '@/lib/format'
import { ProgressBar, ProgressRing, RingPercent } from './ProgressRing'
import { PaceChip } from './PaceChip'
import { cn } from '@/lib/utils'
import { HabitCard } from './habits/HabitCard'

export function GoalCard({ item, area, className }: { item: GoalWithProgress; area?: Area; className?: string }) {
  const { goal, progress } = item
  if (goal.kind === 'habit') return <HabitCard goal={goal} progress={progress} area={area} className={className} />
  const color = area?.color ?? 'var(--primary)'
  return (
    <Link
      to={`/goal/${goal.id}`}
      className={cn(
        'group block rounded-[var(--radius-card)] bg-surface p-5 shadow-card transition active:scale-[0.99]',
        className,
      )}
    >
      <div className="flex items-center gap-4">
        <ProgressRing value={progress.percent} expected={progress.expectedPercent} size={76} stroke={7} color={color}>
          <RingPercent value={progress.percent} className="text-[22px]" />
        </ProgressRing>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="line-clamp-2 text-[16px] font-semibold leading-snug tracking-tight">{goal.title}</h3>
            <PaceChip goal={goal} progress={progress} className="shrink-0" />
          </div>
          <p className="tabular mt-0.5 text-[13px] text-muted">{currentLabel(goal, progress)}</p>
          <ProgressBar value={progress.percent} expected={progress.expectedPercent} color={color} className="mt-3" />
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted">
            <span className="inline-flex items-center gap-1">
              <Flag className="size-3.5" aria-hidden />
              {remainingLabel(goal, progress)}
            </span>
            {progress.projectedFinish && (
              <span className="inline-flex items-center gap-1">
                <CalendarClock className="size-3.5" aria-hidden />
                Acabas ~{shortDate(progress.projectedFinish)}
              </span>
            )}
          </div>
        </div>
      </div>
    </Link>
  )
}
