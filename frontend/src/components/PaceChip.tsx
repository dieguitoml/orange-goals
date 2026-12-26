import type { Goal, GoalProgress } from '@backend'
import { paceMeta, TONE_CLASS } from '@/lib/format'
import { cn } from '@/lib/utils'

export function PaceChip({ goal, progress, className }: { goal: Goal; progress: GoalProgress; className?: string }) {
  const meta = paceMeta(goal, progress)
  return (
    <span className={cn('inline-flex h-6 items-center rounded-full px-2.5 text-[12px] font-semibold', TONE_CLASS[meta.tone], className)}>
      {meta.label}
    </span>
  )
}
