import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Archive, Trash } from 'lucide-react'
import { today, type ContentFormat, type ContentItem, type ContentStage } from '@backend'
import { useContentTopics, useCreateContent, useDeleteContent, useGoals, useMoveContent, useSettings, useUpdateContent } from '@/services/queries'
import { Sheet } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/dialog'
import { Field, FieldError, Input, Textarea } from '@/components/ui/input'
import { SegmentedControl } from '@/components/ui/segmented'
import { CONTENT_FORMATS, CONTENT_STAGES, FORMAT_LABEL, SEED_TOPICS, STAGE_META } from '@/lib/content'
import { fieldErrors } from '@/lib/errors'
import { Emoji } from '@/lib/emoji'
import { cn } from '@/lib/utils'
import { useSharing } from '@/components/sharing/useSharing'
import { PersonPicker } from './Author'
import { GoalPicker } from './GoalPicker'

const orNull = (s: string) => (s.trim() ? s : null)
const orUndef = (s: string) => (s.trim() ? s : undefined)

/**
 * Create (no `item`) or edit a content card. Edits are saved with the footer button; the stage
 * menu and delete act straight away.
 */
export function ContentSheet({ item, onClose }: { item?: ContentItem; onClose: () => void }) {
  const editing = !!item
  const create = useCreateContent()
  const update = useUpdateContent()
  const move = useMoveContent()
  const del = useDeleteContent()
  const topics = useContentTopics()
  const settings = useSettings()
  const goals = useGoals()

  const [title, setTitle] = useState(item?.title ?? '')
  const [format, setFormat] = useState<ContentFormat>(item?.format ?? 'reel')
  const [topic, setTopic] = useState(item?.topic ?? '')
  const [hook, setHook] = useState(item?.hook ?? '')
  const [script, setScript] = useState(item?.script ?? '')
  const [shotList, setShotList] = useState(item?.shotList ?? '')
  const [notes, setNotes] = useState(item?.notes ?? '')
  // undefined = untouched: a new card then takes the default goal from settings.
  const [goalChoice, setGoalChoice] = useState<string | undefined>(item ? (item.goalId ?? '') : undefined)
  // undefined = untouched: a new card then takes whoever uses this device.
  const [authorChoice, setAuthor] = useState(item?.author)
  const shared = useSharing()?.phase === 'sharing'
  const author = authorChoice ?? (item ? undefined : settings.data?.me)
  const [postedDate, setPostedDate] = useState(item?.postedDate ?? today())
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [confirmDelete, setConfirmDelete] = useState(false)

  const goalValue = goalChoice ?? settings.data?.contentGoalId ?? ''
  const goalTitle = (id?: string) => goals.data?.find((g) => g.id === id)?.title
  const suggestions = topics.data && topics.data.length > 0 ? topics.data : SEED_TOPICS
  const busy = create.isPending || update.isPending
  const posted = item?.stage === 'posted'

  async function submit(e: FormEvent) {
    e.preventDefault()
    setErrors({})
    try {
      if (item) {
        await update.mutateAsync({
          id: item.id,
          patch: {
            title,
            format,
            topic: orNull(topic),
            hook: orNull(hook),
            script: orNull(script),
            shotList: orNull(shotList),
            notes: orNull(notes),
            goalId: goalValue || null,
            author: author ?? null,
            ...(posted ? { postedDate } : {}),
          },
        })
        toast.success('Guardado')
        onClose()
      } else {
        await create.mutateAsync({
          title,
          format,
          topic: orUndef(topic),
          hook: orUndef(hook),
          script: orUndef(script),
          shotList: orUndef(shotList),
          notes: orUndef(notes),
          author,
          ...(goalChoice !== undefined ? { goalId: goalChoice || null } : {}),
        })
        toast.success('Idea añadida 💡')
        onClose()
      }
    } catch (err) {
      const fe = fieldErrors(err)
      if (fe) setErrors(fe)
    }
  }

  function moveTo(stage: ContentStage) {
    if (!item || stage === item.stage) return
    move.mutate(
      { id: item.id, stage },
      {
        onSuccess: (moved) => {
          const g = goalTitle(moved.goalId)
          if (stage === 'discarded') toast.success('Guardada en Ideas descartadas')
          else if (stage === 'posted') toast.success(g ? `¡Publicado! 🎉 +1 → ${g}` : '¡Publicado! 🎉')
          else if (item.stage === 'posted' && g) toast.success(`Movida a ${STAGE_META[stage].label} · −1 en ${g}`)
          else toast.success(`Movida a ${STAGE_META[stage].label}`)
        },
      },
    )
  }

  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={editing ? 'Editar tarjeta' : 'Nueva idea'}
      description={editing ? undefined : 'Apúntala ya; los detalles, cuando quieras.'}
      footer={
        <Button type="submit" form="content-form" size="lg" className="w-full" disabled={busy || !title.trim()}>
          {editing ? 'Guardar cambios' : 'Añadir a Ideas'}
        </Button>
      }
    >
      <form id="content-form" onSubmit={submit} className="flex flex-col gap-5 pt-2" noValidate>
        <Field label="Título" htmlFor="c-title" error={errors.title}>
          <Input
            id="c-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Qué llevo en la bolsa del gimnasio"
            aria-invalid={!!errors.title}
            autoComplete="off"
            autoFocus={!editing}
          />
        </Field>

        {(shared || author) && (
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-muted">Idea de</span>
            <PersonPicker label="Idea de" value={author} onChange={setAuthor} />
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-muted">Formato</span>
          <SegmentedControl<ContentFormat>
            label="Formato"
            value={format}
            onChange={setFormat}
            options={CONTENT_FORMATS.map((f) => ({ value: f, label: FORMAT_LABEL[f] }))}
          />
          <FieldError>{errors.format}</FieldError>
        </div>

        <Field label="Tema" htmlFor="c-topic" error={errors.topic}>
          <Input id="c-topic" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Fitness" autoComplete="off" aria-invalid={!!errors.topic} />
          <div className="flex flex-wrap gap-1.5 pt-1">
            {suggestions.map((t) => {
              const active = topic.trim().toLowerCase() === t.toLowerCase()
              return (
                <button
                  key={t}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTopic(active ? '' : t)}
                  className={cn(
                    'h-8 rounded-full px-3 text-[13px] font-semibold transition active:scale-95',
                    active ? 'bg-ink text-ink-foreground' : 'bg-surface-2 text-foreground/80 hover:text-foreground',
                  )}
                >
                  {t}
                </button>
              )
            })}
          </div>
        </Field>

        <Field label="Gancho" htmlFor="c-hook" error={errors.hook} hint="La primera frase o los primeros 2 segundos.">
          <Input id="c-hook" value={hook} onChange={(e) => setHook(e.target.value)} placeholder="Por qué dejé de posponer la alarma" autoComplete="off" />
        </Field>
        <Field label="Guion" htmlFor="c-script" error={errors.script}>
          <Textarea id="c-script" value={script} onChange={(e) => setScript(e.target.value)} rows={3} />
        </Field>
        <Field label="Planos" htmlFor="c-shots" error={errors.shotList} hint="Un plano por línea.">
          <Textarea id="c-shots" value={shotList} onChange={(e) => setShotList(e.target.value)} rows={3} />
        </Field>
        <Field label="Notas" htmlFor="c-notes" error={errors.notes}>
          <Textarea id="c-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
        </Field>

        <Field label="Suma para" htmlFor="c-goal" error={errors.goalId} hint="Al publicar, suma +1 a esta meta.">
          <GoalPicker id="c-goal" value={goalValue} onChange={setGoalChoice} invalid={!!errors.goalId} />
        </Field>

        {posted && (
          <Field label="Publicado el" htmlFor="c-posted" error={errors.postedDate}>
            <Input
              id="c-posted"
              type="date"
              max={today()}
              value={postedDate}
              onChange={(e) => setPostedDate(e.target.value || today())}
              aria-invalid={!!errors.postedDate}
            />
          </Field>
        )}

        <FieldError>{errors._form}</FieldError>
      </form>

      {item && (
        <div className="mt-10 space-y-6">
          <div>
            <h3 className="mb-2 text-[13px] font-medium text-muted">Mover a</h3>
            <div role="radiogroup" aria-label="Etapa" className="flex flex-wrap gap-1.5">
              {CONTENT_STAGES.map((s) => {
                const active = s === item.stage
                return (
                  <button
                    key={s}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={move.isPending}
                    onClick={() => moveTo(s)}
                    className={cn(
                      'flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition active:scale-95 disabled:opacity-60',
                      active ? 'bg-ink text-ink-foreground' : 'bg-surface-2 text-foreground/80 hover:text-foreground',
                    )}
                  >
                    <Emoji className="text-[14px]">{STAGE_META[s].emoji}</Emoji>
                    {STAGE_META[s].label}
                  </button>
                )
              })}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {item.stage !== 'discarded' && (
              <Button
                variant="outline"
                disabled={move.isPending}
                onClick={() => {
                  onClose()
                  moveTo('discarded')
                }}
              >
                <Archive className="size-4" /> Descartar
              </Button>
            )}
            <Button variant="danger" onClick={() => setConfirmDelete(true)}>
              <Trash className="size-4" /> Borrar tarjeta
            </Button>
          </div>
          <ConfirmDialog
            open={confirmDelete}
            onOpenChange={setConfirmDelete}
            title="¿Borrar esta tarjeta?"
            description={
              posted && item.goalId && goalTitle(item.goalId)
                ? `Se borrará «${item.title}» y, con ella, su +1 en «${goalTitle(item.goalId)}».`
                : `Se borrará «${item.title}». No se puede deshacer.`
            }
            confirmLabel="Borrar"
            destructive
            busy={del.isPending}
            onConfirm={() => {
              // Close first, so the board doesn't look for a card that's gone.
              setConfirmDelete(false)
              onClose()
              del.mutate(item.id)
            }}
          />
        </div>
      )}
    </Sheet>
  )
}
