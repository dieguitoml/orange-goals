import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, X } from 'lucide-react'
import type { Aggregation, Goal, GoalKind, GoalPatch, HabitFrequency } from '@backend'
import { Sheet } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Field, FieldError, Input, Textarea } from '@/components/ui/input'
import { SegmentedControl } from '@/components/ui/segmented'
import { areaStyle } from '@/components/AreaBadge'
import { useAreas, useCreateGoal, useGoals, useUpdateGoal } from '@/services/queries'
import { fieldErrors } from '@/lib/errors'
import { goalSuggestions, type GoalSuggestion } from '@/lib/goalSuggestions'
import { parseNumber } from '@/lib/numbers'
import { YEAR_END, YEAR_START } from '@/lib/format'
import { Emoji } from '@/lib/emoji'
import { cn } from '@/lib/utils'

type Step = { key: number; title: string; dueDate: string }
type Errors = Record<string, string>

/** "Nueva meta" (no `goal`) or "Editar meta" (with `goal`). */
export function GoalFormSheet({
  open,
  onOpenChange,
  defaultAreaId,
  goal,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  defaultAreaId?: string
  goal?: Goal
}) {
  const editing = !!goal
  const areas = useAreas()
  const goals = useGoals()
  const create = useCreateGoal()
  const update = useUpdateGoal()
  const navigate = useNavigate()

  const [areaId, setAreaId] = useState(goal?.areaId ?? defaultAreaId ?? '')
  const [kind, setKind] = useState<GoalKind>(goal?.kind ?? 'numeric')
  const [title, setTitle] = useState(goal?.title ?? '')
  const [why, setWhy] = useState(goal?.why ?? '')
  const [startDate, setStartDate] = useState(goal?.startDate ?? YEAR_START)
  const [deadline, setDeadline] = useState(goal?.deadline ?? YEAR_END)
  const num = goal?.kind === 'numeric' ? goal : undefined
  const [unit, setUnit] = useState(num?.unit ?? '')
  const [startValue, setStartValue] = useState(num ? String(num.startValue) : '')
  const [targetValue, setTargetValue] = useState(num ? String(num.targetValue) : '')
  const [aggregation, setAggregation] = useState<Aggregation>(num?.aggregation ?? 'sum')
  const habit = goal?.kind === 'habit' ? goal : undefined
  const [per, setPer] = useState<HabitFrequency['per']>(habit?.frequency.per ?? 'week')
  const [times, setTimes] = useState(habit?.frequency.per === 'week' ? habit.frequency.times : 3)
  const frequency: HabitFrequency = per === 'day' ? { per: 'day' } : { per: 'week', times }
  const [steps, setSteps] = useState<Step[]>([{ key: 0, title: '', dueDate: '' }])
  const [errors, setErrors] = useState<Errors>({})
  /** The title of the suggestion in use: they stay on screen until the user writes a title of their own. */
  const [picked, setPicked] = useState('')

  const effectiveArea = areaId || areas.data?.[0]?.id || ''
  const suggestions = !editing && title.trim() === picked ? goalSuggestions(effectiveArea, kind, goals.data?.map((g) => g.title)) : []

  /** Fills in the form; everything can still be changed. */
  function fillFrom(s: GoalSuggestion) {
    setPicked(s.title)
    setTitle(s.title)
    setErrors({})
    if (s.kind === 'numeric') {
      setUnit(s.unit)
      setStartValue('')
      setTargetValue(String(s.target))
      setAggregation(s.aggregation ?? 'sum')
    } else if (s.kind === 'habit') {
      setPer(s.frequency.per)
      if (s.frequency.per === 'week') setTimes(s.frequency.times)
    } else {
      setSteps((old) => s.steps.map((step, i) => ({ key: Math.max(...old.map((x) => x.key)) + 1 + i, title: step, dueDate: '' })))
    }
  }

  const busy = create.isPending || update.isPending

  async function submit(e: FormEvent) {
    e.preventDefault()
    const local: Errors = {}
    if (!effectiveArea) local.areaId = 'Elige un área'
    let sv: number | null = 0
    let tv: number | null = null
    if (kind === 'numeric') {
      sv = startValue.trim() === '' ? 0 : parseNumber(startValue)
      tv = parseNumber(targetValue)
      if (sv === null) local.startValue = 'Escribe un número'
      if (tv === null) local.targetValue = 'Escribe un número'
    }
    if (Object.keys(local).length) return setErrors(local)
    setErrors({})

    try {
      if (!editing) {
        const base = { areaId: effectiveArea, title, why: why.trim() || undefined, startDate, deadline }
        const created =
          kind === 'numeric'
            ? await create.mutateAsync({ ...base, kind, unit, startValue: sv ?? 0, targetValue: tv!, aggregation })
            : kind === 'habit'
              ? await create.mutateAsync({ ...base, kind, frequency })
              : await create.mutateAsync({
                ...base,
                kind,
                milestones: steps
                  .filter((s) => s.title.trim())
                  .map((s) => ({ title: s.title, ...(s.dueDate ? { dueDate: s.dueDate } : {}) })),
              })
        onOpenChange(false)
        navigate(`/goal/${created.id}`)
      } else {
        const patch: GoalPatch = { areaId: effectiveArea, title, why: why.trim() ? why : null, startDate, deadline }
        if (goal.kind === 'numeric') Object.assign(patch, { unit, startValue: sv ?? 0, targetValue: tv!, aggregation })
        if (goal.kind === 'habit') patch.frequency = frequency
        await update.mutateAsync({ id: goal.id, patch })
        onOpenChange(false)
      }
    } catch (err) {
      const fe = fieldErrors(err)
      if (fe) setErrors(fe)
    }
  }

  const stepError = (i: number) => errors[`milestones.${i}.title`] ?? errors[`milestones.${i}.dueDate`]

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? 'Editar meta' : 'Nueva meta'}
      description={editing ? undefined : kind === 'habit' ? 'Algo que quieres hacer, día tras día.' : 'Algo que quieres conseguir antes de que acabe el año.'}
      footer={
        <Button type="submit" form="goal-form" size="lg" className="w-full" disabled={busy}>
          {editing ? 'Guardar cambios' : 'Crear meta'}
        </Button>
      }
    >
      <form id="goal-form" onSubmit={submit} className="flex flex-col gap-6 pt-2" noValidate>
        <fieldset>
          <legend className="mb-2 text-[13px] font-medium text-muted">Área</legend>
          <div className="flex flex-wrap gap-2">
            {areas.data?.map((a) => {
              const active = a.id === effectiveArea
              return (
                <button
                  key={a.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setAreaId(a.id)}
                  style={areaStyle(a)}
                  className={cn(
                    'area-tint flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-medium ring-2 ring-transparent transition',
                    active ? 'ring-foreground' : 'opacity-80 hover:opacity-100',
                  )}
                >
                  <Emoji>{a.emoji}</Emoji>
                  {a.name}
                </button>
              )
            })}
          </div>
          <FieldError>{errors.areaId}</FieldError>
        </fieldset>

        {!editing && (
          <SegmentedControl
            label="Tipo de meta"
            stacked
            value={kind}
            onChange={(k) => {
              setKind(k)
              // A suggestion is for one kind of goal: don't carry its title to another.
              if (k !== kind && picked && title.trim() === picked) {
                setTitle('')
                setPicked('')
              }
              setErrors({})
            }}
            options={[
              { value: 'numeric', label: 'Un número', icon: <Emoji>🎯</Emoji> },
              { value: 'milestone', label: 'Pasos', icon: <Emoji>✅</Emoji> },
              { value: 'habit', label: 'Un hábito', icon: <Emoji>🌱</Emoji> },
            ]}
          />
        )}

        {suggestions.length > 0 && (
          <div role="group" aria-label="Sugerencias" className="flex flex-col gap-2">
            <span className="text-[13px] font-medium text-muted">Sugerencias</span>
            <div className="flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <button
                  key={s.title}
                  type="button"
                  aria-pressed={s.title === picked}
                  onClick={() => fillFrom(s)}
                  className={cn(
                    'min-h-10 rounded-[20px] px-3.5 py-2 text-left text-[13.5px] font-medium leading-snug transition active:scale-[0.97]',
                    s.title === picked ? 'bg-ink text-ink-foreground' : 'bg-soft text-primary hover:bg-surface-2',
                  )}
                >
                  {s.title}
                </button>
              ))}
            </div>
          </div>
        )}

        <Field label="Título" htmlFor="g-title" error={errors.title}>
          <Input
            id="g-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={kind === 'numeric' ? 'Correr 500 km' : kind === 'habit' ? 'Gimnasio 3 veces por semana' : 'Sacarme el B2 de inglés'}
            aria-invalid={!!errors.title}
            autoComplete="off"
          />
        </Field>

        {kind === 'numeric' && (
          <>
            <fieldset>
              <legend className="mb-2 text-[13px] font-medium text-muted">¿Cómo apuntas el progreso?</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                <AggOption
                  active={aggregation === 'sum'}
                  onClick={() => setAggregation('sum')}
                  title="Se suma"
                  text="Cada registro se suma al total, como «he corrido 8 km» o «he leído 1 libro»."
                />
                <AggOption
                  active={aggregation === 'latest'}
                  onClick={() => setAggregation('latest')}
                  title="Último valor"
                  text="Cada registro es el valor actual, como «tengo 2.900 € ahorrados» o «peso 68 kg»."
                />
              </div>
              <FieldError>{errors.aggregation}</FieldError>
            </fieldset>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Unidad" htmlFor="g-unit" error={errors.unit}>
                <Input id="g-unit" value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="km" aria-invalid={!!errors.unit} autoComplete="off" />
              </Field>
              <Field label="Inicio" htmlFor="g-start" error={errors.startValue}>
                <Input
                  id="g-start"
                  inputMode="decimal"
                  value={startValue}
                  onChange={(e) => setStartValue(e.target.value)}
                  placeholder="0"
                  aria-invalid={!!errors.startValue}
                />
              </Field>
              <Field label="Objetivo" htmlFor="g-target" error={errors.targetValue}>
                <Input
                  id="g-target"
                  inputMode="decimal"
                  value={targetValue}
                  onChange={(e) => setTargetValue(e.target.value)}
                  placeholder="500"
                  aria-invalid={!!errors.targetValue}
                />
              </Field>
            </div>
            {aggregation === 'latest' && (
              <p className="-mt-2 text-[12.5px] text-muted">El objetivo puede ser menor que el inicio, por ejemplo peso 72 → 65 kg.</p>
            )}
          </>
        )}

        {kind === 'habit' && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-[13px] font-medium text-muted">¿Con qué frecuencia?</legend>
            <SegmentedControl<HabitFrequency['per']>
              label="Frecuencia"
              value={per}
              onChange={setPer}
              options={[
                { value: 'day', label: 'Cada día' },
                { value: 'week', label: 'Veces por semana' },
              ]}
            />
            {per === 'week' && (
              <div role="radiogroup" aria-label="Veces por semana" className="flex gap-1.5">
                {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={times === n}
                    aria-label={`${n} ${n === 1 ? 'vez' : 'veces'} por semana`}
                    onClick={() => setTimes(n)}
                    className={cn(
                      'tabular h-10 flex-1 rounded-full text-[14px] font-semibold transition active:scale-95',
                      times === n ? 'bg-ink text-ink-foreground' : 'bg-surface-2 text-foreground/80 hover:text-foreground',
                    )}
                  >
                    {n}×
                  </button>
                ))}
              </div>
            )}
            <p className="text-[12.5px] leading-snug text-muted">
              {per === 'day' ? 'Márcalo una vez al día. Tu racha cuenta los días seguidos.' : `Márcalo ${times} ${times === 1 ? 'vez' : 'veces'} de lunes a domingo. Tu racha cuenta las semanas seguidas.`}
            </p>
            <FieldError>{errors.frequency ?? errors['frequency.times'] ?? errors['frequency.per']}</FieldError>
          </fieldset>
        )}

        {kind === 'milestone' && !editing && (
          <fieldset>
            <legend className="mb-2 text-[13px] font-medium text-muted">Pasos (puedes añadir más luego)</legend>
            <ol className="flex flex-col gap-4 sm:gap-2">
              {steps.map((s, i) => (
                <li key={s.key} className="flex flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <span className="w-5 text-center text-[13px] text-muted tabular">{i + 1}</span>
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-row sm:gap-2">
                      <Input
                        aria-label={`Paso ${i + 1}`}
                        value={s.title}
                        placeholder={i === 0 ? 'Terminar el curso de B1' : 'Siguiente paso'}
                        onChange={(e) => setSteps((all) => all.map((x) => (x.key === s.key ? { ...x, title: e.target.value } : x)))}
                        aria-invalid={!!stepError(i)}
                        className="sm:flex-1"
                      />
                      <Input
                        type="date"
                        aria-label={`Fecha del paso ${i + 1} (opcional)`}
                        value={s.dueDate}
                        onChange={(e) => setSteps((all) => all.map((x) => (x.key === s.key ? { ...x, dueDate: e.target.value } : x)))}
                        className="w-[9.5rem] shrink-0 px-3 text-[15px]"
                      />
                    </div>
                    <button
                      type="button"
                      aria-label={`Quitar el paso ${i + 1}`}
                      onClick={() => setSteps((all) => (all.length === 1 ? [{ key: s.key + 1, title: '', dueDate: '' }] : all.filter((x) => x.key !== s.key)))}
                      className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                  <div className="pl-7">
                    <FieldError>{stepError(i)}</FieldError>
                  </div>
                </li>
              ))}
            </ol>
            <Button
              type="button"
              variant="soft"
              size="sm"
              className="mt-2"
              onClick={() => setSteps((all) => [...all, { key: Math.max(...all.map((x) => x.key)) + 1, title: '', dueDate: '' }])}
            >
              <Plus className="size-4" /> Añadir paso
            </Button>
          </fieldset>
        )}

        <Field label="¿Por qué es importante para ti? (opcional)" htmlFor="g-why" error={errors.why}>
          <Textarea id="g-why" value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Sentirme fuerte y dormir mejor" rows={2} />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Fecha de inicio" htmlFor="g-sd" error={errors.startDate}>
            <Input id="g-sd" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} aria-invalid={!!errors.startDate} />
          </Field>
          <Field label="Fecha límite" htmlFor="g-dl" error={errors.deadline}>
            <Input id="g-dl" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} aria-invalid={!!errors.deadline} />
          </Field>
        </div>

        {errors._form && <FieldError>{errors._form}</FieldError>}
        {Object.keys(errors).some((k) => !KNOWN.has(k) && !k.startsWith('milestones.')) && (
          <FieldError>{Object.entries(errors).find(([k]) => !KNOWN.has(k) && !k.startsWith('milestones.'))?.[1]}</FieldError>
        )}
      </form>
    </Sheet>
  )
}

const KNOWN = new Set(['_form', 'areaId', 'title', 'why', 'startDate', 'deadline', 'unit', 'startValue', 'targetValue', 'aggregation', 'frequency', 'frequency.times', 'frequency.per'])

function AggOption({ active, onClick, title, text }: { active: boolean; onClick: () => void; title: string; text: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onClick}
      className={cn(
        'rounded-2xl border-2 p-4 text-left transition',
        active ? 'border-primary bg-surface' : 'border-transparent bg-surface/60 hover:bg-surface',
      )}
    >
      <div className="flex items-center gap-2 text-[14.5px] font-semibold">
        <span className={cn('grid size-4 place-items-center rounded-full border-2', active ? 'border-primary' : 'border-muted/60')}>
          {active && <span className="size-1.5 rounded-full bg-primary" />}
        </span>
        {title}
      </div>
      <p className="mt-1 text-[12.5px] leading-snug text-muted">{text}</p>
    </button>
  )
}
