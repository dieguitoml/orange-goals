import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { ChevronDown, Repeat, Trash } from 'lucide-react'
import { dayOfWeek, type Plan, type PlanRepeat, type PlanType } from '@backend'
import { useContent, useCreatePlan, useDeletePlan, useUpdatePlan } from '@/services/queries'
import { Sheet } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/dialog'
import { Field, FieldError, Input, Textarea } from '@/components/ui/input'
import { SegmentedControl } from '@/components/ui/segmented'
import { GoalPicker } from '@/components/content/GoalPicker'
import { PLAN_META, PLAN_TYPES, WEEKDAY_CHIPS } from '@/lib/plans'
import { STAGE_META } from '@/lib/content'
import { fieldErrors } from '@/lib/errors'
import { Emoji } from '@/lib/emoji'
import { cn } from '@/lib/utils'

const orNull = (s: string) => (s.trim() ? s : null)
const orUndef = (s: string) => (s.trim() ? s : undefined)

/** Create (no `plan`) or edit a plan. Edits to a repeating plan apply to the whole series. */
export function PlanFormSheet({ plan, defaultDate, onClose }: { plan?: Plan; defaultDate: string; onClose: () => void }) {
  const editing = !!plan
  const create = useCreatePlan()
  const update = useUpdatePlan()
  const del = useDeletePlan()
  const content = useContent()

  const [title, setTitle] = useState(plan?.title ?? '')
  const [date, setDate] = useState(plan?.date ?? defaultDate)
  const [time, setTime] = useState(plan?.time ?? '')
  const [endTime, setEndTime] = useState(plan?.endTime ?? '')
  const [type, setType] = useState<PlanType>(plan?.type ?? 'plan')
  const [note, setNote] = useState(plan?.note ?? '')
  const [repeats, setRepeats] = useState(!!plan?.repeat)
  const [weekdays, setWeekdays] = useState<number[]>(plan?.repeat?.weekdays ?? [dayOfWeek(plan?.date ?? defaultDate)])
  const [until, setUntil] = useState(plan?.repeat?.until ?? '')
  const [goalId, setGoalId] = useState(plan?.goalId ?? '')
  const [contentId, setContentId] = useState(plan?.contentId ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [confirmDelete, setConfirmDelete] = useState(false)
  const busy = create.isPending || update.isPending

  const cards = (content.data ?? []).filter((c) => (c.stage !== 'posted' && c.stage !== 'discarded') || c.id === contentId)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const local: Record<string, string> = {}
    if (repeats && weekdays.length === 0) local['repeat.weekdays'] = 'Elige al menos un día'
    if (endTime && !time) local.time = 'Añade también la hora de inicio'
    if (Object.keys(local).length) return setErrors(local)
    setErrors({})
    const repeat: PlanRepeat | undefined = repeats ? { weekdays: [...weekdays].sort(), ...(until ? { until } : {}) } : undefined
    try {
      if (plan) {
        await update.mutateAsync({
          id: plan.id,
          patch: {
            title,
            date,
            time: time || null,
            endTime: endTime || null,
            type,
            note: orNull(note),
            repeat: repeat ?? null,
            goalId: goalId || null,
            contentId: contentId || null,
          },
        })
        toast.success('Plan guardado')
      } else {
        await create.mutateAsync({
          title,
          date,
          type,
          ...(time ? { time } : {}),
          ...(endTime ? { endTime } : {}),
          note: orUndef(note),
          repeat,
          ...(goalId ? { goalId } : {}),
          ...(contentId ? { contentId } : {}),
        })
        toast.success(`${PLAN_META[type].emoji} Plan añadido`)
      }
      onClose()
    } catch (err) {
      const fe = fieldErrors(err)
      if (fe) setErrors(fe)
    }
  }

  const toggleDay = (d: number) => setWeekdays((w) => (w.includes(d) ? w.filter((x) => x !== d) : [...w, d]))
  const known = new Set(['title', 'date', 'time', 'endTime', 'type', 'note', 'goalId', 'contentId', 'repeat.weekdays', 'repeat.until', 'repeat'])
  const otherError = errors._form ?? Object.entries(errors).find(([k]) => !known.has(k))?.[1]

  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={editing ? 'Editar plan' : 'Nuevo plan'}
      description={editing && plan.repeat ? 'Los cambios se aplican a toda la serie.' : editing ? undefined : 'Gimnasio, una cita, un plan: algo para un día.'}
      footer={
        <Button type="submit" form="plan-form" size="lg" className="w-full" disabled={busy || !title.trim()}>
          {editing ? (plan.repeat ? 'Guardar toda la serie' : 'Guardar cambios') : 'Añadir plan'}
        </Button>
      }
    >
      <form id="plan-form" onSubmit={submit} className="flex flex-col gap-5 pt-2" noValidate>
        <Field label="Título" htmlFor="p-title" error={errors.title}>
          <Input id="p-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Gimnasio" aria-invalid={!!errors.title} autoComplete="off" autoFocus={!editing} />
        </Field>

        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-muted">Tipo</span>
          <SegmentedControl<PlanType>
            label="Tipo"
            stacked
            value={type}
            onChange={setType}
            options={PLAN_TYPES.map((t) => ({ value: t, label: PLAN_META[t].label, icon: <Emoji>{PLAN_META[t].emoji}</Emoji> }))}
          />
          <FieldError>{errors.type}</FieldError>
        </div>

        <Field label={repeats ? 'Primer día' : 'Fecha'} htmlFor="p-date" error={errors.date}>
          <Input id="p-date" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-invalid={!!errors.date} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Hora (opcional)" htmlFor="p-time" error={errors.time}>
            <Input id="p-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-invalid={!!errors.time} className="min-w-0" />
          </Field>
          <Field label="Termina (opcional)" htmlFor="p-end" error={errors.endTime}>
            <Input id="p-end" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} aria-invalid={!!errors.endTime} className="min-w-0" />
          </Field>
        </div>

        <div className="rounded-2xl bg-surface p-4">
          <label className="flex cursor-pointer items-center gap-3">
            <Repeat className="size-4 text-muted" aria-hidden />
            <span className="flex-1 text-[15px] font-medium">Repetir cada semana</span>
            <input type="checkbox" className="peer sr-only" checked={repeats} onChange={(e) => setRepeats(e.target.checked)} />
            <span
              aria-hidden
              className={cn('relative h-7 w-12 rounded-full transition-colors peer-focus-visible:ring-4 peer-focus-visible:ring-primary/20', repeats ? 'bg-ink' : 'bg-track')}
            >
              <span className={cn('absolute top-1 size-5 rounded-full bg-surface shadow transition-all', repeats ? 'left-6' : 'left-1')} />
            </span>
          </label>
          {repeats && (
            <div className="mt-3 space-y-3">
              <div role="group" aria-label="Repetir los" className="flex gap-1.5">
                {WEEKDAY_CHIPS.map((c) => {
                  const on = weekdays.includes(c.value)
                  return (
                    <button
                      key={c.value}
                      type="button"
                      aria-pressed={on}
                      aria-label={c.label}
                      onClick={() => toggleDay(c.value)}
                      className={cn(
                        'h-10 flex-1 rounded-full text-[14px] font-semibold transition active:scale-95',
                        on ? 'bg-ink text-ink-foreground' : 'bg-surface-2 text-foreground/80 hover:text-foreground',
                      )}
                    >
                      {c.short}
                    </button>
                  )
                })}
              </div>
              <FieldError>{errors['repeat.weekdays'] ?? errors.repeat}</FieldError>
              <Field label="Hasta (opcional)" htmlFor="p-until" error={errors['repeat.until']}>
                <div className="flex gap-2">
                  <Input id="p-until" type="date" min={date} value={until} onChange={(e) => setUntil(e.target.value)} className="flex-1" />
                  {until && (
                    <Button type="button" variant="ghost" onClick={() => setUntil('')}>
                      Quitar
                    </Button>
                  )}
                </div>
              </Field>
            </div>
          )}
        </div>

        <Field label="Nota" htmlFor="p-note" error={errors.note}>
          <Textarea id="p-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Lun pierna · Mié empuje · Vie tirón" />
        </Field>

        <Field label="Cuenta para" htmlFor="p-goal" error={errors.goalId} hint="Al marcarlo cuenta para un hábito o suma +1.">
          <GoalPicker id="p-goal" value={goalId} onChange={setGoalId} invalid={!!errors.goalId} />
        </Field>

        <Field label="Tarjeta de contenido" htmlFor="p-content" error={errors.contentId} hint="Al abrir el plan desde Hoy se abre esta tarjeta.">
          <div className="relative">
            <select
              id="p-content"
              value={contentId}
              onChange={(e) => setContentId(e.target.value)}
              aria-invalid={!!errors.contentId}
              className="h-12 w-full appearance-none rounded-2xl border border-transparent bg-surface-2/70 pl-4 pr-10 text-base text-foreground outline-none focus:border-primary focus:ring-4 focus:ring-primary/15"
            >
              <option value="">Sin tarjeta</option>
              {cards.map((c) => (
                <option key={c.id} value={c.id}>
                  {STAGE_META[c.stage].emoji} {c.title}
                </option>
              ))}
            </select>
            <ChevronDown aria-hidden className="pointer-events-none absolute right-4 top-1/2 size-4 -translate-y-1/2 text-muted" />
          </div>
        </Field>

        <FieldError>{otherError}</FieldError>
      </form>

      {plan && (
        <div className="mt-8 pb-2">
          <Button variant="danger" onClick={() => setConfirmDelete(true)}>
            <Trash className="size-4" /> {plan.repeat ? 'Borrar la serie' : 'Borrar plan'}
          </Button>
          <ConfirmDialog
            open={confirmDelete}
            onOpenChange={setConfirmDelete}
            title={plan.repeat ? '¿Borrar este plan que se repite?' : '¿Borrar este plan?'}
            description={
              plan.repeat
                ? `Se borran todos los «${plan.title}», con sus marcas${plan.goalId ? ' y los registros que contaron' : ''}.`
                : `Se borrará «${plan.title}»${plan.goalId ? ', con lo que sumó a su meta' : ''}.`
            }
            confirmLabel="Borrar"
            destructive
            busy={del.isPending}
            onConfirm={() => {
              setConfirmDelete(false)
              onClose()
              del.mutate(plan.id)
            }}
          />
        </div>
      )}
    </Sheet>
  )
}
