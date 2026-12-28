import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { parseLocalDate, type Area, type ContentItem, type Today } from '@backend'
import { useAreas, useToday } from '@/services/queries'
import { Card } from '@/components/ui/card'
import { PageHeader, SectionTitle } from '@/components/PageHeader'
import { AreaBadge } from '@/components/AreaBadge'
import { ErrorState, LoadingState } from '@/components/States'
import { CaptureBar } from '@/components/content/CaptureBar'
import { FormatChip } from '@/components/content/ContentCard'
import { PlanRow } from '@/components/calendar/PlanRow'
import { PlanFormSheet } from '@/components/calendar/PlanFormSheet'
import { useGoalTitles, useOpenCard } from '@/components/calendar/hooks'
import { Priorities } from '@/components/today/Priorities'
import { Tasks } from '@/components/today/Tasks'
import { CheckInButton, StreakText } from '@/components/habits/HabitCard'
import { Plant } from '@/components/habits/Plant'
import { plantStage } from '@/lib/habits'
import { STAGE_META } from '@/lib/content'
import { dueLabel } from '@/lib/format'
import { Emoji } from '@/lib/emoji'
import { cn } from '@/lib/utils'
import { DemoBanner } from '@/components/demo/DemoData'

const headerDate = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })

function greeting() {
  const h = new Date().getHours()
  return h < 6 ? 'Buenas noches' : h < 13 ? 'Buenos días' : h < 21 ? 'Buenas tardes' : 'Buenas noches'
}

/** The home screen: what today holds. `?new=1` opens a new plan for today (the floating button sets it). */
export function TodayScreen() {
  const data = useToday()
  if (data.isPending) return <LoadingState rows={4} className="pt-4" />
  if (data.isError) return <ErrorState error={data.error} onRetry={() => void data.refetch()} />
  return <TodayView t={data.data} />
}

