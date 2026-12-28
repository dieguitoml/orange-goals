import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import type { BoardStage, ContentItem } from '@backend'
import { useContent, useGoals } from '@/services/queries'
import { PageHeader } from '@/components/PageHeader'
import { EmptyState, ErrorState, LoadingState } from '@/components/States'
import { WhoAmI } from '@/components/content/Author'
import { ContentCard } from '@/components/content/ContentCard'
import { Discarded, DiscardedButton } from '@/components/content/Discarded'
import { ContentSheet } from '@/components/content/ContentSheet'
import { areaStyle } from '@/components/AreaBadge'
import { CONTENT_STAGES, STAGE_META } from '@/lib/content'
import { Emoji } from '@/lib/emoji'
import { cn } from '@/lib/utils'

const EMPTY_HINT: Record<BoardStage, string> = {
  idea: 'Toca «Nueva idea» o apunta algo desde Hoy.',
  toRecord: 'Nada esperando a la cámara.',
  toEdit: 'Nada que editar por ahora.',
  ready: 'Aún no hay nada listo para publicar.',
  posted: 'Aquí irá lo que publiques.',
}

const isStage = (s: string | null): s is BoardStage => !!s && (CONTENT_STAGES as readonly string[]).includes(s)

/**
 * The content board. URL params: `stage` (the column shown on a phone), `card` (open a card's
 * sheet), `new=1` (open the new-idea sheet; the floating button sets it).
 */
export function ContentScreen() {
  const content = useContent()
  const goals = useGoals()
  const [params, setParams] = useSearchParams()
  const stage: BoardStage = isStage(params.get('stage')) ? (params.get('stage') as BoardStage) : 'idea'
  const cardId = params.get('card')
  const creating = params.get('new') === '1'
  const [showDiscarded, setShowDiscarded] = useState(false)

  const columns = useMemo(() => {
    const by = Object.fromEntries(CONTENT_STAGES.map((s) => [s, [] as ContentItem[]])) as Record<BoardStage, ContentItem[]>
    for (const c of content.data ?? []) if (c.stage !== 'discarded') by[c.stage].push(c)
    return by
  }, [content.data])
  const goalTitle = useMemo(() => new Map(goals.data?.map((g) => [g.id, g.title])), [goals.data])
  const discarded = useMemo(() => (content.data ?? []).filter((c) => c.stage === 'discarded').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [content.data])
  const openItem = cardId ? content.data?.find((c) => c.id === cardId) : undefined

  const setParam = (changes: Record<string, string | null>) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p)
        for (const [k, v] of Object.entries(changes)) {
          if (v === null) next.delete(k)
          else next.set(k, v)
        }
        return next
      },
      { replace: true },
    )

  // A card link to something that's gone (deleted elsewhere): say so and close.
  useEffect(() => {
    // Wait for a refetch: cached data may predate a card made elsewhere (e.g. from the inbox).
    if (cardId && content.data && !content.isFetching && !openItem) {
      toast.error('Esa tarjeta ya no existe.')
      setParam({ card: null })
    }
  }, [cardId, content.data, content.isFetching, openItem])

  if (content.isPending) return <LoadingState rows={4} className="pt-4" />
  if (content.isError) return <ErrorState error={content.error} onRetry={() => void content.refetch()} />

  const total = content.data.length
  const column = (s: BoardStage) => (
    <ul className="space-y-2.5">
      {columns[s].map((c, i) => (
        <li key={c.id}>
          <ContentCard
            item={c}
            index={i}
            count={columns[s].length}
            goalTitle={c.goalId ? goalTitle.get(c.goalId) : undefined}
            onOpen={() => setParam({ card: c.id, new: null })}
          />
        </li>
      ))}
      {columns[s].length === 0 && <li className="rounded-3xl px-4 py-8 text-center text-[13px] text-muted">{EMPTY_HINT[s]}</li>}
    </ul>
  )

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Instagram"
        title="Contenido"
        actions={<DiscardedButton count={discarded.length} open={showDiscarded} onToggle={() => setShowDiscarded(!showDiscarded)} />}
        subtitle={`${columns.idea.length} ${columns.idea.length === 1 ? 'idea' : 'ideas'} · ${columns.toRecord.length} por grabar · ${columns.toEdit.length} por editar · ${columns.ready.length} ${columns.ready.length === 1 ? 'lista' : 'listas'}`}
      />

      <WhoAmI once />

      {showDiscarded && <Discarded items={discarded} onOpen={(id) => setParam({ card: id, new: null })} onClose={() => setShowDiscarded(false)} />}

      {total === 0 ? (
        <div className="rounded-[var(--radius-card)] bg-surface shadow-card">
          <EmptyState
            emoji="🎥"
            title="Aún no hay contenido"
            message="Añade tu primera idea y ve moviéndola mientras la grabas, la editas y la publicas."
          />
        </div>
      ) : (
        <>
          {/* Phone + tablet: one column at a time with a stage switcher. */}
          <div className="lg:hidden">
            <div role="tablist" aria-label="Etapa" className="mb-4 grid grid-cols-5 gap-1 rounded-[20px] bg-surface-2 p-1">
              {CONTENT_STAGES.map((s) => {
                const active = s === stage
                return (
                  <button
                    key={s}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={`${STAGE_META[s].label}, ${columns[s].length}`}
                    onClick={() => setParam({ stage: s })}
                    className={cn(
                      'flex min-h-13 min-w-0 flex-col items-center justify-center rounded-2xl px-0.5 transition-all',
                      active ? 'bg-surface text-foreground shadow-[0_2px_8px_-4px_rgba(120,40,80,0.25)]' : 'text-muted hover:text-foreground',
                    )}
                  >
                    <span className="w-full truncate text-center text-[11.5px] font-semibold">{STAGE_META[s].short}</span>
                    <span className="tabular text-[17px] font-semibold leading-tight">{columns[s].length}</span>
                  </button>
                )
              })}
            </div>
            <div role="tabpanel" aria-label={STAGE_META[stage].label}>
              {column(stage)}
            </div>
          </div>

          {/* Desktop: all five columns. */}
          <div className="hidden gap-3 lg:grid lg:grid-cols-5">
            {CONTENT_STAGES.map((s) => (
              <section
                key={s}
                aria-label={STAGE_META[s].label}
                style={areaStyle({ color: STAGE_META[s].tint })}
                className="area-tint flex min-w-0 flex-col rounded-[26px] p-2.5 [--tint-strength:14%] dark:[--tint-strength:10%]"
              >
                <header className="flex items-center gap-1.5 px-1.5 pb-2.5 pt-1">
                  <Emoji className="text-[15px]">{STAGE_META[s].emoji}</Emoji>
                  <h2 className="font-display text-[15px] font-medium tracking-tight">{STAGE_META[s].label}</h2>
                  <span className="tabular ml-auto rounded-full bg-surface px-2 py-0.5 text-[12px] font-semibold text-muted">{columns[s].length}</span>
                </header>
                {column(s)}
              </section>
            ))}
          </div>
        </>
      )}

      {openItem && <ContentSheet key={openItem.id} item={openItem} onClose={() => setParam({ card: null })} />}
      {creating && (
        <ContentSheet key="new" onClose={() => setParam({ new: null })} />
      )}
    </div>
  )
}
