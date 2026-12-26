import { useState } from 'react'
import { toast } from 'sonner'
import { Check, RotateCcw } from 'lucide-react'
import { addDays, parseLocalDate, today, type Area, type GoalProgress, type HabitGoal, type ProgressEntry } from '@backend'
import { useCheckIn, useEntries, useEntriesRange, useUndoCheckIn } from '@/services/queries'
import { Card } from '@/components/ui/card'
import { SectionTitle } from '@/components/PageHeader'
import { PaceChip } from '@/components/PaceChip'
import { areaStyle } from '@/components/AreaBadge'
import { LoadingState } from '@/components/States'
import { EntrySourceLine } from '@/components/EntrySource'
import { frequencyLabel, mondayOf, nextStageHint, PLANT_STAGES, plantStage } from '@/lib/habits'
import { relativeDay, shortDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { adherenceText, CheckInButton, PeriodDots, sourceTitle, StreakText } from './HabitCard'
import { Plant } from './Plant'

const WEEKS = 8
const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
const monthFmt = new Intl.DateTimeFormat('es-ES', { month: 'short' })
const longFmt = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })

/** Top of a habit's detail page: the plant, big, with adherence, streak and a check-in button. */
export function HabitHero({ goal, progress, area }: { goal: HabitGoal; progress: GoalProgress; area?: Area }) {
  const color = area?.color ?? 'var(--primary)'
  const habit = progress.habit ?? { adherencePercent: null, streak: 0, bestStreak: 0, thisPeriod: null }
  const stage = plantStage(habit.streak, goal.frequency)
  const hint = nextStageHint(habit.streak, goal.frequency)
  return (
    <section style={areaStyle(area)} className="area-tint flex items-center gap-4 rounded-[32px] p-5 [--tint-strength:30%] dark:[--tint-strength:18%] sm:gap-5">
      <div className="flex shrink-0 flex-col items-center">
        <div className="grid size-[132px] place-items-center rounded-full bg-surface/55 sm:size-[148px]">
          <Plant stage={stage} size={118} className="sm:size-[132px]" />
        </div>
        <span className="mt-2 text-[12px] font-semibold text-foreground/70">{PLANT_STAGES[stage]}</span>
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <PaceChip goal={goal} progress={progress} />
          <span className="rounded-full bg-surface/70 px-2.5 py-0.5 text-[12px] font-semibold text-foreground/75">{frequencyLabel(goal.frequency)}</span>
        </div>
        <div>
          <div className="tabular text-[40px] font-light leading-none tracking-tight">{adherenceText(habit)}</div>
          <div className="mt-0.5 text-[12.5px] text-foreground/65">{habit.adherencePercent == null ? 'aún sin datos' : 'de constancia'}</div>
        </div>
        <StreakText habit={habit} className="text-[15px]" />
        <PeriodDots goal={goal} habit={habit} color={color} className="flex" />
        {hint && <p className="text-[12px] text-foreground/60">{hint} 🌱</p>}
        {goal.status !== 'archived' && <CheckInButton goal={goal} size="lg" className="mt-1" />}
      </div>
    </section>
  )
}

/**
 * The last 8 weeks as a dot grid (Monday first). Tapping a past day toggles its check-in; today is
 * ringed, and future days (or days outside the goal's dates) can't be tapped.
 */
