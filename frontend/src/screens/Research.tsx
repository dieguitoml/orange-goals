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
import { Card } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/dialog'
import { shortDate } from '@/lib/format'

/** The first lines without Markdown signs, for the list. */
const preview = (body: string) =>
  body
    .slice(0, 600)
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^[\s>#|*+-]+|[*_`|]+|-{3,}/gm, ' ')
    .replace(/\s+/g, ' ')
    .trim()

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
              {research.data.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => setParams({ doc: r.id })} className="h-full w-full rounded-3xl bg-surface p-5 text-left shadow-card transition active:scale-[0.99]">
                    <h2 className="text-[16px] font-medium leading-snug tracking-tight">{r.title}</h2>
                    {r.body && <p className="mt-1.5 line-clamp-3 text-[13.5px] leading-relaxed text-muted">{preview(r.body)}</p>}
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
  <div className="mt-3 flex items-center gap-2 text-[12.5px] text-muted">
    {item.author && <AuthorChip name={item.author} />}
    <span>{shortDate(toLocalDate(new Date(item.createdAt)))}</span>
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
      <h1 className="text-[28px] font-medium leading-tight tracking-tight [overflow-wrap:anywhere]">{item.title}</h1>
      <Meta item={item} />
      {item.link && (
        <a href={item.link} target="_blank" rel="noreferrer" className="mt-3 inline-flex max-w-full items-center gap-1.5 text-[14px] font-semibold text-primary">
          <ExternalLink className="size-4 shrink-0" /> <span className="truncate">{item.link.replace(/^https?:\/\//, '')}</span>
        </a>
      )}
      {item.body && (
        <Card className="mt-5">
          <Markdown>{item.body}</Markdown>
        </Card>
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
