import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import type { Research } from '@backend'
import { useCreateResearch, useSettings, useUpdateResearch } from '@/services/queries'
import { useSharing } from '@/components/sharing/useSharing'
import { PersonPicker } from '@/components/content/Author'
import { Button } from '@/components/ui/button'
import { Field, FieldError, Input, Textarea } from '@/components/ui/input'
import { Sheet } from '@/components/ui/sheet'
import { fieldErrors } from '@/lib/errors'

const MAX_BODY = 30_000

/** "claude.ai/…" pasted without https:// still works. */
const asLink = (s: string) => (!s.trim() ? '' : /^[a-z]+:/i.test(s.trim()) ? s.trim() : `https://${s.trim()}`)

/** Adds a research note, or edits `item`. */
export function ResearchSheet({ item, onClose }: { item?: Research; onClose: (id?: string) => void }) {
  const create = useCreateResearch()
  const update = useUpdateResearch()
  const settings = useSettings()
  const shared = useSharing()?.phase === 'sharing'
  const [title, setTitle] = useState(item?.title ?? '')
  const [body, setBody] = useState(item?.body ?? '')
  const [link, setLink] = useState(item?.link ?? '')
  const [authorChoice, setAuthor] = useState(item?.author)
  const author = authorChoice ?? (item ? undefined : settings.data?.me)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const tooLong = body.trim().length > MAX_BODY

  async function submit(e: FormEvent) {
    e.preventDefault()
    setErrors({})
    const url = asLink(link)
    try {
      if (item) {
        await update.mutateAsync({ id: item.id, patch: { title, body: body.trim() || null, link: url || null, author: author ?? null } })
        toast.success('Guardado')
        onClose()
      } else {
        const made = await create.mutateAsync({ title, body: body.trim() || undefined, link: url || undefined, author })
        toast.success('Investigación guardada 🔎')
        onClose(made.id)
      }
    } catch (err) {
      const fe = fieldErrors(err)
      if (fe) setErrors(fe)
    }
  }

  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={item ? 'Editar investigación' : 'Nueva investigación'}
      description={item ? undefined : 'Copia la respuesta de Claude y pégala aquí.'}
      footer={
        <Button type="submit" form="research-form" size="lg" className="w-full" disabled={create.isPending || update.isPending || !title.trim() || tooLong}>
          {item ? 'Guardar cambios' : 'Guardar'}
        </Button>
      }
    >
      <form id="research-form" onSubmit={submit} className="flex flex-col gap-5 pt-2" noValidate>
        <Field label="Título" htmlFor="r-title" error={errors.title}>
          <Input id="r-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Qué ganchos funcionan en running" maxLength={200} autoComplete="off" autoFocus={!item} />
        </Field>
        {(shared || author) && (
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-muted">Añadida por</span>
            <PersonPicker label="Añadida por" value={author} onChange={setAuthor} />
          </div>
        )}
        <Field
          label="Texto"
          htmlFor="r-body"
          error={tooLong ? `Es demasiado largo: ${body.trim().length.toLocaleString('es-ES')} de 30.000 caracteres. Repártelo en dos.` : errors.body}
          hint="Los títulos, listas y tablas de Claude se verán con su formato."
        >
          <Textarea id="r-body" value={body} onChange={(e) => setBody(e.target.value)} rows={10} />
        </Field>
        <Field label="Enlace (opcional)" htmlFor="r-link" error={errors.link && 'Ese enlace no parece correcto.'} hint="A la conversación de Claude o a la fuente.">
          <Input id="r-link" type="url" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://claude.ai/share/…" autoCapitalize="none" autoComplete="off" />
        </Field>
        <FieldError>{errors._form}</FieldError>
      </form>
    </Sheet>
  )
}
