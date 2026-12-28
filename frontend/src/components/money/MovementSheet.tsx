import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Trash } from 'lucide-react'
import { MOVEMENT_CATEGORIES, today, type LocalDate, type Movement, type MovementType } from '@backend'
import { useCreateMovement, useDeleteMovement, useSettings, useUpdateMovement } from '@/services/queries'
import { useSharing } from '@/components/sharing/useSharing'
import { PersonPicker } from '@/components/content/Author'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/dialog'
import { Field, FieldError, Input } from '@/components/ui/input'
import { SegmentedControl } from '@/components/ui/segmented'
import { Sheet } from '@/components/ui/sheet'
import { Emoji } from '@/lib/emoji'
import { fieldErrors } from '@/lib/errors'
import { amountText, categoryMeta, euros, parseAmount } from '@/lib/money'
import { cn } from '@/lib/utils'

/** Adds a movement (on `defaultDate`), or edits `item`. `onSaved` gets its date, to show that month. */
export function MovementSheet({ item, defaultDate = today(), onClose, onSaved }: { item?: Movement; defaultDate?: LocalDate; onClose: () => void; onSaved: (date: LocalDate) => void }) {
  const create = useCreateMovement()
  const update = useUpdateMovement()
  const del = useDeleteMovement()
  const settings = useSettings()
  const shared = useSharing()?.phase === 'sharing'
  const [type, setType] = useState<MovementType>(item?.type ?? 'expense')
  const [amount, setAmount] = useState(item ? amountText(item.amount) : '')
  const [category, setCategory] = useState(item?.category)
  const [date, setDate] = useState<string>(item?.date ?? defaultDate)
  const [note, setNote] = useState(item?.note ?? '')
  const [authorChoice, setAuthor] = useState(item?.author)
  const author = authorChoice ?? (item ? undefined : settings.data?.me)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [confirming, setConfirming] = useState(false)
  const who = type === 'expense' ? 'Quién ha pagado' : 'Quién lo ha cobrado'

  function chooseType(next: MovementType) {
    if (next === type) return
    setType(next)
    setCategory(next === item?.type ? item.category : undefined)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const cents = parseAmount(amount)
    const missing = {
      ...(cents === null ? { amount: amount.trim() ? 'Escribe un importe como 12,50.' : 'Escribe el importe.' } : {}),
      ...(!category ? { category: 'Elige una categoría.' } : {}),
      ...(!date ? { date: 'Elige una fecha.' } : {}),
    }
    setErrors(missing)
    if (cents === null || !category || !date) return
    try {
      if (item) {
        await update.mutateAsync({ id: item.id, patch: { type, amount: cents, category, date, note: note.trim() || null, author: author ?? null } })
        toast.success('Guardado')
      } else {
        await create.mutateAsync({ type, amount: cents, category, date, note: note.trim() || undefined, author })
        toast.success(type === 'expense' ? 'Gasto apuntado' : 'Ingreso apuntado')
      }
      onSaved(date)
    } catch (err) {
      const fe = fieldErrors(err)
      if (fe) setErrors(fe)
    }
  }

  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={item ? 'Editar movimiento' : 'Nuevo movimiento'}
      footer={
        <Button type="submit" form="movement-form" size="lg" className="w-full" disabled={create.isPending || update.isPending || del.isPending}>
          {item ? 'Guardar cambios' : type === 'expense' ? 'Apuntar gasto' : 'Apuntar ingreso'}
        </Button>
      }
    >
      <form id="movement-form" onSubmit={submit} className="flex flex-col gap-5 pt-2" noValidate>
        <SegmentedControl<MovementType>
          label="Tipo"
          value={type}
          onChange={chooseType}
          options={[
            { value: 'expense', label: 'Gasto' },
            { value: 'income', label: 'Ingreso' },
          ]}
        />
        <Field label="Importe" htmlFor="m-amount" error={errors.amount}>
          <div className="relative">
            <Input
              id="m-amount"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0,00"
              aria-invalid={!!errors.amount}
              autoComplete="off"
              autoFocus={!item}
              className="font-display tabular h-16 pr-12 text-[28px] font-medium"
            />
            <span aria-hidden className="font-display pointer-events-none absolute inset-y-0 right-5 grid place-items-center text-[24px] text-muted">
              €
            </span>
          </div>
        </Field>
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-muted">Categoría</span>
          <div role="radiogroup" aria-label="Categoría" className="flex flex-wrap gap-2">
            {MOVEMENT_CATEGORIES[type].map((id) => {
              const { label, emoji } = categoryMeta(type, id)
              const active = id === category
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setCategory(id)}
                  className={cn('flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[13.5px] font-medium transition active:scale-[0.97]', active ? 'bg-ink text-ink-foreground' : 'bg-surface-2/70')}
                >
                  <Emoji>{emoji}</Emoji>
                  {label}
                </button>
              )
            })}
          </div>
          <FieldError>{errors.category}</FieldError>
        </div>
        <Field label="Concepto (opcional)" htmlFor="m-note" error={errors.note}>
          <Input id="m-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder={type === 'expense' ? 'Zapatillas para la media' : 'Reel para una marca'} maxLength={200} autoComplete="off" />
        </Field>
        <Field label="Fecha" htmlFor="m-date" error={errors.date}>
          <Input id="m-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-invalid={!!errors.date} className="min-w-0" />
        </Field>
        {(shared || author) && (
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-muted">{who}</span>
            <PersonPicker label={who} value={author} onChange={setAuthor} />
          </div>
        )}
        <FieldError>{errors._form}</FieldError>
        {item && (
          <Button type="button" variant="danger" className="self-start" onClick={() => setConfirming(true)}>
            <Trash className="size-4" /> Borrar
          </Button>
        )}
      </form>
      {item && (
        <ConfirmDialog
          open={confirming}
          onOpenChange={setConfirming}
          title="¿Borrar este movimiento?"
          description={`Se borrará «${item.note ?? categoryMeta(item.type, item.category).label}», de ${euros(item.amount)}. Si compartes, también se borra para la otra persona.`}
          confirmLabel="Borrar"
          destructive
          busy={del.isPending}
          onConfirm={() => {
            setConfirming(false)
            onClose()
            del.mutate(item.id)
          }}
        />
      )}
    </Sheet>
  )
}
