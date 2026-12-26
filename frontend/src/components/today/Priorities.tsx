import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Check, CornerDownRight, X } from 'lucide-react'
import type { LocalDate, PriorityItem } from '@backend'
import { useSetPriority, useTogglePriority } from '@/services/queries'
import { FieldError } from '@/components/ui/input'
import { fieldErrors } from '@/lib/errors'
import { cn } from '@/lib/utils'

const PLACEHOLDERS = ['The one thing that matters most', 'Second priority', 'Third priority']

/** Today's top 3: editable inline, tickable and clearable, plus yesterday's leftovers to carry over. */
export function Priorities({ date, slots, carryOver }: { date: LocalDate; slots: (PriorityItem | null)[]; carryOver: PriorityItem[] }) {
  const set = useSetPriority()
  const free = slots.findIndex((s) => !s)
  const doneCount = slots.filter((s) => s?.doneAt).length
  const filled = slots.filter(Boolean).length

  const carry = (p: PriorityItem) => {
    if (free < 0) return void toast.error('Today already has 3 priorities')
    set.mutate({ date, slot: free, text: p.text }, { onSuccess: () => toast.success('Carried over to today', { duration: 1800 }) })
  }

  return (
    <div>
      <ol className="space-y-1.5">
        {slots.map((item, i) => (
          <SlotRow key={`${i}-${item?.id ?? 'empty'}-${item?.text ?? ''}`} date={date} slot={i} item={item} />
        ))}
      </ol>
      {filled > 0 && (
        <p className="mt-2 px-1 text-[12px] text-muted tabular">
          {doneCount} of {filled} done{doneCount === 3 ? ' · all three, well done 🌟' : ''}
        </p>
      )}
      {carryOver.length > 0 && (
        <div className="mt-3 border-t border-border/60 pt-3">
          <div className="mb-2 px-1 text-[12.5px] font-semibold text-muted">Carry over from yesterday</div>
          <ul className="flex flex-wrap gap-1.5">
            {carryOver.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => carry(p)}
                  disabled={set.isPending}
                  aria-label={`Carry over “${p.text}” to today`}
                  className="flex h-9 max-w-full items-center gap-1.5 rounded-full bg-surface-2 px-3 text-[13px] font-medium text-foreground/85 transition hover:text-foreground active:scale-95"
                >
                  <CornerDownRight className="size-3.5 shrink-0 text-muted" />
                  <span className="truncate">{p.text}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function SlotRow({ date, slot, item }: { date: LocalDate; slot: number; item: PriorityItem | null }) {
  const set = useSetPriority()
  const toggle = useTogglePriority()
  const [text, setText] = useState(item?.text ?? '')
  const [error, setError] = useState<string>()
  const done = !!item?.doneAt

  async function save(e?: FormEvent) {
    e?.preventDefault()
    const next = text.trim()
    if (next === (item?.text ?? '')) return
    if (!next && !item) return
    setError(undefined)
    try {
      await set.mutateAsync({ date, slot, text: next || null })
    } catch (err) {
      const fe = fieldErrors(err)
      if (fe) setError(Object.values(fe)[0])
    }
  }

  return (
    <li>
      <form onSubmit={save} className="flex items-center gap-2.5 rounded-2xl bg-surface-2/60 py-1 pl-1.5 pr-1">
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-label={item ? `${item.text}: ${done ? 'done' : 'not done'}` : `Priority ${slot + 1} is empty`}
          disabled={!item || toggle.isPending}
          onClick={() => toggle.mutate({ date, slot })}
          className={cn(
            'grid size-8 shrink-0 place-items-center rounded-full border-2 transition active:scale-90 disabled:opacity-35',
            done ? 'border-transparent bg-primary text-white dark:text-background' : 'border-muted/50 hover:border-foreground',
          )}
        >
          {done ? <Check className="size-4" strokeWidth={3} /> : <span className="tabular text-[12px] font-semibold text-muted">{slot + 1}</span>}
        </button>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => void save()}
          placeholder={PLACEHOLDERS[slot]}
          aria-label={`Priority ${slot + 1}`}
          aria-invalid={!!error}
          enterKeyHint="done"
          maxLength={200}
          className={cn(
            'h-10 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted/70',
            done && 'text-muted line-through decoration-muted/50',
          )}
        />
        {item && (
          <button
            type="button"
            aria-label={`Clear priority ${slot + 1}`}
            title="Clear"
            disabled={set.isPending}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => set.mutate({ date, slot, text: null })}
            className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-surface hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        )}
      </form>
      <div className="pl-12">
        <FieldError>{error}</FieldError>
      </div>
    </li>
  )
}
