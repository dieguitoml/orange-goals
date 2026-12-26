import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Check, SlidersHorizontal, Trash } from 'lucide-react'
import { toLocalDate, type ContentFormat, type ContentItem, type InboxItem } from '@backend'
import { useContentTopics, useDeleteInboxItem, useInbox, useInboxToContent } from '@/services/queries'
import { Sheet } from '@/components/ui/sheet'
import { FieldError } from '@/components/ui/input'
import { LoadingState } from '@/components/States'
import { CONTENT_FORMATS, FORMAT_LABEL, SEED_TOPICS } from '@/lib/content'
import { fieldErrors } from '@/lib/errors'
import { relativeDay } from '@/lib/format'
import { cn } from '@/lib/utils'

/** Captured thoughts, newest first. Each one can become an Idea card or go in the bin. */
export function InboxSheet({ onClose }: { onClose: () => void }) {
  const inbox = useInbox()
  const navigate = useNavigate()
  // Cards made in this session of the sheet, so you can jump to them.
  const [made, setMade] = useState<ContentItem[]>([])

  const open = (c: ContentItem) => {
    onClose()
    navigate(`/content?stage=${c.stage}&card=${c.id}`)
  }

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} title="Inbox" description="Sort your captured thoughts. Turn one into a content idea, or bin it.">
      {inbox.isPending ? (
        <LoadingState rows={2} className="pt-2" />
      ) : (
        <div className="space-y-2 pt-2">
          {made.map((c) => (
            <div key={c.id} className="flex items-center gap-3 rounded-2xl bg-good-soft px-3.5 py-3 text-good">
              <Check className="size-4 shrink-0" strokeWidth={3} />
              <p className="min-w-0 flex-1 truncate text-[14px] font-medium">
                “{c.title}” is in Ideas
              </p>
              <button type="button" onClick={() => open(c)} className="shrink-0 rounded-full bg-surface px-3 py-1.5 text-[13px] font-semibold text-foreground">
                Open card
              </button>
            </div>
          ))}
          {inbox.data?.length === 0 && made.length === 0 && (
            <p className="px-3 py-8 text-center text-sm text-muted">Inbox zero. Capture a thought from Overview and it lands here.</p>
          )}
          {inbox.data?.map((t) => <InboxRow key={t.id} item={t} onMade={(c) => setMade((m) => [c, ...m])} />)}
        </div>
      )}
    </Sheet>
  )
}

function InboxRow({ item, onMade }: { item: InboxItem; onMade: (c: ContentItem) => void }) {
  const toContent = useInboxToContent()
  const del = useDeleteInboxItem()
  const topics = useContentTopics()
  const [options, setOptions] = useState(false)
  const [format, setFormat] = useState<ContentFormat | undefined>()
  const [topic, setTopic] = useState<string | undefined>()
  const [error, setError] = useState<string>()
  const suggestions = topics.data && topics.data.length > 0 ? topics.data : SEED_TOPICS

  async function makeIdea() {
    setError(undefined)
    try {
      const c = await toContent.mutateAsync({ id: item.id, input: { ...(format ? { format } : {}), ...(topic ? { topic } : {}) } })
      onMade(c)
    } catch (err) {
      const fe = fieldErrors(err)
      if (fe) setError(Object.values(fe)[0])
    }
  }

  const chip = (active: boolean) =>
    cn('h-8 rounded-full px-3 text-[13px] font-semibold transition active:scale-95', active ? 'bg-ink text-ink-foreground' : 'bg-surface-2 text-foreground/80')

  return (
    <div className="rounded-2xl border border-border/60 bg-surface p-3.5">
      <p className="whitespace-pre-line break-words text-[15px] leading-snug">{item.text}</p>
      <div className="mt-2.5 flex items-center gap-1.5">
        <span className="text-[12.5px] text-muted">{relativeDay(toLocalDate(new Date(item.createdAt)))}</span>
        <button
          type="button"
          aria-label="Delete thought"
          title="Delete"
          disabled={del.isPending}
          onClick={() => del.mutate(item.id)}
          className="ml-auto grid size-9 place-items-center rounded-full text-muted hover:bg-danger-soft hover:text-danger"
        >
          <Trash className="size-4" />
        </button>
        <button
          type="button"
          aria-label="Format and topic"
          aria-expanded={options}
          title="Format and topic"
          onClick={() => setOptions((o) => !o)}
          className={cn('grid size-9 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-foreground', options && 'bg-surface-2 text-foreground')}
        >
          <SlidersHorizontal className="size-4" />
        </button>
        <button
          type="button"
          onClick={() => void makeIdea()}
          disabled={toContent.isPending}
          className="flex h-9 items-center gap-1 rounded-full bg-ink px-3.5 text-[13px] font-semibold text-ink-foreground transition active:scale-95 disabled:opacity-50"
        >
          <ArrowRight className="size-3.5" /> Idea
        </button>
      </div>
      {options && (
        <div className="mt-3 space-y-2 border-t border-border/60 pt-3">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Format">
            {CONTENT_FORMATS.map((f) => (
              <button key={f} type="button" aria-pressed={format === f} onClick={() => setFormat(format === f ? undefined : f)} className={chip(format === f)}>
                {FORMAT_LABEL[f]}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Topic">
            {suggestions.map((t) => (
              <button key={t} type="button" aria-pressed={topic === t} onClick={() => setTopic(topic === t ? undefined : t)} className={chip(topic === t)}>
                {t}
              </button>
            ))}
          </div>
        </div>
      )}
      <FieldError>{error}</FieldError>
    </div>
  )
}
