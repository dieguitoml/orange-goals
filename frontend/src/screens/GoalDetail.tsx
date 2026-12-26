import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Archive, ArchiveArrowUp, CalendarClock, Check, ChevronDown, ChevronUp, CircleCheck, Flag, Pencil, Plus, RotateCcw, Trash } from 'lucide-react'
import { isDataError, toLocalDate, today, type Area, type Goal, type GoalProgress, type MilestoneGoal, type NumericGoal, type ProgressEntry } from '@backend'
import {
  useAddMilestone,
  useAreas,
  useArchiveGoal,
  useDeleteEntry,
  useDeleteGoal,
  useEntries,
  useGoal,
  useGoalProgress,
  useGoalTrend,
  useLogProgress,
  useRemoveMilestone,
  useReorderMilestones,
  useToggleMilestone,
  useUpdateEntry,
  useUpdateGoal,
  useUpdateMilestone,
} from '@/services/queries'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Field, FieldError, Input } from '@/components/ui/input'
import { Sheet } from '@/components/ui/sheet'
import { ConfirmDialog } from '@/components/ui/dialog'
import { IconButton, PageHeader, SectionTitle } from '@/components/PageHeader'
import { ProgressRing, RingPercent } from '@/components/ProgressRing'
import { PaceChip } from '@/components/PaceChip'
import { TrendChart } from '@/components/TrendChart'
import { areaStyle } from '@/components/AreaBadge'
import { ErrorState, LoadingState } from '@/components/States'
import { EntrySourceLine } from '@/components/EntrySource'
import { CheckInCalendar, CheckInList, HabitHero } from '@/components/habits/HabitDetail'
import { GoalFormSheet } from './GoalFormSheet'
import { currentLabel, pct, relativeDay, remainingLabel, shortDate, withUnit } from '@/lib/format'
import { fieldErrors } from '@/lib/errors'
import { parseNumber } from '@/lib/numbers'
import { Emoji } from '@/lib/emoji'
import { cn } from '@/lib/utils'

export function GoalDetailScreen() {
  const { goalId = '' } = useParams()
  const goal = useGoal(goalId)
  const progress = useGoalProgress(goalId)
  const areas = useAreas()
  const notFound = [goal.error, progress.error].some((e) => isDataError(e) && e.code === 'NOT_FOUND')

  useEffect(() => {
    if (notFound) toast.error('Esa meta ya no existe.')
  }, [notFound])

  if (notFound) return <Navigate to="/" replace />
  if (goal.isPending || progress.isPending) return <LoadingState rows={4} className="pt-4" />
  if (goal.isError) return <ErrorState error={goal.error} onRetry={() => void goal.refetch()} />
  if (progress.isError) return <ErrorState error={progress.error} onRetry={() => void progress.refetch()} />
  const area = areas.data?.find((a) => a.id === goal.data.areaId)
  return <GoalDetail goal={goal.data} progress={progress.data} area={area} />
}

