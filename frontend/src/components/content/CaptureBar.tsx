import { useRef, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { ArrowUp, Inbox } from 'lucide-react'
import { useCaptureThought } from '@/services/queries'
import { FieldError } from '@/components/ui/input'
import { fieldErrors } from '@/lib/errors'
import { cn } from '@/lib/utils'
import { InboxSheet } from './InboxSheet'

/** One input to jot a thought down, plus the Inbox chip. Focus stays put to capture several in a row. */
export function CaptureBar({ inboxCount }: { inboxCount: number }) {
  const capture = useCaptureThought()
  const input = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [error, setError] = useState<string>()
  const [inboxOpen, setInboxOpen] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const value = text
    if (!value.trim()) return
    setError(undefined)
    setText('')
    input.current?.focus()
    try {
      await capture.mutateAsync(value)
      toast.success('Captured to your inbox', { duration: 1800 })
    } catch (err) {
      setText((t) => t || value) // give the text back so nothing is lost
      const fe = fieldErrors(err)
      if (fe) setError(fe.text ?? Object.values(fe)[0])
    }
  }

  return (
    <div className="mb-5">
      <div className="flex items-center gap-2">
        <form onSubmit={submit} className="relative min-w-0 flex-1" noValidate>
          <input
            ref={input}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Capture a thought…"
            aria-label="Capture a thought"
            aria-invalid={!!error}
            enterKeyHint="send"
            autoComplete="off"
            maxLength={1000}
            className="h-12 w-full rounded-full border border-border/70 bg-surface pl-4.5 pr-13 text-[15px] text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.04)] outline-none transition-colors placeholder:text-muted/80 focus:border-primary focus:ring-4 focus:ring-primary/15 aria-[invalid=true]:border-danger"
          />
          <button
            type="submit"
            aria-label="Capture"
            disabled={!text.trim()}
            // Keep the keyboard open on phones: don't steal focus from the input.
            onMouseDown={(e) => e.preventDefault()}
            className="absolute right-1.5 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-ink text-ink-foreground transition active:scale-90 disabled:opacity-30"
          >
            <ArrowUp className="size-[18px]" strokeWidth={2.4} />
          </button>
        </form>
        <button
          type="button"
          onClick={() => setInboxOpen(true)}
          aria-label={`Inbox, ${inboxCount} thought${inboxCount === 1 ? '' : 's'}`}
          className={cn(
            'flex h-12 shrink-0 items-center gap-1.5 rounded-full border border-border/70 px-4 text-[14px] font-semibold transition active:scale-95',
            inboxCount > 0 ? 'bg-warn-soft text-warn' : 'bg-surface text-muted',
          )}
        >
          <Inbox className="size-[17px]" />
          <span className="max-sm:sr-only">Inbox</span>
          <span className="tabular">{inboxCount}</span>
        </button>
      </div>
      <FieldError>{error}</FieldError>
      {inboxOpen && <InboxSheet onClose={() => setInboxOpen(false)} />}
    </div>
  )
}
