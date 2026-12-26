import { useEffect, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { addDays, isValidLocalDate, parseLocalDate, toLocalDate, today, type LocalDate, type PlanOccurrence } from '@backend'
import { usePlan, usePlans } from '@/services/queries'
import { PageHeader } from '@/components/PageHeader'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { SegmentedControl } from '@/components/ui/segmented'
import { ErrorState, LoadingState } from '@/components/States'
import { PlanRow } from '@/components/calendar/PlanRow'
import { PlanFormSheet } from '@/components/calendar/PlanFormSheet'
import { useGoalTitles } from '@/components/calendar/hooks'
import { PLAN_META, weekStart } from '@/lib/plans'
import { Emoji } from '@/lib/emoji'
import { cn } from '@/lib/utils'

type View = 'week' | 'month'

const monthTitle = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' })
const dayShort = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' })
const weekdayLong = new Intl.DateTimeFormat('es-ES', { weekday: 'long' })
const weekdayShort = new Intl.DateTimeFormat('es-ES', { weekday: 'short' })
const dayTitle = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })
/** Spanish month and weekday names are lowercase; capitalise them when they start a title. */
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

const firstOfMonth = (d: LocalDate, delta = 0) => {
  const x = parseLocalDate(d)
  return toLocalDate(new Date(x.getFullYear(), x.getMonth() + delta, 1))
}

/** Phones start on the week view; wider screens on the month. */
const defaultView = (): View => (typeof window !== 'undefined' && window.matchMedia('(min-width: 640px)').matches ? 'month' : 'week')

/**
 * Month and week views of plans. URL params: `view`, `date` (the day the view is anchored on),
 * `day` (open that day's sheet), `plan` (edit a plan), `new=1` (new plan on `date`).
 */