function GoalDetail({ goal, progress, area }: { goal: Goal; progress: GoalProgress; area?: Area }) {
  const [editing, setEditing] = useState(false)
  const color = area?.color ?? 'var(--primary)'
  const archived = goal.status === 'archived'

  return (
    <div className="animate-fade-up">
      <PageHeader
        back
        eyebrow={
          area && (
            <span className="inline-flex items-center gap-1.5">
              <Emoji>{area.emoji}</Emoji>
              {area.name}
              {archived && <span className="rounded-full bg-neutral-soft px-2 py-0.5 text-[11px] font-semibold">Archivada</span>}
            </span>
          )
        }
        title={goal.title}
        actions={
          <IconButton label="Editar meta" onClick={() => setEditing(true)}>
            <Pencil className="size-[17px]" />
          </IconButton>
        }
      />

      {goal.why && (
        <blockquote className="-mt-1 mb-6 border-l-2 pl-3 text-[15px] italic leading-relaxed text-muted" style={{ borderColor: color }}>
          {goal.why}
        </blockquote>
      )}

      {goal.kind === 'habit' ? (
        <>
          <div className="grid gap-4 lg:grid-cols-2 lg:gap-5">
            <HabitHero goal={goal} progress={progress} area={area} />
            <CheckInCalendar goal={goal} color={color} />
          </div>
          <div className="mt-4">
            <TrendCard goal={goal} color={color} />
          </div>
          <div className="mt-8">
            <CheckInList goal={goal} />
          </div>
        </>
      ) : (
      <>
      <div className="grid gap-4 lg:grid-cols-2 lg:gap-5">
        <section style={areaStyle(area)} className="area-tint flex items-center gap-5 rounded-[32px] p-5 [--tint-strength:30%] dark:[--tint-strength:18%]">
          <ProgressRing
            value={progress.percent}
            expected={progress.expectedPercent}
            size={140}
            stroke={8}
            color={color}
            trackColor="color-mix(in oklab, var(--surface) 70%, transparent)"
          >
            <RingPercent value={progress.percent} className="text-[44px]" />
          </ProgressRing>
          <div className="min-w-0 flex-1 space-y-2">
            <PaceChip goal={goal} progress={progress} />
            <p className="tabular text-[15px] font-semibold leading-snug">{currentLabel(goal, progress)}</p>
            <ul className="space-y-1 text-[12.5px] text-foreground/65">
              <li className="flex items-center gap-1.5">
                <Flag className="size-3.5 shrink-0" aria-hidden /> {remainingLabel(goal, progress)}
              </li>
              <li className="tabular">Previsto para hoy: {pct(progress.expectedPercent)}</li>
              {progress.projectedFinish && (
                <li className="flex items-center gap-1.5">
                  <CalendarClock className="size-3.5 shrink-0" aria-hidden /> Acabas ~{shortDate(progress.projectedFinish)}
                </li>
              )}
              <li>Fecha límite: {shortDate(goal.deadline)}</li>
            </ul>
          </div>
        </section>

        {goal.kind === 'numeric' && !archived ? <QuickLog goal={goal} /> : <TrendCard goal={goal} color={color} />}
      </div>

      {goal.kind === 'numeric' && !archived && (
        <div className="mt-4">
          <TrendCard goal={goal} color={color} />
        </div>
      )}

      <div className="mt-8">
        {goal.kind === 'numeric' ? <EntriesList goal={goal} /> : <MilestoneList goal={goal} color={color} readOnly={archived} />}
      </div>
      </>
      )}

      <GoalActions goal={goal} progress={progress} />

      <GoalFormSheet open={editing} onOpenChange={setEditing} goal={goal} key={editing ? `edit-${goal.updatedAt}` : 'closed'} />
    </div>
  )
}

function TrendCard({ goal, color }: { goal: Goal; color: string }) {
  const trend = useGoalTrend(goal.id)
  return (
    <Card>
      <h2 className="mb-4 font-display text-[17px] font-medium tracking-tight">Real vs. previsto</h2>
      {trend.isPending ? (
        <div className="h-48 animate-shimmer rounded-2xl bg-surface-2" />
      ) : trend.isError ? (
        <p className="text-sm text-muted">No se ha podido cargar la evolución.</p>
      ) : (
        <TrendChart goal={goal} points={trend.data} color={color} />
      )}
    </Card>
  )
}

// ── Numeric ──────────────────────────────────────────────────────────────

function QuickLog({ goal }: { goal: NumericGoal }) {
  const log = useLogProgress()
  const isSum = goal.aggregation === 'sum'
  const [value, setValue] = useState('')
  const [date, setDate] = useState(today())
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})

  async function submit(e: FormEvent) {
    e.preventDefault()
    const v = parseNumber(value)
    if (v === null) return setErrors({ value: 'Escribe un número' })
    setErrors({})
    try {
      await log.mutateAsync({ goalId: goal.id, input: { value: v, date, ...(note.trim() ? { note } : {}) } })
      toast.success(isSum ? `Sumado ${v > 0 ? '+' : ''}${withUnit(v, goal.unit)} ✿` : `Actualizado a ${withUnit(v, goal.unit)}`)
      setValue('')
      setNote('')
      setDate(today())
    } catch (err) {
      const fe = fieldErrors(err)
      if (fe) setErrors(fe)
    }
  }

  return (
    <Card>
      <h2 className="font-display text-[17px] font-medium tracking-tight">{isSum ? 'Apuntar progreso' : 'Actualizar el valor actual'}</h2>
      <p className="mt-0.5 text-[12.5px] text-muted">
        {isSum ? '¿Cuánto has avanzado? Se suma a tu total.' : '¿Cuál es el valor ahora? Sustituye al anterior.'}
      </p>
      <form onSubmit={submit} className="mt-5 space-y-3" noValidate>
        <div className="flex gap-2">
          <div className="relative flex-1">
            {isSum && <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[17px] text-muted">+</span>}
            <Input
              aria-label={isSum ? `Cantidad que sumar, en ${goal.unit}` : `Valor actual, en ${goal.unit}`}
              inputMode="decimal"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={isSum ? '8' : '2900'}
              aria-invalid={!!errors.value}
              className={cn('pr-16 text-[18px] font-medium tabular', isSum && 'pl-8')}
            />
            <span className="pointer-events-none absolute right-4 top-1/2 max-w-14 -translate-y-1/2 truncate text-[15px] text-muted">{goal.unit}</span>
          </div>
          <Button type="submit" size="lg" disabled={log.isPending || !value.trim()} className="rounded-2xl">
            {isSum ? 'Sumar' : 'Actualizar'}
          </Button>
        </div>
        <FieldError>{errors.value}</FieldError>
        <div className="grid grid-cols-[auto_1fr] gap-2">
          <Input
            type="date"
            aria-label="Fecha"
            value={date}
            max={today()}
            onChange={(e) => setDate(e.target.value || today())}
            aria-invalid={!!errors.date}
            className="h-10 w-[9.5rem] rounded-xl px-3 text-[15px]"
          />
          <Input aria-label="Nota (opcional)" placeholder="Nota (opcional)" value={note} onChange={(e) => setNote(e.target.value)} className="h-10 rounded-xl px-3 text-[15px]" />
        </div>
        <FieldError>{errors.date ?? errors.note ?? errors._form}</FieldError>
      </form>
    </Card>
  )
}

