import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { daysBetween, parseLocalDate, type Dashboard } from '@backend'
import { AreaBadge, areaStyle } from '@/components/AreaBadge'
import { MandalaSection } from '@/components/mandala/MandalaSection'
import { CaptureBar } from '@/components/content/CaptureBar'
import { PipelineCard } from '@/components/content/PipelineCard'
import { useDashboard } from '@/services/queries'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { PageHeader, SectionTitle } from '@/components/PageHeader'
import { ProgressRing, RingPercent } from '@/components/ProgressRing'
import { PaceChip } from '@/components/PaceChip'
import { EmptyState, ErrorState, LoadingState } from '@/components/States'
import { activityDate, activityLabel, dueLabel, pct, relativeDay, YEAR, YEAR_END, YEAR_START, yearPercent } from '@/lib/format'
import { useNewGoal } from '@/lib/newGoal'
import { Emoji } from '@/lib/emoji'
import { cn } from '@/lib/utils'

const headerDate = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })

export function OverviewScreen() {
  const dash = useDashboard()
  if (dash.isPending) return <LoadingState rows={4} className="pt-4" />
  if (dash.isError) return <ErrorState error={dash.error} onRetry={() => void dash.refetch()} />
  return <Overview dash={dash.data} />
}

function Overview({ dash }: { dash: Dashboard }) {
  const newGoal = useNewGoal()
  const areaById = new Map(dash.areas.map((s) => [s.area.id, s.area]))
  const yp = yearPercent(dash.date)
  const daysLeft = Math.max(0, daysBetween(dash.date, YEAR_END))
  const startsIn = daysBetween(dash.date, YEAR_START)
  // `latest` goals log readings ("ahora 1900 €"), not increments: no "+" for those.
  const aggregation = new Map(dash.areas.flatMap((s) => s.goals).map(({ goal }) => [goal.id, goal.kind === 'numeric' ? goal.aggregation : undefined]))

  return (
    <div className="animate-fade-up">
      <PageHeader eyebrow={<span className="first-letter:uppercase">{headerDate.format(parseLocalDate(dash.date))}</span>} title={`Tu ${YEAR}`} />

      <CaptureBar inboxCount={dash.inboxCount} />

      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <HeroRing
          title={`Año ${YEAR}`}
          caption={startsIn > 0 ? `Empieza en ${startsIn} día${startsIn === 1 ? '' : 's'}` : `Quedan ${daysLeft} días`}
          value={yp}
          color="#D9668F"
          tint="#F9DCE6"
        />
        <HeroRing
          title="Todas tus metas"
          caption={`${dash.goalCount} meta${dash.goalCount === 1 ? '' : 's'}`}
          value={dash.overallPercent}
          color="#A57BC8"
          tint="#ECE0F5"
        />
      </div>

      {dash.goalCount === 0 && (
        <Card className="mt-4">
          <EmptyState
            emoji="🌱"
            title="Aún no tienes metas"
            message="Empieza por una cosa que quieras que te traiga 2027. Puedes añadir más cuando quieras."
            action={<Button onClick={() => newGoal()}>Crear tu primera meta</Button>}
          />
        </Card>
      )}

      <section className="mt-8">
        <SectionTitle>Áreas</SectionTitle>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
          {dash.areas.map((s) => (
            <Link
              key={s.area.id}
              to={`/area/${s.area.id}`}
              style={areaStyle(s.area)}
              className="area-tint flex flex-col rounded-[var(--radius-card)] p-4 transition active:scale-[0.98]"
            >
              <div className="flex items-start justify-between">
                <Emoji className="text-[22px]">{s.area.emoji}</Emoji>
                <ProgressRing value={s.percent} size={44} stroke={5} color={s.area.color} trackColor="color-mix(in oklab, var(--surface) 70%, transparent)" label={`${s.area.name} ${pct(s.percent)}`} />
              </div>
              <div className="mt-5 text-[15px] font-semibold tracking-tight">{s.area.name}</div>
              <div className="mt-0.5 flex items-baseline justify-between gap-2 text-[12.5px] text-foreground/65">
                <span>
                  {s.goalCount === 0 ? 'Sin metas' : `${s.goalCount} meta${s.goalCount === 1 ? '' : 's'}`}
                  {s.behindCount > 0 && ` · ${s.behindCount} ${s.behindCount === 1 ? 'atrasada' : 'atrasadas'}`}
                </span>
                {s.goalCount > 0 && <span className="tabular text-[20px] font-light text-foreground">{pct(s.percent)}</span>}
              </div>
            </Link>
          ))}
        </div>
      </section>

      <PipelineCard counts={dash.contentCounts} />

      <MandalaSection />

      <div className="mt-8 grid gap-8 lg:grid-cols-2 lg:gap-6">
        <section>
          <SectionTitle>Necesita un empujón</SectionTitle>
          <Card className="p-2">
            {dash.behindGoals.length === 0 ? (
              <p className="px-3 py-5 text-center text-sm text-muted">Nada va atrasado. ¡Así, con calma! 🌷</p>
            ) : (
              <ul>
                {dash.behindGoals.map(({ goal, progress }) => (
                  <li key={goal.id}>
                    <Link to={`/goal/${goal.id}`} className="flex items-center gap-3 rounded-2xl px-3 py-3 hover:bg-surface-2">
                      <AreaBadge area={areaById.get(goal.areaId)} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[15px] font-medium">{goal.title}</div>
                        <div className="tabular text-[12.5px] text-muted">
                          {goal.kind === 'habit' && progress.habit
                            ? `${progress.habit.adherencePercent == null ? 'Nuevo' : `${pct(progress.habit.adherencePercent)} de constancia`} · 🔥 ${progress.habit.streak}`
                            : `${pct(progress.percent)} hecho · lo previsto: ${pct(progress.expectedPercent)}`}
                        </div>
                      </div>
                      <PaceChip goal={goal} progress={progress} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>

        <section>
          <SectionTitle>Próximos pasos</SectionTitle>
          <Card className="p-2">
            {dash.upcomingMilestones.length === 0 ? (
              <p className="px-3 py-5 text-center text-sm text-muted">No hay pasos con fecha en los próximos 30 días.</p>
            ) : (
              <ul>
                {dash.upcomingMilestones.map((u) => (
                  <li key={u.milestone.id}>
                    <Link to={`/goal/${u.goalId}`} className="flex items-center gap-3 rounded-2xl px-3 py-3 hover:bg-surface-2">
                      <AreaBadge area={areaById.get(u.areaId)} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[15px] font-medium">{u.milestone.title}</div>
                        <div className="truncate text-[12.5px] text-muted">{u.goalTitle}</div>
                      </div>
                      <span
                        className={cn(
                          'shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold',
                          u.daysUntil < 0 ? 'bg-danger-soft text-danger' : u.daysUntil <= 7 ? 'bg-warn-soft text-warn' : 'bg-neutral-soft text-muted',
                        )}
                      >
                        {dueLabel(u.daysUntil)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>
      </div>

      <section className="mt-8">
        <SectionTitle>Actividad reciente</SectionTitle>
        <Card className="p-2">
          {dash.recentActivity.length === 0 ? (
            <p className="px-3 py-5 text-center text-sm text-muted">Aquí verás lo que vayas apuntando y los pasos que completes.</p>
          ) : (
            <ul>
              {dash.recentActivity.map((a) => (
                <li key={a.type === 'milestone' ? `${a.milestoneId}-${a.at}` : a.entryId}>
                  <Link to={`/goal/${a.goalId}`} className="flex items-center gap-3 rounded-2xl px-3 py-3 hover:bg-surface-2">
                    <AreaBadge area={areaById.get(a.areaId)} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[15px] font-semibold tabular">{activityLabel(a, aggregation.get(a.goalId))}</div>
                      <div className="truncate text-[12.5px] text-muted">
                        {a.type === 'checkIn' ? 'Hábito' : a.goalTitle} · {relativeDay(activityDate(a), dash.date)}
                        {a.type === 'progress' && a.note ? ` · ${a.note}` : ''}
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>
    </div>
  )
}

function HeroRing({
  title,
  caption,
  value,
  expected,
  color,
  tint,
}: {
  title: string
  caption: string
  value: number
  expected?: number
  color: string
  tint: string
}) {
  return (
    <div style={{ '--area': tint } as CSSProperties} className="area-tint relative flex flex-col overflow-hidden rounded-[32px] p-4 sm:p-5 [--tint-strength:85%] dark:[--tint-strength:16%]">
      <div className="font-display text-[16px] font-medium leading-tight tracking-tight sm:text-[18px]">{title}</div>
      <div className="text-[12.5px] text-foreground/60">{caption}</div>
      <div className="mt-3 flex flex-1 items-center justify-center pb-1">
        <ProgressRing
          value={value}
          expected={expected}
          size={128}
          stroke={6}
          color={color}
          trackColor="color-mix(in oklab, var(--surface) 75%, transparent)"
          className="max-sm:scale-90"
        >
          <RingPercent value={value} className="text-[40px]" />
        </ProgressRing>
      </div>
    </div>
  )
}
