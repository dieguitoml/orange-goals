import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Trash } from 'lucide-react'
import { today, type Book } from '@backend'
import { useCreateBook, useDeleteBook, useGoals, useSettings, useUpdateBook } from '@/services/queries'
import { Sheet } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/dialog'
import { Field, FieldError, Input, Textarea } from '@/components/ui/input'
import { SegmentedControl } from '@/components/ui/segmented'
import { GoalPicker } from '@/components/content/GoalPicker'
import { fieldErrors } from '@/lib/errors'
import { Emoji } from '@/lib/emoji'
import { Stars, STATUS_META } from './BookBits'

const orNull = (s: string) => (s.trim() ? s : null)
const orUndef = (s: string) => (s.trim() ? s : undefined)

/** Create (no `book`) or edit a book. Status changes go through the quick actions on the card. */
export function BookSheet({ book, onClose }: { book?: Book; onClose: () => void }) {
  const editing = !!book
  const create = useCreateBook()
  const update = useUpdateBook()
  const del = useDeleteBook()
  const settings = useSettings()
  const goals = useGoals()

  const [title, setTitle] = useState(book?.title ?? '')
  const [author, setAuthor] = useState(book?.author ?? '')
  const [rating, setRating] = useState<number | null>(book?.rating ?? null)
  const [notes, setNotes] = useState(book?.notes ?? '')
  const [status, setStatus] = useState<'want' | 'reading'>('want')
  // undefined = untouched: a new book then takes the default goal from settings.
  const [goalChoice, setGoalChoice] = useState<string | undefined>(book ? (book.goalId ?? '') : undefined)
  const [startedDate, setStartedDate] = useState(book?.startedDate ?? '')
  const [finishedDate, setFinishedDate] = useState(book?.finishedDate ?? today())
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [confirmDelete, setConfirmDelete] = useState(false)
  const goalValue = goalChoice ?? settings.data?.readingGoalId ?? ''
  const goalTitle = goals.data?.find((g) => g.id === book?.goalId)?.title
  const finished = book?.status === 'finished'

  async function submit(e: FormEvent) {
    e.preventDefault()
    setErrors({})
    try {
      if (book) {
        await update.mutateAsync({
          id: book.id,
          patch: {
            title,
            author: orNull(author),
            rating,
            notes: orNull(notes),
            goalId: goalValue || null,
            startedDate: startedDate || null,
            ...(finished ? { finishedDate } : {}),
          },
        })
        toast.success('Guardado')
      } else {
        await create.mutateAsync({
          title,
          author: orUndef(author),
          status,
          ...(rating ? { rating } : {}),
          notes: orUndef(notes),
          ...(goalChoice !== undefined ? { goalId: goalChoice || null } : {}),
        })
        toast.success(status === 'reading' ? 'A tu mesita de noche 📖' : 'Añadido a Quiero leer 🔖')
      }
      onClose()
    } catch (err) {
      const fe = fieldErrors(err)
      if (fe) setErrors(fe)
    }
  }

  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={editing ? 'Editar libro' : 'Nuevo libro'}
      footer={
        <Button type="submit" form="book-form" size="lg" className="w-full" disabled={create.isPending || update.isPending || !title.trim()}>
          {editing ? 'Guardar cambios' : 'Añadir libro'}
        </Button>
      }
    >
      <form id="book-form" onSubmit={submit} className="flex flex-col gap-5 pt-2" noValidate>
        <Field label="Título" htmlFor="b-title" error={errors.title}>
          <Input id="b-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Hábitos atómicos" aria-invalid={!!errors.title} autoComplete="off" autoFocus={!editing} />
        </Field>
        <Field label="Autor/a" htmlFor="b-author" error={errors.author}>
          <Input id="b-author" value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="James Clear" autoComplete="off" />
        </Field>

        {!editing && (
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-muted">Estantería</span>
            <SegmentedControl<'want' | 'reading'>
              label="Estantería"
              value={status}
              onChange={setStatus}
              options={[
                { value: 'want', label: STATUS_META.want.label, icon: <Emoji>{STATUS_META.want.emoji}</Emoji> },
                { value: 'reading', label: STATUS_META.reading.label, icon: <Emoji>{STATUS_META.reading.emoji}</Emoji> },
              ]}
            />
          </div>
        )}

        <div className="flex flex-col gap-1">
          <span className="text-[13px] font-medium text-muted">Valoración</span>
          <div className="flex items-center gap-2">
            <Stars value={rating ?? undefined} onChange={setRating} size={22} className="-ml-2" />
            {rating && (
              <button type="button" onClick={() => setRating(null)} className="text-[13px] font-semibold text-muted hover:text-foreground">
                Quitar
              </button>
            )}
          </div>
          <FieldError>{errors.rating}</FieldError>
        </div>

        <Field label="Notas" htmlFor="b-notes" error={errors.notes}>
          <Textarea id="b-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder="Lo que te llevas de él" />
        </Field>

        <Field label="Cuenta para" htmlFor="b-goal" error={errors.goalId} hint="Al terminarlo suma +1 a esta meta.">
          <GoalPicker id="b-goal" value={goalValue} onChange={setGoalChoice} invalid={!!errors.goalId} />
        </Field>

        {editing && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Empezado" htmlFor="b-started" error={errors.startedDate}>
              <Input id="b-started" type="date" max={today()} value={startedDate} onChange={(e) => setStartedDate(e.target.value)} className="min-w-0" />
            </Field>
            {finished && (
              <Field label="Terminado" htmlFor="b-finished" error={errors.finishedDate}>
                <Input id="b-finished" type="date" max={today()} value={finishedDate} onChange={(e) => setFinishedDate(e.target.value || today())} className="min-w-0" />
              </Field>
            )}
          </div>
        )}

        <FieldError>{errors._form}</FieldError>
      </form>

      {book && (
        <div className="mt-8 pb-2">
          <Button variant="danger" onClick={() => setConfirmDelete(true)}>
            <Trash className="size-4" /> Borrar libro
          </Button>
          <ConfirmDialog
            open={confirmDelete}
            onOpenChange={setConfirmDelete}
            title="¿Borrar este libro?"
            description={
              finished && book.goalId && goalTitle
                ? `Se borrará «${book.title}», y con él su +1 en «${goalTitle}».`
                : `Se borrará «${book.title}». No se puede deshacer.`
            }
            confirmLabel="Borrar"
            destructive
            busy={del.isPending}
            onConfirm={() => {
              setConfirmDelete(false)
              onClose()
              del.mutate(book.id)
            }}
          />
        </div>
      )}
    </Sheet>
  )
}
