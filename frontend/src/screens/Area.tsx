import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { ArchiveArrowUp, ChevronDown } from 'lucide-react'
import { isDataError } from '@backend'
import { useAreaSummary, useGoals, useUpdateGoal } from '@/services/queries'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { GoalCard } from '@/components/GoalCard'
import { ProgressRing, RingPercent } from '@/components/ProgressRing'
import { areaStyle } from '@/components/AreaBadge'
import { EmptyState, ErrorState, LoadingState } from '@/components/States'
import { useNewGoal } from '@/lib/newGoal'
import { Emoji } from '@/lib/emoji'
import { cn } from '@/lib/utils'

export function AreaScreen() {
  const { areaId = '' } = useParams()
  const summary = useAreaSummary(areaId)
  const newGoal = useNewGoal()

  if (summary.isPending) return <LoadingState rows={3} className="pt-4" />
  if (summary.isError) {
    if (isDataError(summary.error) && summary.error.code === 'NOT_FOUND') return <Navigate to="/" replace />
    return <ErrorState error={summary.error} onRetry={() => void summary.refetch()} />
  }
  const { area, goals, percent, goalCount, doneCount, behindCount } = summary.data
  const avgExpected = goals.length ? goals.reduce((s, g) => s + g.progress.expectedPercent, 0) / goals.length : undefined

  return (
    <div className="animate-fade-up" key={areaId}>
      <section style={areaStyle(area)} className="area-tint mb-8 mt-2 flex items-center gap-5 rounded-[32px] p-6 [--tint-strength:30%] dark:[--tint-strength:18%]">
        <div className="min-w-0 flex-1">
          <Emoji className="text-[30px]">{area.emoji}</Emoji>
          <h1 className="mt-2 truncate text-[30px] font-medium leading-tight tracking-tight">{area.name}</h1>
          <p className="mt-1 text-[13px] text-foreground/65">
            {goalCount === 0
              ? 'Aún no hay metas'
              : [`${goalCount} meta${goalCount === 1 ? '' : 's'}`, doneCount ? `${doneCount} ${doneCount === 1 ? 'hecha' : 'hechas'}` : null, behindCount ? `${behindCount} ${behindCount === 1 ? 'atrasada' : 'atrasadas'}` : null]
                  .filter(Boolean)
                  .join(' · ')}
          </p>
        </div>
        <ProgressRing
          value={percent}
          expected={avgExpected}
          size={112}
          stroke={7}
          color={area.color}
          trackColor="color-mix(in oklab, var(--surface) 70%, transparent)"
        >
          <RingPercent value={percent} className="text-[34px]" />
        </ProgressRing>
      </section>

      {goals.length === 0 ? (
        <Card>
          <EmptyState
            emoji={area.emoji}
            title={`Aún no hay nada en ${area.name}`}
            message="Añade una cifra que alcanzar, una lista de pasos o un hábito que cuidar."
            action={<Button onClick={() => newGoal(area.id)}>Añadir una meta</Button>}
          />
        </Card>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2 lg:gap-4">
          {goals.map((g) => (
            <GoalCard key={g.goal.id} item={g} area={area} />
          ))}
        </div>
      )}

      <ArchivedGoals areaId={areaId} />
    </div>
  )
}

function ArchivedGoals({ areaId }: { areaId: string }) {
  const archived = useGoals(areaId, 'archived')
  const restore = useUpdateGoal()
  const [open, setOpen] = useState(false)
  const list = archived.data ?? []
  if (list.length === 0) return null
  return (
    <section className="mt-8">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex items-center gap-1.5 text-[14px] font-semibold text-muted hover:text-foreground"
      >
        <ChevronDown className={cn('size-4 transition-transform', open && 'rotate-180')} />
        Archivadas ({list.length})
      </button>
      {open && (
        <Card className="mt-3 p-2">
          <ul>
            {list.map((g) => (
              <li key={g.id} className="flex items-center gap-3 rounded-2xl px-3 py-2.5">
                <Link to={`/goal/${g.id}`} className="min-w-0 flex-1 truncate text-[15px] text-muted hover:text-foreground">
                  {g.title}
                </Link>
                <Button
                  size="sm"
                  variant="soft"
                  disabled={restore.isPending}
                  onClick={() => restore.mutate({ id: g.id, patch: { status: 'active' } })}
                >
                  <ArchiveArrowUp className="size-4" /> Recuperar
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </section>
  )
}
