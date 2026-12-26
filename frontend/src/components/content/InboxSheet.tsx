import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { ArrowRight, CalendarPlus, Check, ListChecks, SlidersHorizontal, Trash } from 'lucide-react'
import { toLocalDate, today, type ContentFormat, type InboxItem, type PlanType } from '@backend'
import { useContentTopics, useDeleteInboxItem, useInbox, useInboxToContent, useInboxToPlan, useInboxToPriority } from '@/services/queries'
import { Sheet } from '@/components/ui/sheet'
import { FieldError, Input } from '@/components/ui/input'
import { LoadingState } from '@/components/States'
import { CONTENT_FORMATS, FORMAT_LABEL, SEED_TOPICS } from '@/lib/content'
import { PLAN_META, PLAN_TYPES } from '@/lib/plans'
import { fieldErrors } from '@/lib/errors'
import { relativeDay } from '@/lib/format'
import { Emoji } from '@/lib/emoji'
import { cn } from '@/lib/utils'

/** Something made from a thought in this session of the sheet, so you can jump to it. */
type Made = { id: string; label: string; open: string; action: string }

/** Captured thoughts, newest first. Each one can become an idea card, a plan, a priority for today, or go in the bin. */
export function InboxSheet({ onClose }: { onClose: () => void }) {
  const inbox = useInbox()
  const navigate = useNavigate()
  const [made, setMade] = useState<Made[]>([])

  const open = (m: Made) => {
    onClose()
    navigate(m.open)
  }

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} title="Inbox" description="Sort your captured thoughts: a content idea, a plan, a priority for today, or the bin.">
      {inbox.isPending ? (
        <LoadingState rows={2} className="pt-2" />
      ) : (
        <div className="space-y-2 pt-2">
          {made.map((m) => (
            <div key={m.id} className="flex items-center gap-3 rounded-2xl bg-good-soft px-3.5 py-3 text-good">
              <Check className="size-4 shrink-0" strokeWidth={3} />
              <p className="min-w-0 flex-1 truncate text-[14px] font-medium">{m.label}</p>
              <button type="button" onClick={() => open(m)} className="shrink-0 rounded-full bg-surface px-3 py-1.5 text-[13px] font-semibold text-foreground">
                {m.action}
              </button>
            </div>
          ))}
          {inbox.data?.length === 0 && made.length === 0 && (
            <p className="px-3 py-8 text-center text-sm text-muted">Inbox zero. Capture a thought from Today and it lands here.</p>
          )}
          {inbox.data?.map((t) => <InboxRow key={t.id} item={t} onMade={(m) => setMade((all) => [m, ...all])} />)}
        </div>
      )}
    </Sheet>
  )
}

type Panel = null | 'idea' | 'plan'

