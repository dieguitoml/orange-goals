import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, X } from 'lucide-react'
import type { Aggregation, Goal, GoalKind, GoalPatch, HabitFrequency } from '@backend'
import { Sheet } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Field, FieldError, Input, Textarea } from '@/components/ui/input'
import { SegmentedControl } from '@/components/ui/segmented'
import { areaStyle } from '@/components/AreaBadge'
import { useAreas, useCreateGoal, useUpdateGoal } from '@/services/queries'
import { fieldErrors } from '@/lib/errors'
import { parseNumber } from '@/lib/numbers'
import { YEAR_END, YEAR_START } from '@/lib/format'
import { Emoji } from '@/lib/emoji'
import { cn } from '@/lib/utils'

type Step = { key: number; title: string; dueDate: string }
type Errors = Record<string, string>

/** "New goal" (no `goal`) or "Edit goal" (with `goal`). */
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

  const effectiveArea = areaId || areas.data?.[0]?.id || ''
  const busy = create.isPending || update.isPending

  async function submit(e: FormEvent) {
    e.preventDefault()
    const local: Errors = {}
    if (!effectiveArea) local.areaId = 'Pick an area'
    let sv: number | null = 0
    let tv: number | null = null
    if (kind === 'numeric') {
      sv = startValue.trim() === '' ? 0 : parseNumber(startValue)
      tv = parseNumber(targetValue)
      if (sv === null) local.startValue = 'Enter a number'
      if (tv === null) local.targetValue = 'Enter a number'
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
      title={editing ? 'Edit goal' : 'New goal'}
      description={editing ? undefined : kind === 'habit' ? 'Something to keep doing, day after day.' : 'Something to reach by the end of the year.'}
      footer={
        <Button type="submit" form="goal-form" size="lg" className="w-full" disabled={busy}>
          {editing ? 'Save changes' : 'Create goal'}
        </Button>
      }
    >
      <form id="goal-form" onSubmit={submit} className="flex flex-col gap-5 pt-2" noValidate>
        <fieldset>
          <legend className="mb-2 text-[13px] font-medium text-muted">Area</legend>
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
            label="Kind of goal"
            stacked
            value={kind}
            onChange={(k) => {
              setKind(k)
              setErrors({})
            }}
            options={[
              { value: 'numeric', label: 'A number to reach', icon: <Emoji>🎯</Emoji> },
              { value: 'milestone', label: 'Steps to tick', icon: <Emoji>✅</Emoji> },
              { value: 'habit', label: 'A habit', icon: <Emoji>🌱</Emoji> },
            ]}
          />
        )}

        <Field label="Title" htmlFor="g-title" error={errors.title}>
          <Input
            id="g-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={kind === 'numeric' ? 'Run 500 km' : kind === 'habit' ? 'Gym 3×/week' : 'Learn Spanish to B2'}
            aria-invalid={!!errors.title}
            autoComplete="off"
          />
        </Field>

        {kind === 'numeric' && (
          <>
            <fieldset>
              <legend className="mb-2 text-[13px] font-medium text-muted">How do you log progress?</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                <AggOption
                  active={aggregation === 'sum'}
                  onClick={() => setAggregation('sum')}
                  title="Add up as I go"
                  text="Each log adds to the total, like “ran 8 km” or “read 1 book”."
                />
                <AggOption
                  active={aggregation === 'latest'}
                  onClick={() => setAggregation('latest')}
                  title="Latest reading"
                  text="Each log is the current value, like “savings are €2,900” or “weight is 68 kg”."
                />
              </div>
              <FieldError>{errors.aggregation}</FieldError>
            </fieldset>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Unit" htmlFor="g-unit" error={errors.unit}>
                <Input id="g-unit" value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="km" aria-invalid={!!errors.unit} autoComplete="off" />
              </Field>
              <Field label="Start" htmlFor="g-start" error={errors.startValue}>
                <Input
                  id="g-start"
                  inputMode="decimal"
                  value={startValue}
                  onChange={(e) => setStartValue(e.target.value)}
                  placeholder="0"
                  aria-invalid={!!errors.startValue}
                />
              </Field>
              <Field label="Target" htmlFor="g-target" error={errors.targetValue}>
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
              <p className="-mt-2 text-[12.5px] text-muted">The target can be below the start, e.g. weight 72 → 65 kg.</p>
            )}
          </>
        )}

        {kind === 'habit' && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-[13px] font-medium text-muted">How often?</legend>
            <SegmentedControl<HabitFrequency['per']>
              label="How often"
              value={per}
              onChange={setPer}
              options={[
                { value: 'day', label: 'Every day' },
                { value: 'week', label: 'Times per week' },
              ]}
            />
            {per === 'week' && (
              <div role="radiogroup" aria-label="Times per week" className="flex gap-1.5">
                {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={times === n}
                    aria-label={`${n} times per week`}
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
              {per === 'day' ? 'Check in once a day. Your streak counts days in a row.' : `Check in ${times}× between Monday and Sunday. Your streak counts weeks in a row.`}
            </p>
            <FieldError>{errors.frequency ?? errors['frequency.times'] ?? errors['frequency.per']}</FieldError>
          </fieldset>
        )}

        {kind === 'milestone' && !editing && (
          <fieldset>
            <legend className="mb-2 text-[13px] font-medium text-muted">Steps (you can add more later)</legend>
            <ol className="flex flex-col gap-2">
              {steps.map((s, i) => (
                <li key={s.key} className="flex flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <span className="w-5 text-center text-[13px] text-muted tabular">{i + 1}</span>
                    <Input
                      aria-label={`Step ${i + 1}`}
                      value={s.title}
                      placeholder={i === 0 ? 'Finish the B1 course' : 'Next step'}
                      onChange={(e) => setSteps((all) => all.map((x) => (x.key === s.key ? { ...x, title: e.target.value } : x)))}
                      aria-invalid={!!stepError(i)}
                      className="flex-1"
                    />
                    <Input
                      type="date"
                      aria-label={`Step ${i + 1} due date (optional)`}
                      value={s.dueDate}
                      onChange={(e) => setSteps((all) => all.map((x) => (x.key === s.key ? { ...x, dueDate: e.target.value } : x)))}
                      className="w-[9.5rem] shrink-0 px-3 text-[15px]"
                    />
                    <button
                      type="button"
                      aria-label={`Remove step ${i + 1}`}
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
              <Plus className="size-4" /> Add step
            </Button>
          </fieldset>
        )}

        <Field label="Why does it matter? (optional)" htmlFor="g-why" error={errors.why}>
          <Textarea id="g-why" value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Feel strong and sleep better" rows={2} />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Start date" htmlFor="g-sd" error={errors.startDate}>
            <Input id="g-sd" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} aria-invalid={!!errors.startDate} />
          </Field>
          <Field label="Deadline" htmlFor="g-dl" error={errors.deadline}>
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
        'rounded-2xl border p-3.5 text-left transition',
        active ? 'border-foreground bg-surface' : 'border-border bg-surface/60 hover:bg-surface',
      )}
    >
      <div className="flex items-center gap-2 text-[14.5px] font-semibold">
        <span className={cn('grid size-4 place-items-center rounded-full border-2', active ? 'border-foreground' : 'border-muted/60')}>
          {active && <span className="size-1.5 rounded-full bg-foreground" />}
        </span>
        {title}
      </div>
      <p className="mt-1 text-[12.5px] leading-snug text-muted">{text}</p>
    </button>
  )
}
