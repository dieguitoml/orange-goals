import { toast } from 'sonner'
import { Archive, Undo2, X } from 'lucide-react'
import type { ContentItem } from '@backend'
import { useMoveContent } from '@/services/queries'
import { STAGE_META } from '@/lib/content'
import { Emoji } from '@/lib/emoji'
import { cn } from '@/lib/utils'
import { AuthorChip } from './Author'
import { FormatChip, TopicChip } from './ContentCard'

/** Header button: how many ideas are set aside, and opens or closes their list. */
export function DiscardedButton({ count, open, onToggle }: { count: number; open: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-label={`Ideas descartadas, ${count}`}
      onClick={onToggle}
      className={cn('flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition active:scale-95', open ? 'bg-ink text-ink-foreground' : 'bg-surface text-foreground')}
    >
      <Emoji className="text-[15px]">{STAGE_META.discarded.emoji}</Emoji>
      Descartadas
      <span className="tabular opacity-70">{count}</span>
    </button>
  )
}

/** Ideas set aside, above the board while open. Opening one shows its card; "Recuperar" puts it back in Ideas. */
export function Discarded({ items, onOpen, onClose }: { items: ContentItem[]; onOpen: (id: string) => void; onClose: () => void }) {
  const move = useMoveContent()
  return (
    <section className="mb-5 rounded-[26px] bg-surface-2/60 p-2" data-testid="discarded">
      <header className="flex h-11 items-center gap-2 pl-2.5">
        <Emoji className="text-[16px]">{STAGE_META.discarded.emoji}</Emoji>
        <h2 className="font-display text-[16px] font-medium tracking-tight">Ideas descartadas</h2>
        <button type="button" aria-label="Cerrar ideas descartadas" onClick={onClose} className="ml-auto grid size-9 place-items-center rounded-full text-muted hover:text-foreground">
          <X className="size-4" />
        </button>
      </header>
      {items.length === 0 ? (
        <p className="px-3 pb-4 pt-1 text-[13.5px] leading-relaxed text-muted">
          Aún no hay ninguna. Toca <Archive className="inline size-3.5 align-[-2px]" aria-hidden /> en una tarjeta para guardarla aquí sin borrarla.
        </p>
      ) : (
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
