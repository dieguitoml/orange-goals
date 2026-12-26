import { useEffect, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import type { Book, BookStatus } from '@backend'
import { useBooks } from '@/services/queries'
import { PageHeader, SectionTitle } from '@/components/PageHeader'
import { EmptyState, ErrorState, LoadingState } from '@/components/States'
import { BookCard } from '@/components/books/BookCard'
import { BookSheet } from '@/components/books/BookSheet'
import { SHELVES, STATUS_META } from '@/components/books/BookBits'
import { useGoalTitles } from '@/components/calendar/hooks'
import { Emoji } from '@/lib/emoji'

const EMPTY: Record<BookStatus, string> = {
  reading: 'Nada en la mesita de noche. Empieza uno de Quiero leer.',
  want: 'Apunta aquí los libros que te apetece leer.',
  finished: 'Aquí irán los libros que termines.',
}

/** The bookshelf. URL params: `book` (open a book), `new=1` (new book; the floating button sets it). */
export function BooksScreen() {
  const books = useBooks()
  const goalTitles = useGoalTitles()
  const [params, setParams] = useSearchParams()
  const bookId = params.get('book')
  const creating = params.get('new') === '1'
  const shelves = useMemo(() => {
    const by: Record<BookStatus, Book[]> = { reading: [], want: [], finished: [] }
    for (const b of books.data ?? []) by[b.status].push(b)
    return by
  }, [books.data])
  const open = bookId ? books.data?.find((b) => b.id === bookId) : undefined
  const set = (k: string, v: string | null) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p)
        if (v === null) n.delete(k)
        else n.set(k, v)
        return n
      },
      { replace: true },
    )

  useEffect(() => {
    if (bookId && books.data && !books.isFetching && !open) {
      toast.error('Ese libro ya no existe.')
      set('book', null)
    }
  }, [bookId, books.data, books.isFetching, open])

  if (books.isPending) return <LoadingState rows={4} className="pt-4" />
  if (books.isError) return <ErrorState error={books.error} onRetry={() => void books.refetch()} />
  const year = new Date().getFullYear()
  const thisYear = shelves.finished.filter((b) => b.finishedDate?.startsWith(String(year))).length

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Tu estantería"
        title="Libros"
        subtitle={`${shelves.reading.length} leyendo · ${shelves.want.length} por leer · ${thisYear} ${thisYear === 1 ? 'terminado' : 'terminados'} en ${year}`}
      />
      {books.data.length === 0 ? (
        <div className="rounded-[var(--radius-card)] bg-surface shadow-card">
          <EmptyState emoji="📚" title="Tu estantería está vacía" message="Añade un libro que estés leyendo o que quieras leer. Cada uno que termines cuenta para tu meta de lectura." />
        </div>
      ) : (
        <div className="space-y-10">
          {SHELVES.map((s) => (
            <section key={s} aria-label={STATUS_META[s].label}>
              <SectionTitle>
                <span className="inline-flex items-center gap-2">
                  <Emoji className="text-[16px]">{STATUS_META[s].emoji}</Emoji>
                  {STATUS_META[s].label}
                  <span className="tabular rounded-full bg-surface-2 px-2 py-0.5 text-[12px] font-semibold text-muted">{shelves[s].length}</span>
                </span>
              </SectionTitle>
              {shelves[s].length === 0 ? (
                <p className="rounded-3xl bg-surface-2/60 px-4 py-6 text-center text-[13px] text-muted">{EMPTY[s]}</p>
              ) : (
                <ul className="grid gap-3 lg:grid-cols-2">
                  {shelves[s].map((b) => (
                    <li key={b.id}>
                      <BookCard book={b} goalTitle={b.goalId ? goalTitles.get(b.goalId) : undefined} onOpen={() => set('book', b.id)} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      )}
      {open && <BookSheet key={`${open.id}-${open.updatedAt}`} book={open} onClose={() => set('book', null)} />}
      {creating && <BookSheet key="new" onClose={() => set('new', null)} />}
    </div>
  )
}
