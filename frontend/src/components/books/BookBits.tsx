import { useState } from 'react'
import { toast } from 'sonner'
import { Star } from 'lucide-react'
import { today, type Book, type BookStatus } from '@backend'
import { useSetBookStatus } from '@/services/queries'
import { ConfirmDialog } from '@/components/ui/dialog'
import { FieldError, Input } from '@/components/ui/input'
import { fieldErrors } from '@/lib/errors'
import { cn } from '@/lib/utils'

export const STATUS_META: Record<BookStatus, { label: string; emoji: string; tint: string }> = {
  reading: { label: 'Reading', emoji: '📖', tint: '#4F7CAC' },
  want: { label: 'Want to read', emoji: '🔖', tint: '#E0A526' },
  finished: { label: 'Finished', emoji: '✅', tint: '#4C9F70' },
}
/** Shelf order. */
export const SHELVES: BookStatus[] = ['reading', 'want', 'finished']

/** 1–5 stars. With `onChange`, tapping sets the rating and tapping the current star clears it. */
export function Stars({ value, onChange, size = 16, className }: { value?: number; onChange?: (v: number | null) => void; size?: number; className?: string }) {
  const v = value ?? 0
  if (!onChange)
    return (
      <span className={cn('inline-flex gap-0.5', className)} role="img" aria-label={value ? `${value} of 5 stars` : 'Not rated'}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Star key={n} style={{ width: size, height: size }} className={n <= v ? 'fill-warn text-warn' : 'text-muted/40'} aria-hidden />
        ))}
      </span>
    )
  return (
    <span className={cn('inline-flex gap-1', className)} role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={v === n}
          aria-label={`${n} star${n === 1 ? '' : 's'}${v === n ? ' (tap to clear)' : ''}`}
          onClick={() => onChange(v === n ? null : n)}
          className="grid size-10 place-items-center rounded-full transition active:scale-90 hover:bg-surface-2"
        >
          <Star style={{ width: size, height: size }} className={n <= v ? 'fill-warn text-warn' : 'text-muted/50'} />
        </button>
      ))}
    </span>
  )
}

/**
 * "Finished ✓": asks for the finish date (default today, never in the future), then moves the book
 * to Finished. A linked goal gets +1 (toast).
 */
export function FinishDialog({ book, goalTitle, open, onOpenChange }: { book: Book; goalTitle?: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const setStatus = useSetBookStatus()
  const [date, setDate] = useState(today())
  const [error, setError] = useState<string>()

  const finish = () => {
    setError(undefined)
    setStatus.mutate(
      { id: book.id, status: 'finished', date },
      {
        onSuccess: (b) => {
          onOpenChange(false)
          toast.success(b.goalId && goalTitle ? `Finished 🎉 +1 → ${goalTitle}` : 'Finished 🎉')
        },
        onError: (e) => {
          const fe = fieldErrors(e)
          if (fe) setError(Object.values(fe)[0])
        },
      },
    )
  }

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Finished “${book.title}”?`}
      description={goalTitle && book.goalId ? `It adds +1 to “${goalTitle}”.` : undefined}
      confirmLabel="Finished ✓"
      busy={setStatus.isPending}
      onConfirm={finish}
      confirmTestId="confirm-finish"
    >
      <label className="mt-4 block text-[13px] font-medium text-muted" htmlFor={`fin-${book.id}`}>
        Finished on
      </label>
      <Input id={`fin-${book.id}`} type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value || today())} className="mt-1.5" aria-invalid={!!error} />
      <FieldError>{error}</FieldError>
    </ConfirmDialog>
  )
}
