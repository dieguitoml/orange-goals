import { ChevronDown } from 'lucide-react'
import type { Goal } from '@backend'
import { useGoals } from '@/services/queries'
import { isLinkableGoal } from '@/lib/content'
import { cn } from '@/lib/utils'

/**
 * Picks a goal that a card, plan or book counts toward: habits and numeric goals that add up, plus "No goal".
 * Archived goals are listed only when already selected (they keep counting).
 * `value` '' = no goal.
 */
export function GoalPicker({
  id,
  value,
  onChange,
  disabled,
  invalid,
  className,
}: {
  id?: string
  value: string
  onChange: (goalId: string) => void
  disabled?: boolean
  invalid?: boolean
  className?: string
}) {
  const goals = useGoals()
  const options = (goals.data ?? []).filter((g) => isLinkableGoal(g) && (g.status !== 'archived' || g.id === value))
  const missing = value && goals.data && !options.some((g) => g.id === value)
  const habits = options.filter((g) => g.kind === 'habit')
  const sums = options.filter((g) => g.kind !== 'habit')
  const option = (g: Goal) => (
    <option key={g.id} value={g.id}>
      {g.title}
      {g.status === 'archived' ? ' (archivada)' : ''}
    </option>
  )
  return (
    <div className={cn('relative', className)}>
      <select
        id={id}
        value={value}
        disabled={disabled || goals.isPending}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={invalid}
        className="h-12 w-full appearance-none rounded-2xl border border-transparent bg-surface-2/70 pl-4 pr-10 text-base text-foreground outline-none transition-colors focus:border-primary focus:ring-4 focus:ring-primary/15 disabled:opacity-60 aria-[invalid=true]:border-danger"
      >
        <option value="">Sin meta</option>
        {habits.length > 0 && <optgroup label="Hábitos (marca el día)">{habits.map(option)}</optgroup>}
        {sums.length > 0 && <optgroup label="Metas que suman (+1)">{sums.map(option)}</optgroup>}
        {missing && <option value={value}>Meta desconocida</option>}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute right-4 top-1/2 size-4 -translate-y-1/2 text-muted" />
    </div>
  )
}
