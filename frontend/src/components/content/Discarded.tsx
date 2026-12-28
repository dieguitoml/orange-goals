import { useState } from 'react'
import { toast } from 'sonner'
import { ChevronDown, Undo2 } from 'lucide-react'
import type { ContentItem } from '@backend'
import { useMoveContent } from '@/services/queries'
import { STAGE_META } from '@/lib/content'
import { Emoji } from '@/lib/emoji'
import { cn } from '@/lib/utils'
import { AuthorChip } from './Author'
import { FormatChip, TopicChip } from './ContentCard'

/** Ideas set aside, folded below the board. Opening one shows its card; "Recuperar" puts it back in Ideas. */
export function Discarded({ items, onOpen }: { items: ContentItem[]; onOpen: (id: string) => void }) {
  const [open, setOpen] = useState(false)
  const move = useMoveContent()
  return (
    <section className="mt-6 rounded-[26px] bg-surface-2/60 p-2" data-testid="discarded">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex h-11 w-full items-center gap-2 rounded-2xl px-2.5 text-left">
        <Emoji className="text-[16px]">{STAGE_META.discarded.emoji}</Emoji>
        <span className="font-display text-[16px] font-medium tracking-tight">Ideas descartadas</span>
        <span className="tabular rounded-full bg-surface px-2 py-0.5 text-[12px] font-semibold text-muted">{items.length}</span>
        <ChevronDown className={cn('ml-auto size-5 text-muted transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <ul className="mt-1 grid gap-2 lg:grid-cols-3">
          {items.map((c) => (
            <li key={c.id} className="flex items-center gap-2 rounded-3xl bg-surface p-3.5">
              <button type="button" onClick={() => onOpen(c.id)} className="min-w-0 flex-1 text-left">
                <span className="block text-[15px] font-medium leading-snug text-foreground/80">{c.title}</span>
                <span className="mt-2 flex flex-wrap items-center gap-1.5">
                  <FormatChip format={c.format} />
                  {c.topic && <TopicChip topic={c.topic} />}
                  {c.author && <AuthorChip name={c.author} />}
                </span>
              </button>
              <button
                type="button"
                aria-label={`Recuperar «${c.title}»`}
                disabled={move.isPending}
                onClick={() => move.mutate({ id: c.id, stage: 'idea' }, { onSuccess: () => toast.success('De vuelta en Ideas 💡') })}
                className="flex h-9 shrink-0 items-center gap-1 rounded-full bg-surface-2 px-3 text-[12.5px] font-semibold transition active:scale-95 disabled:opacity-50"
              >
                <Undo2 className="size-3.5" /> Recuperar
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