function EntriesList({ goal }: { goal: NumericGoal }) {
  const entries = useEntries(goal.id)
  const del = useDeleteEntry()
  const [editing, setEditing] = useState<ProgressEntry | null>(null)
  const [deleting, setDeleting] = useState<ProgressEntry | null>(null)
  const list = [...(entries.data ?? [])].reverse() // backend: oldest first
  const isSum = goal.aggregation === 'sum'
  const label = (e: ProgressEntry) => (isSum ? `${e.value > 0 ? '+' : ''}${withUnit(e.value, goal.unit)}` : withUnit(e.value, goal.unit))

  return (
    <section>
      <SectionTitle>{isSum ? 'Registros' : 'Valores'}</SectionTitle>
      <Card className="p-2">
        {entries.isPending ? (
          <LoadingState rows={2} className="p-2" />
        ) : list.length === 0 ? (
          <p className="px-3 py-5 text-center text-sm text-muted">Aún no has apuntado nada. El primer paso es el más bonito 🌸</p>
        ) : (
          <ul>
            {list.map((e) => (
              <li key={e.id} className="flex items-center gap-3 rounded-2xl px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="tabular text-[15px] font-semibold">{label(e)}</div>
                  <div className="truncate text-[12.5px] text-muted">
                    {relativeDay(e.date)}
                    {e.note ? ` · ${e.note}` : ''}
                  </div>
                  {e.source && <EntrySourceLine source={e.source} />}
                </div>
                {!e.source && (
                  <>
                    <button type="button" aria-label="Editar registro" onClick={() => setEditing(e)} className="grid size-9 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-foreground">
                      <Pencil className="size-4" />
                    </button>
                    <button type="button" aria-label="Borrar registro" onClick={() => setDeleting(e)} className="grid size-9 place-items-center rounded-full text-muted hover:bg-danger-soft hover:text-danger">
                      <Trash className="size-4" />
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
      {editing && <EntrySheet entry={editing} unit={goal.unit} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="¿Borrar este registro?"
        description={deleting ? `${label(deleting)} el ${shortDate(deleting.date)}` : undefined}
        confirmLabel="Borrar"
        destructive
        busy={del.isPending}
        onConfirm={() => deleting && del.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </section>
  )
}

function EntrySheet({ entry, unit, onClose }: { entry: ProgressEntry; unit: string; onClose: () => void }) {
  const update = useUpdateEntry()
  const [value, setValue] = useState(String(entry.value))
  const [date, setDate] = useState(entry.date)
  const [note, setNote] = useState(entry.note ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})

  async function submit(e: FormEvent) {
    e.preventDefault()
    const v = parseNumber(value)
    if (v === null) return setErrors({ value: 'Escribe un número' })
    try {
      await update.mutateAsync({ id: entry.id, patch: { value: v, date, note: note.trim() ? note : null } })
      onClose()
    } catch (err) {
      const fe = fieldErrors(err)
      if (fe) setErrors(fe)
    }
  }

  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title="Editar registro"
      footer={
        <Button type="submit" form="entry-form" size="lg" className="w-full" disabled={update.isPending}>
          Guardar
        </Button>
      }
    >
      <form id="entry-form" onSubmit={submit} className="flex flex-col gap-4 pt-2" noValidate>
        <Field label={`Valor (${unit})`} htmlFor="e-value" error={errors.value}>
          <Input id="e-value" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} aria-invalid={!!errors.value} />
        </Field>
        <Field label="Fecha" htmlFor="e-date" error={errors.date}>
          <Input id="e-date" type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} aria-invalid={!!errors.date} />
        </Field>
        <Field label="Nota" htmlFor="e-note" error={errors.note}>
          <Input id="e-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Opcional" />
        </Field>
        <FieldError>{errors._form}</FieldError>
      </form>
    </Sheet>
  )
}

// ── Milestones ───────────────────────────────────────────────────────────

function MilestoneList({ goal, color, readOnly }: { goal: MilestoneGoal; color: string; readOnly: boolean }) {
  const toggle = useToggleMilestone()
  const reorder = useReorderMilestones()
  const remove = useRemoveMilestone()
  const add = useAddMilestone()
  const [editing, setEditing] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const ms = goal.milestones
  const now = today()

  const move = (i: number, dir: -1 | 1) => {
    const ids = ms.map((m) => m.id)
    const j = i + dir
    if (j < 0 || j >= ids.length) return
    ;[ids[i], ids[j]] = [ids[j]!, ids[i]!]
    reorder.mutate({ goalId: goal.id, ids })
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    try {
      await add.mutateAsync({ goalId: goal.id, input: { title, ...(dueDate ? { dueDate } : {}) } })
      setTitle('')
      setDueDate('')
      setErrors({})
    } catch (err) {
      const fe = fieldErrors(err)
      if (fe) setErrors(fe)
    }
  }

  const editingMs = ms.find((m) => m.id === editing)

  return (
    <section>
      <SectionTitle>Pasos</SectionTitle>
      <Card className="p-2">
        {ms.length === 0 && <p className="px-3 py-5 text-center text-sm text-muted">Aún no hay pasos. Añade el primero aquí abajo.</p>}
        <ol>
          {ms.map((m, i) => {
            const done = !!m.doneAt
            const overdue = !done && m.dueDate && m.dueDate < now
            return (
              <li key={m.id} className="flex items-center gap-2 rounded-2xl px-2 py-2">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={done}
                  aria-label={m.title}
                  disabled={readOnly || toggle.isPending}
                  onClick={() => toggle.mutate({ goalId: goal.id, id: m.id })}
                  className={cn(
                    'grid size-8 shrink-0 place-items-center rounded-full border-2 transition active:scale-90',
                    done ? 'border-transparent text-white dark:text-background' : 'border-muted/50 hover:border-foreground',
                  )}
                  style={done ? { background: color } : undefined}
                >
                  {done && <Check className="size-4" strokeWidth={3} />}
                </button>
                <div className="min-w-0 flex-1 px-1">
                  <div className={cn('text-[15px] leading-snug', done && 'text-muted line-through decoration-muted/50')}>{m.title}</div>
                  {(m.dueDate || m.doneAt) && (
                    <div className={cn('text-[12px]', overdue ? 'font-medium text-danger' : 'text-muted')}>
                      {done ? `Hecho · ${relativeDay(toLocalDate(new Date(m.doneAt!))).toLowerCase()}` : `Fecha: ${relativeDay(m.dueDate!).toLowerCase()}`}
                    </div>
                  )}
                </div>
                {!readOnly && (
                  <div className="flex shrink-0 items-center">
                    <SmallIcon label="Subir" disabled={i === 0 || reorder.isPending} onClick={() => move(i, -1)}>
                      <ChevronUp className="size-4" />
                    </SmallIcon>
                    <SmallIcon label="Bajar" disabled={i === ms.length - 1 || reorder.isPending} onClick={() => move(i, 1)}>
                      <ChevronDown className="size-4" />
                    </SmallIcon>
                    <SmallIcon label="Editar paso" onClick={() => setEditing(m.id)}>
                      <Pencil className="size-3.5" />
                    </SmallIcon>
                    <SmallIcon label="Quitar paso" danger onClick={() => remove.mutate({ goalId: goal.id, id: m.id })}>
                      <Trash className="size-3.5" />
                    </SmallIcon>
                  </div>
                )}
              </li>
            )
          })}
        </ol>
        {!readOnly && (
          <form onSubmit={submit} className="mt-2 px-2 pb-1 pt-2" noValidate>
            <div className="flex gap-2">
              <Input
                aria-label="Nuevo paso"
                placeholder="Añade un paso…"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                aria-invalid={!!errors.title}
                className="h-11 flex-1 rounded-xl"
              />
              <Input
                type="date"
                aria-label="Fecha (opcional)"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="h-11 w-[9.5rem] shrink-0 rounded-xl px-3 text-[15px]"
              />
              <Button type="submit" size="icon" aria-label="Añadir paso" disabled={add.isPending || !title.trim()} className="shrink-0">
                <Plus className="size-5" />
              </Button>
            </div>
            <FieldError>{errors.title ?? errors.dueDate ?? errors._form}</FieldError>
          </form>
        )}
      </Card>
      {editingMs && <MilestoneSheet goalId={goal.id} milestone={editingMs} onClose={() => setEditing(null)} />}
    </section>
  )
}

function SmallIcon({ label, onClick, disabled, danger, children }: { label: string; onClick: () => void; disabled?: boolean; danger?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'grid size-8 place-items-center rounded-full text-muted transition disabled:opacity-30',
        danger ? 'hover:bg-danger-soft hover:text-danger' : 'hover:bg-surface-2 hover:text-foreground',
      )}
    >
      {children}
    </button>
  )
}

function MilestoneSheet({ goalId, milestone, onClose }: { goalId: string; milestone: MilestoneGoal['milestones'][number]; onClose: () => void }) {
  const update = useUpdateMilestone()
  const [title, setTitle] = useState(milestone.title)
  const [dueDate, setDueDate] = useState(milestone.dueDate ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})

  async function submit(e: FormEvent) {
    e.preventDefault()
    try {
      await update.mutateAsync({ goalId, id: milestone.id, patch: { title, dueDate: dueDate || null } })
      onClose()
    } catch (err) {
      const fe = fieldErrors(err)
      if (fe) setErrors(fe)
    }
  }

  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title="Editar paso"
      footer={
        <Button type="submit" form="ms-form" size="lg" className="w-full" disabled={update.isPending}>
          Guardar
        </Button>
      }
    >
      <form id="ms-form" onSubmit={submit} className="flex flex-col gap-4 pt-2" noValidate>
        <Field label="Título" htmlFor="m-title" error={errors.title}>
          <Input id="m-title" value={title} onChange={(e) => setTitle(e.target.value)} aria-invalid={!!errors.title} />
        </Field>
        <Field label="Fecha (opcional)" htmlFor="m-due" error={errors.dueDate}>
          <div className="flex gap-2">
            <Input id="m-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="flex-1" />
            {dueDate && (
              <Button type="button" variant="ghost" onClick={() => setDueDate('')}>
                Quitar
              </Button>
            )}
          </div>
        </Field>
        <FieldError>{errors._form}</FieldError>
      </form>
    </Sheet>
  )
}

// ── Goal actions ─────────────────────────────────────────────────────────

function GoalActions({ goal, progress }: { goal: Goal; progress: GoalProgress }) {
  const navigate = useNavigate()
  const update = useUpdateGoal()
  const archive = useArchiveGoal()
  const del = useDeleteGoal()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const reached = progress.percent >= 100

  return (
    <section className="mt-12 flex flex-wrap gap-2">
      {goal.status === 'active' && (
        <Button variant={reached ? 'primary' : 'soft'} onClick={() => update.mutate({ id: goal.id, patch: { status: 'done' } }, { onSuccess: () => toast.success('¡Meta cumplida! 🎉') })}>
          <CircleCheck className="size-4" /> Marcar como hecha
        </Button>
      )}
      {goal.status === 'done' && (
        <Button variant="soft" onClick={() => update.mutate({ id: goal.id, patch: { status: 'active' } })}>
          <RotateCcw className="size-4" /> Reabrir
        </Button>
      )}
      {goal.status === 'archived' ? (
        <Button variant="soft" onClick={() => update.mutate({ id: goal.id, patch: { status: 'active' } }, { onSuccess: () => toast.success('Meta recuperada') })}>
          <ArchiveArrowUp className="size-4" /> Recuperar
        </Button>
      ) : (
        <Button variant="soft" disabled={archive.isPending} onClick={() => archive.mutate(goal.id, { onSuccess: () => navigate(-1) })}>
          <Archive className="size-4" /> Archivar
        </Button>
      )}
      <Button variant="danger" onClick={() => setConfirmDelete(true)}>
        <Trash className="size-4" /> Borrar
      </Button>
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="¿Borrar esta meta?"
        description={`Se borrarán «${goal.title}» y todo su progreso, y no se puede deshacer. Si quieres conservar el historial, mejor archívala.`}
        confirmLabel="Borrar"
        destructive
        busy={del.isPending}
        onConfirm={() => {
          setConfirmDelete(false)
          // Leave first, so the detail queries don't refetch a goal that no longer exists.
          navigate(`/area/${goal.areaId}`, { replace: true })
          del.mutate(goal.id)
        }}
      />
    </section>
  )
}
