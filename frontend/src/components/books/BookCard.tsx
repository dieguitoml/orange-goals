import { useState } from 'react'
import { toast } from 'sonner'
import { BookOpen, Check, Undo2 } from 'lucide-react'
import type { Book } from '@backend'
import { useSetBookStatus } from '@/services/queries'
import { shortDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { FinishDialog, Stars, STATUS_META } from './BookBits'

/** A book on the shelf: title, author, stars, dates, and the quick status actions. */
export function BookCard({ book, goalTitle, onOpen }: { book: Book; goalTitle?: string; onOpen: () => void }) {
  const setStatus = useSetBookStatus()
  const [finishing, setFinishing] = useState(false)
  const meta = STATUS_META[book.status]

  const toWant = () =>
    setStatus.mutate(
      { id: book.id, status: 'want' },
      { onSuccess: () => toast(book.status === 'finished' && book.goalId && goalTitle ? `Back to Want to read · −1 on ${goalTitle}` : 'Back to Want to read', { duration: 2200 }) },
    )
  const start = () => setStatus.mutate({ id: book.id, status: 'reading' }, { onSuccess: () => toast.success(`Reading “${book.title}” 📖`, { duration: 2000 }) })

  const sub =
    book.status === 'finished' && book.finishedDate
      ? `Finished ${shortDate(book.finishedDate)}`
      : book.status === 'reading' && book.startedDate
        ? `Started ${shortDate(book.startedDate)}`
        : null

  return (
    <article className="flex gap-3 rounded-[22px] border border-border/60 bg-surface p-3 shadow-[0_1px_2px_rgba(30,28,24,0.03),0_8px_20px_-14px_rgba(30,28,24,0.14)]">
      {/* A little cover: the title's initial on the shelf's tint. */}
      <button
        type="button"
        onClick={onOpen}
        aria-hidden
        tabIndex={-1}
        className="grid h-[72px] w-[52px] shrink-0 place-items-center rounded-[10px] text-[22px] font-semibold text-foreground/70 shadow-[inset_-4px_0_0_rgba(0,0,0,0.06)]"
        style={{ background: `color-mix(in oklab, ${meta.tint} 26%, var(--surface))` }}
      >
        {book.title.trim().charAt(0).toUpperCase()}
      </button>
      <div className="flex min-w-0 flex-1 flex-col">
        <button type="button" onClick={onOpen} className="block min-w-0 rounded-lg text-left">
          <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug tracking-tight">{book.title}</h3>
          {book.author && <p className="truncate text-[13px] text-muted">{book.author}</p>}
        </button>
        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12.5px] text-muted">
          {(book.rating || book.status === 'finished') && <Stars value={book.rating} size={13} />}
          {sub && <span className="tabular">{sub}</span>}
          {book.status === 'finished' && book.goalId && goalTitle && <span className="truncate font-medium text-good">+1 → {goalTitle}</span>}
        </div>
        <div className="mt-auto flex items-center justify-end gap-1 pt-2">
          {book.status !== 'want' && (
            <button
              type="button"
              onClick={toWant}
              disabled={setStatus.isPending}
              aria-label={`Move “${book.title}” back to Want to read`}
              title="Back to Want to read"
              className="flex h-8 items-center gap-1 rounded-full px-2.5 text-[12.5px] font-semibold text-muted transition hover:bg-surface-2 hover:text-foreground disabled:opacity-50"
            >
              <Undo2 className="size-3.5" /> Want
            </button>
          )}
          {book.status === 'want' && (
            <button
              type="button"
              onClick={start}
              disabled={setStatus.isPending}
              aria-label={`Start reading “${book.title}”`}
              className="flex h-8 items-center gap-1 rounded-full bg-surface-2 px-3 text-[12.5px] font-semibold transition active:scale-95 disabled:opacity-50"
            >
              <BookOpen className="size-3.5" /> Start reading
            </button>
          )}
          {book.status !== 'finished' && (
            <button
              type="button"
              onClick={() => setFinishing(true)}
              disabled={setStatus.isPending}
              aria-label={`Mark “${book.title}” as finished`}
              className={cn(
                'flex h-8 items-center gap-1 rounded-full px-3 text-[12.5px] font-semibold transition active:scale-95 disabled:opacity-50',
                book.status === 'reading' ? 'bg-ink text-ink-foreground' : 'text-muted hover:bg-surface-2 hover:text-foreground',
              )}
            >
              Finished <Check className="size-3.5" strokeWidth={3} />
            </button>
          )}
        </div>
      </div>
      {finishing && <FinishDialog book={book} goalTitle={goalTitle} open={finishing} onOpenChange={setFinishing} />}
    </article>
  )
}
