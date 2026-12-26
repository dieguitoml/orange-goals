import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Check, Trash } from 'lucide-react'
import type { Mandala } from '@backend'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/input'
import { Sheet } from '@/components/ui/sheet'
import { useUpdateMandala, useUpdateMandalaPillar } from '@/services/queries'
import { cn } from '@/lib/utils'
import { INDEXES, pillarName, pillarStyle, type Block } from './layout'

interface Props {
  chart: Mandala
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** Edits one 3×3 block. There is no save button: it saves on leaving a field, on ticking and on closing. */
export function MandalaSheet({ block, onDelete, ...props }: Props & { block: Block; onDelete?: () => void }) {
  return block === 'center' ? <CenterSheet {...props} onDelete={onDelete} /> : <PillarSheet {...props} index={block} />
}

/** Local copy of what is being typed, written only when it differs from the last write. */
function useDraft<T>(initial: T, write: (value: T, onError: () => void) => void) {
  const [draft, setDraft] = useState(initial)
  const saved = useRef(JSON.stringify(initial))
  const save = (value = draft) => {
    const next = JSON.stringify(value)
    const previous = saved.current
    if (next === previous) return
    saved.current = next
    write(value, () => (saved.current = previous)) // so that the next save tries again
  }
  return { draft, setDraft, save }
}

/** Enter goes to the next field, to fill in the block without leaving the keyboard. */
function focusNext(e: KeyboardEvent<HTMLDivElement>) {
  if (e.key !== 'Enter' || !(e.target instanceof HTMLInputElement)) return
  e.preventDefault()
  const fields = [...e.currentTarget.querySelectorAll('input')]
  const next = fields[fields.indexOf(e.target) + 1]
  if (next) next.focus()
  else e.target.blur()
}

function EditorSheet({
  title,
  description,
  open,
  onOpenChange,
  save,
  children,
}: Omit<Props, 'chart'> & { title: string; description: string; save: () => void; children: ReactNode }) {
  const change = (next: boolean) => {
    if (!next) save()
    onOpenChange(next)
  }
  return (
    <Sheet
      open={open}
      onOpenChange={change}
      title={title}
      description={description}
      footer={
        <Button size="lg" className="w-full" onClick={() => change(false)}>
          Done
        </Button>
      }
    >
      <div onKeyDown={focusNext} onBlur={() => save()} className="flex flex-col gap-5 pt-2">
        {children}
      </div>
    </Sheet>
  )
}

function CenterSheet({ chart, onDelete, ...sheet }: Props & { onDelete?: () => void }) {
  const update = useUpdateMandala()
  const { draft, setDraft, save } = useDraft({ goal: chart.goal, pillarTitles: chart.pillars.map((p) => p.title) }, (patch, onError) =>
    update.mutate(patch, { onError }),
  )
  return (
    <EditorSheet {...sheet} save={save} title="Goal and focus areas" description="What do you want most, and which 8 things will get you there?">
      <Field label="Main goal" htmlFor="mandala-goal">
        <Input
          id="mandala-goal"
          value={draft.goal}
          maxLength={120}
          enterKeyHint="next"
          autoComplete="off"
          placeholder="Run my first marathon"
          onChange={(e) => setDraft({ ...draft, goal: e.target.value })}
        />
      </Field>
      <fieldset>
        <legend className="mb-2 text-[13px] font-medium text-muted">Focus areas</legend>
        <ol className="grid gap-2 sm:grid-cols-2">
          {INDEXES.map((i) => (
            <li key={i} style={pillarStyle(i)} className="flex items-center gap-2.5">
              <span aria-hidden className="size-3.5 shrink-0 rounded-[4px] bg-[var(--area)]" />
              <Input
                aria-label={`Focus area ${i + 1}`}
                value={draft.pillarTitles[i]}
                maxLength={120}
                enterKeyHint="next"
                autoComplete="off"
                placeholder={['Fitness', 'Sleep', 'Food'][i] ?? `Focus area ${i + 1}`}
                onChange={(e) => setDraft({ ...draft, pillarTitles: draft.pillarTitles.map((t, j) => (j === i ? e.target.value : t)) })}
              />
            </li>
          ))}
        </ol>
      </fieldset>
      {onDelete && (
        <Button variant="danger" size="sm" className="self-start" onClick={onDelete}>
          <Trash className="size-4" /> Delete chart
        </Button>
      )}
    </EditorSheet>
  )
}

function PillarSheet({ chart, index, ...sheet }: Props & { index: number }) {
  const update = useUpdateMandalaPillar()
  const { draft, setDraft, save } = useDraft(chart.pillars[index], (patch, onError) => update.mutate({ index, patch }, { onError }))
  const withAction = (i: number, change: Partial<(typeof draft.actions)[number]>) => ({
    ...draft,
    actions: draft.actions.map((a, j) => (j === i ? { ...a, ...change } : a)),
  })
  return (
    <EditorSheet {...sheet} save={save} title={pillarName(chart, index)} description="Up to 8 small actions. Tick them off as you go.">
      <Field label="Focus area" htmlFor="mandala-pillar">
        <Input
          id="mandala-pillar"
          value={draft.title}
          maxLength={120}
          enterKeyHint="next"
          autoComplete="off"
          onChange={(e) => setDraft({ ...draft, title: e.target.value })}
        />
      </Field>
      <fieldset style={pillarStyle(index)}>
        <legend className="mb-2 text-[13px] font-medium text-muted">Actions</legend>
        <ol className="flex flex-col gap-2">
          {draft.actions.map((action, i) => {
            const empty = !action.title.trim()
            const done = action.done && !empty
            return (
              <li key={i} className="flex items-center gap-1">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={done}
                  aria-label={action.title.trim() || `Action ${i + 1}`}
                  disabled={empty}
                  onClick={() => {
                    const next = withAction(i, { done: !done })
                    setDraft(next)
                    save(next)
                  }}
                  className="grid size-11 shrink-0 place-items-center rounded-full disabled:opacity-40"
                >
                  <span className={cn('grid size-6 place-items-center rounded-full border-2 border-[var(--area)] transition-colors', done && 'mandala-done')}>
                    {done && <Check className="size-3.5" strokeWidth={3} />}
                  </span>
                </button>
                <Input
                  aria-label={`Action ${i + 1}`}
                  value={action.title}
                  maxLength={120}
                  enterKeyHint={i === draft.actions.length - 1 ? 'done' : 'next'}
                  autoComplete="off"
                  placeholder={`Action ${i + 1}`}
                  className={cn(done && 'text-muted line-through')}
                  // Emptying an action also unticks it, so that a new one does not start as done.
                  onChange={(e) => setDraft(withAction(i, { title: e.target.value, ...(e.target.value.trim() ? {} : { done: false }) }))}
                />
              </li>
            )
          })}
        </ol>
      </fieldset>
    </EditorSheet>
  )
}
