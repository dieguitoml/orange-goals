import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { ChevronLeft, ExternalLink, Pencil, Trash } from 'lucide-react'
import { toLocalDate, type Research } from '@backend'
import { useDeleteResearch, useResearch } from '@/services/queries'
import { PageHeader } from '@/components/PageHeader'
import { EmptyState, ErrorState, LoadingState } from '@/components/States'
import { AuthorChip } from '@/components/content/Author'
import { Markdown } from '@/components/research/Markdown'
import { ResearchSheet } from '@/components/research/ResearchSheet'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/dialog'
import { shortDate } from '@/lib/format'
import { cn } from '@/lib/utils'

/** What comes before the second heading, without Markdown signs, for the list. */
const preview = (body: string) =>
  (body.trim().split(/\n#{1,6} /)[0] ?? '')
    .slice(0, 600)
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^[\s>#|*+-]+|[*_`|]+|-{3,}/gm, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const minutes = (body: string) => Math.max(1, Math.round(body.split(/\s+/).length / 200))

/** Research about content, shared like the board. URL params: `doc` (read one), `new=1` (add one). */
export function ResearchScreen() {
  const research = useResearch()
  const [params, setParams] = useSearchParams()
  const docId = params.get('doc')
  const creating = params.get('new') === '1'
  const doc = docId ? research.data?.find((r) => r.id === docId) : undefined

  useEffect(() => {
    if (docId && research.data && !research.isFetching && !doc) {
      toast.error('Esa investigación ya no existe.')
      setParams({}, { replace: true })
    }
  }, [docId, research.data, research.isFetching, doc, setParams])
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [docId])

  if (research.isPending) return <LoadingState rows={4} className="pt-4" />
  if (research.isError) return <ErrorState error={research.error} onRetry={() => void research.refetch()} />

  const n = research.data.length
  return (
    <div className="animate-fade-up">
      {doc ? (
        <Reader item={doc} onBack={() => setParams({})} />
      ) : (
        <>
          <PageHeader eyebrow="Contenido" title="Investigaciones" subtitle={n > 0 ? `${n} ${n === 1 ? 'guardada' : 'guardadas'}` : undefined} />
          {n === 0 ? (
            <div className="rounded-[var(--radius-card)] bg-surface shadow-card">
              <EmptyState emoji="🔎" title="Aún no hay investigaciones" message="Cuando investigues algo sobre contenido con Claude, toca «Nueva investigación» y pega aquí su respuesta." />
            </div>
          ) : (
            <ul className="grid gap-3 lg:grid-cols-2">
              {research.data.map((r, i) => (
                <li key={r.id} className={i === 0 ? 'lg:col-span-2' : undefined}>
                  <button type="button" onClick={() => setParams({ doc: r.id })} className={cn(
                        'flex h-full w-full flex-col rounded-[var(--radius-card)] p-6 text-left transition active:scale-[0.99]',
                        i === 0 ? 'bg-gradient-to-br from-soft to-surface-2 ring-1 ring-primary/15' : 'bg-surface shadow-card',
                      )}
                    >
                    {i === 0 && n > 1 && <span className="mb-2 text-[13px] font-medium text-primary">La última</span>}
                    <h2 className={cn('font-display font-medium leading-snug tracking-tight [overflow-wrap:anywhere]', i === 0 ? 'text-[23px]' : 'text-[18px]')}>{r.title}</h2>
                    {r.body && <p className="mb-1 mt-2 line-clamp-3 text-[14px] leading-relaxed text-muted">{preview(r.body)}</p>}
                    <Meta item={r} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {creating && <ResearchSheet key="new" onClose={(id) => setParams(id ? { doc: id } : docId ? { doc: docId } : {}, { replace: true })} />}
    </div>
  )
}

const Meta = ({ item }: { item: Research }) => (
  <div className="mt-auto flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-3 text-[13px] text-muted">
    {item.author && <AuthorChip name={item.author} />}
    <span>{shortDate(toLocalDate(new Date(item.createdAt)))}</span>
    {item.body && <span>{minutes(item.body)} min de lectura</span>}
  </div>
)

function Reader({ item, onBack }: { item: Research; onBack: () => void }) {
  const del = useDeleteResearch()
  const [editing, setEditing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  return (
    <article className="mx-auto max-w-2xl pt-3">
      <button type="button" onClick={onBack} className="-ml-2 mb-1 flex h-10 items-center gap-0.5 pr-3 text-[15px] font-medium text-muted hover:text-foreground">
        <ChevronLeft className="size-5" /> Investigaciones
      </button>
      <h1 className="font-display text-[32px] font-medium leading-[1.12] tracking-tight [text-wrap:balance] [overflow-wrap:anywhere]">{item.title}</h1>
      <Meta item={item} />
      {item.link && (
        <a href={item.link} target="_blank" rel="noreferrer" className="mt-3 inline-flex max-w-full items-center gap-1.5 text-[14px] font-semibold text-primary">
          <ExternalLink className="size-4 shrink-0" /> <span className="truncate">{item.link.replace(/^https?:\/\//, '')}</span>
        </a>
      )}
      {item.body && (
        <div className="mt-6">
          <Markdown>{item.body}</Markdown>
        </div>
      )}
      <div className="mt-6 flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => setEditing(true)}>
          <Pencil className="size-4" /> Editar
        </Button>
        <Button variant="danger" onClick={() => setConfirming(true)}>
          <Trash className="size-4" /> Borrar
        </Button>
      </div>
      {editing && <ResearchSheet item={item} onClose={() => setEditing(false)} />}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="¿Borrar esta investigación?"
        description={`Se borrará «${item.title}». Si compartes, también se borra para la otra persona.`}
        confirmLabel="Borrar"
        destructive
        busy={del.isPending}
        onConfirm={() => {
          setConfirming(false)
          onBack()
          del.mutate(item.id)
        }}
      />
    </article>
  )
}