function TodayView({ t }: { t: Today }) {
  const areas = useAreas()
  const areaById = new Map(areas.data?.map((a) => [a.id, a]))
  const goalTitles = useGoalTitles()
  const openCard = useOpenCard()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const creating = params.get('new') === '1'
  const doneCount = t.plans.filter((o) => o.done).length
  const content = [...t.contentToRecord, ...t.contentToEdit]

  return (
    <div className="animate-fade-up">
      <PageHeader eyebrow={<span className="first-letter:uppercase">{headerDate.format(parseLocalDate(t.date))}</span>} title={greeting()} />

      <DemoBanner />

      <CaptureBar inboxCount={t.inboxCount} />

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2 lg:gap-x-6">
        <section>
          <SectionTitle
            action={
              <Link to="/calendar" className="flex items-center gap-0.5 text-[13px] font-semibold text-muted hover:text-foreground">
                Calendario <ChevronRight className="size-4" />
              </Link>
            }
          >
            Planes{t.plans.length > 0 && <span className="tabular ml-2 text-[13px] font-medium text-muted">{doneCount}/{t.plans.length}</span>}
          </SectionTitle>
          <Card className="p-2">
            {t.plans.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-muted">Hoy no tienes nada planeado. Toca «Nuevo plan» para añadir algo.</p>
            ) : (
              <ul>
                {t.plans.map((o) => (
                  <li key={o.plan.id}>
                    <PlanRow
                      occ={o}
                      goalTitle={o.plan.goalId ? goalTitles.get(o.plan.goalId) : undefined}
                      onOpen={() => (o.plan.contentId ? openCard(o.plan.contentId) : navigate(`/calendar?date=${o.date}&plan=${o.plan.id}`))}
                    />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>

        <section>
          <SectionTitle>Tus 3 prioridades</SectionTitle>
          <Card className="p-3">
            <Priorities date={t.date} slots={t.priorities} carryOver={t.carryOver} />
          </Card>
        </section>

        <section data-testid="tasks">
          <SectionTitle>
            Tareas diarias
            {t.tasks.length > 0 && (
              <span className="tabular ml-2 text-[13px] font-medium text-muted">
                {t.tasks.filter((x) => x.doneDate === t.date).length}/{t.tasks.length}
              </span>
            )}
          </SectionTitle>
          <Card className="p-3">
            <Tasks date={t.date} tasks={t.tasks} />
          </Card>
        </section>

        <section>
          <SectionTitle>Hábitos de hoy</SectionTitle>
          <Card className="p-2">
            {t.habitsDue.length === 0 ? (
              <p className="px-3 py-5 text-center text-sm text-muted">Nada pendiente por hoy. 🌷</p>
            ) : (
              <ul>
                {t.habitsDue.map(({ goal, progress }) =>
                  goal.kind === 'habit' ? (
                    <li key={goal.id} className="flex items-center gap-3 rounded-2xl px-2 py-2">
                      <Link to={`/goal/${goal.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-surface-2">
                          <Plant stage={plantStage(progress.habit?.streak ?? 0, goal.frequency)} size={38} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px] font-medium">{goal.title}</span>
                          <span className="flex min-w-0 items-center gap-1.5 text-[12.5px] text-muted">
                            {progress.habit && <StreakText habit={progress.habit} hideBest />}
                            {goal.frequency.per === 'week' && progress.habit?.thisPeriod && (
                              <span className="tabular truncate">
                                · {progress.habit.thisPeriod.done}/{progress.habit.thisPeriod.target} esta semana
                              </span>
                            )}
                          </span>
                        </span>
                      </Link>
                      <CheckInButton goal={goal} size="sm" />
                    </li>
                  ) : null,
                )}
              </ul>
            )}
          </Card>
        </section>

        <section>
          <SectionTitle
            action={
              <Link to="/content" className="flex items-center gap-0.5 text-[13px] font-semibold text-muted hover:text-foreground">
                Tablero <ChevronRight className="size-4" />
              </Link>
            }
          >
            Contenido por grabar / editar
          </SectionTitle>
          <Card className="p-2">
            {content.length === 0 ? (
              <p className="px-3 py-5 text-center text-sm text-muted">Nada esperando a la cámara ni a la edición. 🎬</p>
            ) : (
              <ul>
                {content.map((c) => (
                  <ContentRow key={c.id} item={c} onOpen={() => openCard(c.id)} />
                ))}
              </ul>
            )}
          </Card>
        </section>

        {t.milestonesDue.length > 0 && (
          <section className="lg:col-span-2">
            <SectionTitle>Pasos con fecha</SectionTitle>
            <Card className="p-2">
              <ul>
                {t.milestonesDue.map((u) => (
                  <MilestoneRow key={u.milestone.id} area={areaById.get(u.areaId)} goalId={u.goalId} goalTitle={u.goalTitle} title={u.milestone.title} daysUntil={u.daysUntil} />
                ))}
              </ul>
            </Card>
          </section>
        )}
      </div>

      {creating && (
        <PlanFormSheet
          key="new"
          defaultDate={t.date}
          onClose={() =>
            setParams(
              (p) => {
                const n = new URLSearchParams(p)
                n.delete('new')
                return n
              },
              { replace: true },
            )
          }
        />
      )}
    </div>
  )
}

function ContentRow({ item, onOpen }: { item: ContentItem; onOpen: () => void }) {
  const meta = STAGE_META[item.stage]
  return (
    <li>
      <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 rounded-2xl px-2.5 py-2.5 text-left hover:bg-surface-2">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl" style={{ background: `color-mix(in oklab, ${meta.tint} 18%, var(--surface))` }}>
          <Emoji className="text-[17px]">{meta.emoji}</Emoji>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-medium">{item.title}</span>
          <span className="text-[12.5px] text-muted">{meta.label}</span>
        </span>
        <FormatChip format={item.format} />
      </button>
    </li>
  )
}

function MilestoneRow({ area, goalId, goalTitle, title, daysUntil }: { area?: Area; goalId: string; goalTitle: string; title: string; daysUntil: number }) {
  return (
    <li>
      <Link to={`/goal/${goalId}`} className="flex items-center gap-3 rounded-2xl px-3 py-3 hover:bg-surface-2">
        <AreaBadge area={area} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-medium">{title}</div>
          <div className="truncate text-[12.5px] text-muted">{goalTitle}</div>
        </div>
        <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold', daysUntil < 0 ? 'bg-danger-soft text-danger' : 'bg-warn-soft text-warn')}>{dueLabel(daysUntil)}</span>
      </Link>
    </li>
  )
}