export function CalendarScreen() {
  const [params, setParams] = useSearchParams()
  const now = today()
  const view: View = params.get('view') === 'month' ? 'month' : params.get('view') === 'week' ? 'week' : defaultView()
  const anchor = isValidLocalDate(params.get('date')) ? (params.get('date') as LocalDate) : now
  const daySheet = isValidLocalDate(params.get('day')) ? (params.get('day') as LocalDate) : null
  const editId = params.get('plan')
  const creating = params.get('new') === '1'

  const [start, end] = useMemo(() => {
    if (view === 'week') {
      const s = weekStart(anchor)
      return [s, addDays(s, 6)]
    }
    const s = weekStart(firstOfMonth(anchor))
    return [s, addDays(s, 41)]
  }, [view, anchor])
  const plans = usePlans(start, end)
  const goalTitles = useGoalTitles()

  const set = (changes: Record<string, string | null>) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p)
        for (const [k, v] of Object.entries(changes)) {
          if (v === null) next.delete(k)
          else next.set(k, v)
        }
        return next
      },
      { replace: true },
    )

  const byDay = useMemo(() => {
    const m = new Map<LocalDate, PlanOccurrence[]>()
    for (const o of plans.data ?? []) m.set(o.date, [...(m.get(o.date) ?? []), o])
    return m
  }, [plans.data])

  const step = (dir: -1 | 1) => set({ date: view === 'week' ? addDays(anchor, dir * 7) : firstOfMonth(anchor, dir) })
  const title =
    view === 'week'
      ? `${dayShort.format(parseLocalDate(start))} – ${dayShort.format(parseLocalDate(end))}`
      : cap(monthTitle.format(parseLocalDate(firstOfMonth(anchor))))
  const showingToday = now >= start && now <= end && (view === 'week' || firstOfMonth(anchor) === firstOfMonth(now))

  return (
    <div className="animate-fade-up">
      <PageHeader eyebrow="Tus planes" title="Calendario" />

      <div className="mb-6 flex flex-wrap items-center gap-2">
        <SegmentedControl<View>
          label="Vista"
          value={view}
          onChange={(v) => set({ view: v })}
          options={[
            { value: 'week', label: 'Semana' },
            { value: 'month', label: 'Mes' },
          ]}
          className="w-44"
        />
        <div className="ml-auto flex items-center gap-1">
          {!showingToday && (
            <Button variant="soft" size="sm" onClick={() => set({ date: now })}>
              Hoy
            </Button>
          )}
          <button type="button" aria-label={view === 'week' ? 'Semana anterior' : 'Mes anterior'} onClick={() => step(-1)} className="grid size-10 place-items-center rounded-full bg-surface active:scale-95">
            <ChevronLeft className="size-[18px]" />
          </button>
          <button type="button" aria-label={view === 'week' ? 'Semana siguiente' : 'Mes siguiente'} onClick={() => step(1)} className="grid size-10 place-items-center rounded-full bg-surface active:scale-95">
            <ChevronRight className="size-[18px]" />
          </button>
        </div>
      </div>
      <h2 className="mb-4 font-display text-[19px] font-medium tracking-tight" aria-live="polite">
        {title}
      </h2>

      {plans.isPending ? (
        <LoadingState rows={4} />
      ) : plans.isError ? (
        <ErrorState error={plans.error} onRetry={() => void plans.refetch()} />
      ) : view === 'week' ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {Array.from({ length: 7 }, (_, i) => addDays(start, i)).map((d) => {
            const list = byDay.get(d) ?? []
            const isToday = d === now
            return (
              <Card key={d} className={cn('p-3', isToday && 'ring-2 ring-primary/60')}>
                <div className="flex items-center gap-2 px-1.5 pb-1">
                  <button type="button" onClick={() => set({ day: d })} className="flex min-w-0 flex-1 items-baseline gap-2 rounded-xl text-left">
                    <span className={cn('tabular text-[20px] font-semibold leading-none', isToday ? 'text-foreground' : 'text-foreground/85')}>{parseLocalDate(d).getDate()}</span>
                    <span className="text-[13.5px] font-medium text-muted">
                      {weekdayLong.format(parseLocalDate(d))}
                      {isToday && ' · hoy'}
                    </span>
                  </button>
                  <button type="button" aria-label={`Añadir un plan el ${dayTitle.format(parseLocalDate(d))}`} onClick={() => set({ new: '1', date: d })} className="grid size-8 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-foreground">
                    <Plus className="size-4" />
                  </button>
                </div>
                {list.length === 0 ? (
                  <p className="px-1.5 pb-1.5 text-[13px] text-muted/80">Nada planeado</p>
                ) : (
                  <ul>
                    {list.map((o) => (
                      <li key={`${o.plan.id}|${o.date}`}>
                        <PlanRow occ={o} compact goalTitle={o.plan.goalId ? goalTitles.get(o.plan.goalId) : undefined} onOpen={() => set({ plan: o.plan.id })} />
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            )
          })}
        </div>
      ) : (
        <MonthGrid start={start} month={parseLocalDate(firstOfMonth(anchor)).getMonth()} byDay={byDay} onDay={(d) => set({ day: d })} />
      )}

      <Legend />

      {daySheet && (
        <DaySheet
          date={daySheet}
          goalTitles={goalTitles}
          onClose={() => set({ day: null })}
          onEdit={(id) => set({ plan: id, day: null })}
          onAdd={() => set({ day: null, new: '1', date: daySheet })}
        />
      )}
      {editId && <EditPlan id={editId} onClose={() => set({ plan: null })} />}
      {creating && <PlanFormSheet key={`new-${anchor}`} defaultDate={anchor} onClose={() => set({ new: null })} />}
    </div>
  )
}

function MonthGrid({ start, month, byDay, onDay }: { start: LocalDate; month: number; byDay: Map<LocalDate, PlanOccurrence[]>; onDay: (d: LocalDate) => void }) {
  const now = today()
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i))
  return (
    <Card className="p-2 sm:p-3">
      <div className="grid grid-cols-7 gap-1 pb-1">
        {days.slice(0, 7).map((d) => (
          <span key={d} className="text-center text-[11.5px] font-semibold text-muted">
            {weekdayShort.format(parseLocalDate(d))}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((d) => {
          const date = parseLocalDate(d)
          const list = byDay.get(d) ?? []
          const inMonth = date.getMonth() === month
          const isToday = d === now
          return (
            <button
              key={d}
              type="button"
              onClick={() => onDay(d)}
              aria-label={`${dayTitle.format(date)}: ${list.length ? `${list.length} plan${list.length === 1 ? '' : 'es'}` : 'nada planeado'}`}
              className={cn(
                'flex min-h-14 flex-col items-center gap-1 rounded-2xl px-0.5 py-1.5 transition hover:bg-surface-2 sm:min-h-20',
                !inMonth && 'opacity-40',
              )}
            >
              <span className={cn('tabular grid size-7 place-items-center rounded-full text-[13.5px] font-semibold', isToday && 'bg-ink text-ink-foreground')}>{date.getDate()}</span>
              <span className="flex max-w-full flex-wrap justify-center gap-[3px]" aria-hidden>
                {list.slice(0, 4).map((o) => (
                  <span key={o.plan.id} className={cn('size-1.5 rounded-full sm:size-2', o.skipped && 'opacity-35')} style={{ background: PLAN_META[o.plan.type].tint }} />
                ))}
                {list.length > 4 && <span className="text-[9px] leading-none text-muted">+{list.length - 4}</span>}
              </span>
              <span className="hidden w-full space-y-0.5 sm:block">
                {list.slice(0, 2).map((o) => (
                  <span key={o.plan.id} className={cn('block truncate px-1 text-left text-[11px] leading-tight text-foreground/75', o.done && 'line-through opacity-60')}>
                    {o.plan.time ? `${o.plan.time} ` : ''}
                    {o.plan.title}
                  </span>
                ))}
              </span>
            </button>
          )
        })}
      </div>
    </Card>
  )
}

function Legend() {
  return (
    <div className="mt-6 flex flex-wrap gap-x-4 gap-y-1.5 px-1 text-[12px] text-muted">
      {Object.values(PLAN_META).map((m) => (
        <span key={m.label} className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full" style={{ background: m.tint }} />
          <Emoji className="text-[12px]">{m.emoji}</Emoji> {m.label}
        </span>
      ))}
    </div>
  )
}

/** One day's occurrences with tick and skip, plus "Añadir plan". */
function DaySheet({
  date,
  goalTitles,
  onClose,
  onEdit,
  onAdd,
}: {
  date: LocalDate
  goalTitles: Map<string, string>
  onClose: () => void
  onEdit: (planId: string) => void
  onAdd: () => void
}) {
  const plans = usePlans(date, date)
  const list = plans.data?.filter((o) => o.date === date) ?? []
  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={cap(dayTitle.format(parseLocalDate(date)))}
      description={date === today() ? 'Hoy' : date < today() ? 'Día pasado: marca lo que hiciste.' : 'Podrás marcarlos ese mismo día.'}
      footer={
        <Button size="lg" className="w-full" onClick={onAdd}>
          <Plus className="size-5" /> Añadir plan
        </Button>
      }
    >
      {plans.isPending ? (
        <LoadingState rows={2} className="pt-2" />
      ) : list.length === 0 ? (
        <p className="px-3 py-10 text-center text-sm text-muted">Nada planeado para este día. Un buen momento para descansar 🌷</p>
      ) : (
        <ul className="space-y-2 pt-1">
          {list.map((o) => (
            <li key={o.plan.id} className="rounded-2xl bg-surface">
              <PlanRow occ={o} showSkip goalTitle={o.plan.goalId ? goalTitles.get(o.plan.goalId) : undefined} onOpen={() => onEdit(o.plan.id)} />
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  )
}

function EditPlan({ id, onClose }: { id: string; onClose: () => void }) {
  const plan = usePlan(id)
  const gone = plan.isError
  useEffect(() => {
    if (gone) onClose()
  }, [gone, onClose])
  if (!plan.data) return null
  return <PlanFormSheet key={`${plan.data.id}-${plan.data.updatedAt}`} plan={plan.data} defaultDate={plan.data.date} onClose={onClose} />
}