export function CheckInCalendar({ goal, color }: { goal: HabitGoal; color: string }) {
  const now = today()
  const start = addDays(mondayOf(now), -7 * (WEEKS - 1))
  const end = addDays(start, 7 * WEEKS - 1)
  const entries = useEntriesRange(goal.id, start, now)
  const checkIn = useCheckIn()
  const undo = useUndoCheckIn()
  const [pending, setPending] = useState<string | null>(null)
  const byDate = new Map((entries.data ?? []).map((e) => [e.date, e]))
  const readOnly = goal.status === 'archived'

  const toggle = (d: string) => {
    setPending(d)
    const done = { onSettled: () => setPending(null) }
    if (byDate.has(d)) undo.mutate({ goalId: goal.id, date: d }, done)
    else checkIn.mutate({ goalId: goal.id, date: d }, { ...done, onSuccess: () => d !== now && toast.success(`Marcado el ${shortDate(d)}`, { duration: 1800 }) })
  }

  const weeks = Array.from({ length: WEEKS }, (_, w) => Array.from({ length: 7 }, (_, i) => addDays(start, w * 7 + i)))

  return (
    <Card>
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="font-display text-[17px] font-medium tracking-tight">Últimas 8 semanas</h2>
        <span className="text-[12px] text-muted">Toca un día para corregirlo</span>
      </div>
      <div className="grid grid-cols-[2.25rem_repeat(7,minmax(0,1fr))] items-center gap-x-1 gap-y-1.5" role="grid" aria-label="Registros de las últimas 8 semanas">
        <span />
        {WEEKDAYS.map((d, i) => (
          <span key={i} className="text-center text-[11px] font-semibold text-muted" aria-hidden>
            {d}
          </span>
        ))}
        {weeks.map((days, w) => {
          const first = days[0]!
          const showMonth = w === 0 || parseLocalDate(first).getMonth() !== parseLocalDate(addDays(first, -7)).getMonth()
          return (
            <div key={first} role="row" className="contents">
              <span className="text-[11px] font-medium text-muted">{showMonth ? monthFmt.format(parseLocalDate(days.find((d) => parseLocalDate(d).getDate() <= 7) ?? first)) : ''}</span>
              {days.map((d) => {
                const entry = byDate.get(d)
                const future = d > now
                const outside = d < goal.startDate || d > goal.deadline
                const disabled = future || outside || readOnly || pending !== null
                const isToday = d === now
                return (
                  <div key={d} role="gridcell" className="grid place-items-center">
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => toggle(d)}
                      aria-pressed={!!entry}
                      aria-label={`${longFmt.format(parseLocalDate(d))}${isToday ? ' (hoy)' : ''}: ${entry ? 'hecho' : future ? 'próximamente' : 'sin marcar'}`}
                      title={entry?.source ? sourceTitle(entry.source.type) : undefined}
                      className={cn(
                        'relative grid size-8 place-items-center rounded-full transition active:scale-90 sm:size-9',
                        entry ? 'text-white dark:text-background' : future || outside ? 'bg-surface-2/60' : 'border-[1.5px] border-muted/35 hover:border-foreground/60',
                        isToday && 'ring-2 ring-foreground ring-offset-2 ring-offset-surface',
                        (future || outside) && 'opacity-50',
                        pending === d && 'animate-shimmer',
                      )}
                      style={entry ? { background: color } : undefined}
                    >
                      {entry && <Check className="size-3.5" strokeWidth={3.2} />}
                      {entry?.source && <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full border-2 border-surface bg-foreground/70" aria-hidden />}
                    </button>
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>
      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-[11.5px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded-full" style={{ background: color }} /> Hecho
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="relative size-3 rounded-full" style={{ background: color }}>
            <span className="absolute -right-0.5 -top-0.5 size-1.5 rounded-full bg-foreground/70" />
          </span>{' '}
          Desde un plan o tarjeta
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded-full ring-2 ring-foreground ring-offset-1 ring-offset-surface" /> Hoy
        </span>
      </div>
      {entries.isPending && <span className="sr-only">Cargando</span>}
      <span className="sr-only">{`Del ${shortDate(start)} al ${shortDate(end)}`}</span>
    </Card>
  )
}

/** Check-ins, newest first. Linked ones say where they came from and can only be undone there. */
export function CheckInList({ goal }: { goal: HabitGoal }) {
  const entries = useEntries(goal.id)
  const undo = useUndoCheckIn()
  const [all, setAll] = useState(false)
  const list = [...(entries.data ?? [])].reverse()
  const shown = all ? list : list.slice(0, 12)
  const readOnly = goal.status === 'archived'

  return (
    <section>
      <SectionTitle>Registros</SectionTitle>
      <Card className="p-2">
        {entries.isPending ? (
          <LoadingState rows={2} className="p-2" />
        ) : list.length === 0 ? (
          <p className="px-3 py-5 text-center text-sm text-muted">Aún no hay registros. El primero planta la semilla. 🌱</p>
        ) : (
          <ul>
            {shown.map((e: ProgressEntry) => (
              <li key={e.id} className="flex items-center gap-3 rounded-2xl px-3 py-2.5">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-good-soft text-good">
                  <Check className="size-4" strokeWidth={3} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-semibold">{relativeDay(e.date)}</div>
                  {e.note && <div className="truncate text-[12.5px] text-muted">{e.note}</div>}
                  {e.source && <EntrySourceLine source={e.source} />}
                </div>
                {!e.source && !readOnly && (
                  <button
                    type="button"
                    aria-label={`Deshacer el registro del ${shortDate(e.date)}`}
                    title="Deshacer"
                    disabled={undo.isPending}
                    onClick={() => undo.mutate({ goalId: goal.id, date: e.date })}
                    className="grid size-9 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-foreground"
                  >
                    <RotateCcw className="size-4" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {list.length > shown.length && (
          <button type="button" onClick={() => setAll(true)} className="w-full rounded-2xl py-2.5 text-[13px] font-semibold text-muted hover:bg-surface-2 hover:text-foreground">
            Ver los {list.length}
          </button>
        )}
      </Card>
    </section>
  )
}