function InboxRow({ item, onMade }: { item: InboxItem; onMade: (m: Made) => void }) {
  const toContent = useInboxToContent()
  const toPlan = useInboxToPlan()
  const toPriority = useInboxToPriority()
  const del = useDeleteInboxItem()
  const topics = useContentTopics()
  const [panel, setPanel] = useState<Panel>(null)
  const [format, setFormat] = useState<ContentFormat | undefined>()
  const [topic, setTopic] = useState<string | undefined>()
  const [date, setDate] = useState(today())
  const [time, setTime] = useState('')
  const [type, setType] = useState<PlanType>('plan')
  const [error, setError] = useState<string>()
  const suggestions = topics.data && topics.data.length > 0 ? topics.data : SEED_TOPICS
  const busy = toContent.isPending || toPlan.isPending || toPriority.isPending

  const fail = (err: unknown) => {
    const fe = fieldErrors(err)
    if (fe) setError(Object.values(fe)[0])
  }

  async function makeIdea() {
    setError(undefined)
    try {
      const c = await toContent.mutateAsync({ id: item.id, input: { ...(format ? { format } : {}), ...(topic ? { topic } : {}) } })
      onMade({ id: c.id, label: `“${c.title}” is in Ideas`, open: `/content?stage=${c.stage}&card=${c.id}`, action: 'Open card' })
    } catch (err) {
      fail(err)
    }
  }

  async function makePlan() {
    setError(undefined)
    try {
      const p = await toPlan.mutateAsync({ id: item.id, input: { date, type, ...(time ? { time } : {}) } })
      onMade({ id: p.id, label: `${PLAN_META[p.type].emoji} “${p.title}” · ${relativeDay(p.date)}`, open: `/calendar?date=${p.date}&day=${p.date}`, action: 'Open day' })
    } catch (err) {
      fail(err)
    }
  }

  async function makePriority() {
    setError(undefined)
    try {
      await toPriority.mutateAsync({ id: item.id, date: today() })
      toast.success('Added to today’s priorities', { duration: 1800 })
    } catch (err) {
      fail(err) // CONFLICT (3 already) is a toast from the mutation
    }
  }

  const chip = (active: boolean) =>
    cn('h-8 rounded-full px-3 text-[13px] font-semibold transition active:scale-95', active ? 'bg-ink text-ink-foreground' : 'bg-surface-2 text-foreground/80')
  const action = 'flex h-9 min-w-0 flex-1 items-center justify-center gap-1 rounded-full px-2 text-[13px] font-semibold transition active:scale-95 disabled:opacity-50'

  return (
    <div className="rounded-2xl border border-border/60 bg-surface p-3.5">
      <div className="flex items-start gap-2">
        <p className="min-w-0 flex-1 whitespace-pre-line break-words text-[15px] leading-snug">{item.text}</p>
        <button
          type="button"
          aria-label="Delete thought"
          title="Delete"
          disabled={del.isPending}
          onClick={() => del.mutate(item.id)}
          className="-mr-1 -mt-1 grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-danger-soft hover:text-danger"
        >
          <Trash className="size-4" />
        </button>
      </div>
      <div className="mt-0.5 text-[12.5px] text-muted">{relativeDay(toLocalDate(new Date(item.createdAt)))}</div>
      <div className="mt-2.5 flex items-center gap-1.5">
        <button type="button" onClick={() => void makeIdea()} disabled={busy} className={cn(action, 'bg-ink text-ink-foreground')}>
          <ArrowRight className="size-3.5 shrink-0" /> Idea
        </button>
        <button
          type="button"
          aria-label="Idea format and topic"
          aria-expanded={panel === 'idea'}
          title="Format and topic"
          onClick={() => setPanel((p) => (p === 'idea' ? null : 'idea'))}
          className={cn('grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-foreground', panel === 'idea' && 'bg-surface-2 text-foreground')}
        >
          <SlidersHorizontal className="size-4" />
        </button>
        <button
          type="button"
          aria-expanded={panel === 'plan'}
          onClick={() => setPanel((p) => (p === 'plan' ? null : 'plan'))}
          disabled={busy}
          className={cn(action, 'bg-surface-2 text-foreground', panel === 'plan' && 'ring-2 ring-foreground/70')}
        >
          <CalendarPlus className="size-3.5 shrink-0" /> Plan
        </button>
        <button type="button" onClick={() => void makePriority()} disabled={busy} aria-label="Make it one of today’s priorities" className={cn(action, 'bg-surface-2 text-foreground')}>
          <ListChecks className="size-3.5 shrink-0" /> <span className="truncate">Today</span>
        </button>
      </div>
      {panel === 'idea' && (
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
      {panel === 'plan' && (
        <div className="mt-3 space-y-2.5 border-t border-border/60 pt-3">
          <div className="grid grid-cols-[1.5fr_1fr] gap-2">
            <Input type="date" aria-label="Plan date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="h-10 rounded-xl px-3 text-[15px]" />
            <Input type="time" aria-label="Time (optional)" value={time} onChange={(e) => setTime(e.target.value)} className="h-10 rounded-xl px-2.5 text-[15px]" />
          </div>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Plan type">
            {PLAN_TYPES.map((p) => (
              <button key={p} type="button" role="radio" aria-checked={type === p} onClick={() => setType(p)} className={cn(chip(type === p), 'flex items-center gap-1')}>
                <Emoji className="text-[13px]">{PLAN_META[p].emoji}</Emoji> {PLAN_META[p].label}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => void makePlan()} disabled={busy} className="flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-ink text-[14px] font-semibold text-ink-foreground transition active:scale-[0.98] disabled:opacity-50">
            <CalendarPlus className="size-4" /> Add plan · {relativeDay(date)}
          </button>
        </div>
      )}
      <FieldError>{error}</FieldError>
    </div>
  )
}
