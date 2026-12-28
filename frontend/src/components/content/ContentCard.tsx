import { Archive, ArrowRight, Check, ChevronDown, ChevronUp } from 'lucide-react'
import { toast } from 'sonner'
import type { ContentFormat, ContentItem } from '@backend'
import { useMoveContent } from '@/services/queries'
import { FORMAT_LABEL, NEXT_LABEL, nextStage, postedLabel, STAGE_META } from '@/lib/content'
import { cn } from '@/lib/utils'
import { AuthorChip } from './Author'

export function FormatChip({ format, className }: { format: ContentFormat; className?: string }) {
  return (
    <span className={cn('rounded-full bg-surface-2 px-2 py-0.5 text-[11.5px] font-semibold text-foreground/75', className)}>{FORMAT_LABEL[format]}</span>
  )
}

export function TopicChip({ topic, className }: { topic: string; className?: string }) {
  return <span className={cn('max-w-full truncate rounded-full bg-soft px-2 py-0.5 text-[11.5px] font-semibold text-primary', className)}>{topic}</span>
}

/**
 * One card on the board: title, chips, and a one-tap "next stage" button.
 * `index`/`count` are its position in the column, for the up/down buttons.
 */
export function ContentCard({
  item,
  index,
  count,
  goalTitle,
  onOpen,
}: {
  item: ContentItem
  index: number
  count: number
  goalTitle?: string
  onOpen: () => void
}) {
  const move = useMoveContent()
  const next = nextStage(item.stage)
  const posted = item.stage === 'posted'

  const advance = () => {
    if (!next) return
    move.mutate(
      { id: item.id, stage: next },
      {
        onSuccess: () => {
          if (next === 'posted') toast.success(goalTitle ? `¡Publicado! 🎉 +1 → ${goalTitle}` : '¡Publicado! 🎉')
        },
      },
    )
  }
  const discard = () =>
    move.mutate(
      { id: item.id, stage: 'discarded' },
      {
        onSuccess: () =>
          toast.success('Guardada en Descartadas', { action: { label: 'Deshacer', onClick: () => move.mutate({ id: item.id, stage: item.stage, options: { index } }) } }),
      },
    )
  const reorder = (dir: -1 | 1) => move.mutate({ id: item.id, stage: item.stage, options: { index: index + dir } })

  return (
    <article className="relative rounded-3xl bg-surface p-3.5 shadow-card">
      <button type="button" onClick={onOpen} className="block w-full rounded-xl text-left outline-none focus-visible:ring-4 focus-visible:ring-primary/20">
        <h3 className="pr-7 text-[15px] font-medium leading-snug tracking-tight">{item.title}</h3>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <FormatChip format={item.format} />
          {item.topic && <TopicChip topic={item.topic} />}
          {item.author && <AuthorChip name={item.author} />}
        </div>
        {posted && item.goalId && goalTitle && <div className="mt-2 truncate text-[12.5px] font-medium text-good">+1 → {goalTitle}</div>}
      </button>
      {!posted && (
        <button
          type="button"
          aria-label={`Descartar «${item.title}»`}
          title="Descartar"
          disabled={move.isPending}
          onClick={discard}
          className="absolute right-2 top-2 grid size-8 place-items-center rounded-full text-muted/80 transition hover:bg-surface-2 hover:text-foreground disabled:opacity-30"
        >
          <Archive className="size-4" />
        </button>
      )}
      <div className={cn('flex items-center gap-1', posted ? 'mt-1.5' : 'mt-3')}>
        {posted && item.postedDate && <span className="tabular mr-auto text-[12.5px] text-muted">{postedLabel(item.postedDate)}</span>}
        <button
          type="button"
          aria-label={`Subir «${item.title}»`}
          title="Subir"
          disabled={index === 0 || move.isPending}
          onClick={() => reorder(-1)}
          className="grid size-8 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-foreground disabled:opacity-30"
        >
          <ChevronUp className="size-4" />
        </button>
        <button
          type="button"
          aria-label={`Bajar «${item.title}»`}
          title="Bajar"
          disabled={index === count - 1 || move.isPending}
          onClick={() => reorder(1)}
          className="grid size-8 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-foreground disabled:opacity-30"
        >
          <ChevronDown className="size-4" />
        </button>
        {next && (
          <button
            type="button"
            onClick={advance}
            disabled={move.isPending}
            aria-label={next === 'posted' ? `Marcar «${item.title}» como publicado` : `Mover «${item.title}» a ${STAGE_META[next].label}`}
            className={cn(
              'ml-auto flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 text-[12.5px] font-semibold transition active:scale-95 disabled:opacity-50',
              next === 'posted' ? 'bg-ink text-ink-foreground' : 'bg-surface-2 text-foreground hover:bg-surface-2/70',
            )}
          >
            {next === 'posted' ? (
              <>
                Publicar <Check className="size-3.5" strokeWidth={3} />
              </>
            ) : (
              <>
                {NEXT_LABEL[item.stage as keyof typeof NEXT_LABEL]} <ArrowRight className="size-3.5" />
              </>
            )}
          </button>
        )}
      </div>
    </article>
  )
}
