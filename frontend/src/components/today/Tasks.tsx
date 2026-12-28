import { useRef, useState, type FormEvent } from 'react'
import { Check, Plus, Repeat, X } from 'lucide-react'
import type { LocalDate, Task } from '@backend'
import { useCreateTask, useDeleteTask, useToggleTask, useUpdateTask } from '@/services/queries'
import { FieldError } from '@/components/ui/input'
import { fieldErrors } from '@/lib/errors'
import { cn } from '@/lib/utils'

/** Today's to-dos: add, tick, rename in place, repeat every day, delete. */
export function Tasks({ date, tasks }: { date: LocalDate; tasks: Task[] }) {
  return (
    <div>
      {tasks.length > 0 && (
        <ul className="mb-1.5 space-y-1.5">
          {tasks.map((t) => (
            <TaskRow key={`${t.id}-${t.title}`} date={date} task={t} />
          ))}
        </ul>
      )}
      <NewTask />
      <p className="mt-2 px-1 text-[12px] leading-snug text-muted">
        Lo que no hagas hoy sigue aquí mañana. Con <Repeat className="inline size-3 align-[-1px]" aria-label="repetir" /> la tarea vuelve cada día.
      </p>
    </div>
  )
}

function NewTask() {
  const create = useCreateTask()
  const input = useRef<HTMLInputElement>(null)
  const [title, setTitle] = useState('')
  const [daily, setDaily] = useState(false)
  const [error, setError] = useState<string>()

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!title.trim() || create.isPending) return
    setError(undefined)
    try {
      await create.mutateAsync({ title, daily })
      setTitle('')
      setDaily(false)
      input.current?.focus() // to add several in a row
    } catch (err) {
      const fe = fieldErrors(err)
      if (fe) setError(Object.values(fe)[0])
    }
  }

  return (
    <>
      <form onSubmit={submit} className="flex items-center gap-1 rounded-2xl border border-dashed border-border py-1 pl-4 pr-1">
        <input
          ref={input}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Añadir una tarea…"
          aria-label="Nueva tarea"
          aria-invalid={!!error}
          enterKeyHint="done"
          autoComplete="off"
          maxLength={200}
          className="h-10 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted/70"
        />
        <RepeatButton on={daily} onClick={() => setDaily(!daily)} />
        <button
          type="submit"
          aria-label="Añadir tarea"
          disabled={!title.trim() || create.isPending}
          onMouseDown={(e) => e.preventDefault()}
          className="grid size-9 shrink-0 place-items-center rounded-full bg-ink text-ink-foreground transition active:scale-90 disabled:opacity-30"
        >
          <Plus className="size-[18px]" />
        </button>
      </form>
      <FieldError>{error}</FieldError>
    </>
  )
}

function TaskRow({ date, task }: { date: LocalDate; task: Task }) {
  const update = useUpdateTask()
  const toggle = useToggleTask()
  const del = useDeleteTask()
  const [title, setTitle] = useState(task.title)
  const done = task.doneDate === date

  function save(e?: FormEvent) {
    e?.preventDefault()
    const next = title.trim()
    if (!next) setTitle(task.title)
    else if (next !== task.title) update.mutate({ id: task.id, patch: { title: next } })
  }

  return (
    <li>
      <form onSubmit={save} className="flex items-center gap-1 rounded-2xl bg-surface-2/60 py-1 pl-1.5 pr-1">
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-label={`${task.title}: ${done ? 'hecha' : 'sin hacer'}`}
          disabled={toggle.isPending}
          onClick={() => toggle.mutate({ id: task.id, date })}
          className={cn(
            'mr-1.5 grid size-8 shrink-0 place-items-center rounded-full border-2 transition active:scale-90',
            done ? 'border-transparent bg-primary text-white dark:text-background' : 'border-muted/50 hover:border-foreground',
          )}
        >
          {done && <Check className="size-4" strokeWidth={3} />}
        </button>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => save()}
          aria-label={`Editar «${task.title}»`}
          enterKeyHint="done"
          maxLength={200}
          className={cn('h-10 min-w-0 flex-1 bg-transparent text-base outline-none', done && 'text-muted line-through decoration-muted/50')}
        />
        <RepeatButton
          on={task.daily}
          title={task.title}
          disabled={update.isPending}
          onClick={() => update.mutate({ id: task.id, patch: { daily: !task.daily } })}
        />
        <button
          type="button"
          aria-label={`Borrar «${task.title}»`}
          title="Borrar"
          disabled={del.isPending}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => del.mutate(task.id)}
          className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-surface hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      </form>
    </li>
  )
}

function RepeatButton({ on, title, disabled, onClick }: { on: boolean; title?: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={title ? `Repetir «${title}» cada día` : 'Repetir cada día'}
      title={on ? 'Se repite cada día' : 'Repetir cada día'}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn('grid size-8 shrink-0 place-items-center rounded-full transition', on ? 'bg-soft text-primary' : 'text-muted/70 hover:text-foreground')}
    >
      <Repeat className="size-4" />
    </button>
  )
}
