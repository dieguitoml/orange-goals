import { useState } from 'react'
import { Check, Plus } from 'lucide-react'
import { emptyMandala, type Mandala } from '@backend'
import { SectionTitle } from '@/components/PageHeader'
import { ErrorState } from '@/components/States'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/dialog'
import { SegmentedControl } from '@/components/ui/segmented'
import { useClearMandala, useMandala } from '@/services/queries'
import { cn } from '@/lib/utils'
import { countActions, pillarName, pillarStyle, SQUARE, type Block } from './layout'
import { MandalaSheet } from './MandalaSheet'

/** On a small screen the full chart opens at the main goal. Must be a stable function: React re-runs a new ref on every render. */
const scrollToMiddle = (el: HTMLDivElement | null) => {
  if (el) el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2
}

type OnEdit = (block: Block) => void

export function MandalaSection() {
  const query = useMandala()
  const clear = useClearMandala()
  const [editing, setEditing] = useState<{ block: Block; open: boolean; session: number }>({ block: 'center', open: false, session: 0 })
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [view, setView] = useState<'focus' | 'full'>('focus')

  if (query.isPending) return null
  const chart = query.data ?? emptyMandala()
  const isBlank = !chart.goal && chart.pillars.every((p) => !p.title && p.actions.every((a) => !a.title))
  const { planned, done } = countActions(chart.pillars)
  const edit: OnEdit = (block) => setEditing((e) => ({ block, open: true, session: e.session + 1 }))

  return (
    <section className="mt-8">
      <SectionTitle action={planned > 0 && <span className="tabular text-[13px] text-muted">{`${done} de ${planned} acciones hechas`}</span>}>
        Mandala
      </SectionTitle>

      {query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : isBlank ? (
        <Intro onStart={() => edit('center')} />
      ) : (
        <Card className="p-3 sm:p-4">
          {/* 81 cells are too small to read below desktop width, so it starts with the center. */}
          <SegmentedControl
            label="Vista del mandala"
            className="mb-3 lg:hidden"
            value={view}
            onChange={setView}
            options={[
              { value: 'focus', label: 'Áreas clave' },
              { value: 'full', label: 'Mandala completo' },
            ]}
          />
          <div className={cn('mx-auto max-w-md lg:hidden', view === 'full' && 'hidden')}>
            <FocusGrid chart={chart} onEdit={edit} />
          </div>
          <div
            ref={scrollToMiddle}
            key={view}
            className={cn('no-scrollbar -mx-3 overflow-x-auto px-3 sm:-mx-4 sm:px-4 lg:mx-0 lg:block lg:px-0', view === 'focus' && 'hidden')}
          >
            <FullGrid chart={chart} onEdit={edit} />
          </div>
        </Card>
      )}

      <MandalaSheet
        key={editing.session} // a fresh draft every time it opens
        chart={chart}
        block={editing.block}
        open={editing.open}
        onOpenChange={(open) => setEditing((e) => ({ ...e, open }))}
        onDelete={
          isBlank
            ? undefined
            : () => {
                setEditing((e) => ({ ...e, open: false }))
                setConfirmingDelete(true)
              }
        }
      />
      <ConfirmDialog
        open={confirmingDelete}
        onOpenChange={setConfirmingDelete}
        title="¿Borrar el mandala?"
        description="Se borran la meta principal, las áreas clave y todas sus acciones. Tus metas se quedan como están."
        confirmLabel="Borrar mandala"
        destructive
        busy={clear.isPending}
        onConfirm={() => clear.mutate(undefined, { onSuccess: () => setConfirmingDelete(false) })}
      />
    </section>
  )
}

function Intro({ onStart }: { onStart: () => void }) {
  return (
    <Card className="flex flex-col items-center gap-5 sm:flex-row sm:gap-7 sm:p-6">
      <div aria-hidden className="grid w-36 shrink-0 grid-cols-3 gap-1.5">
        {SQUARE.map((block) => (
          <Dots key={block} block={block} />
        ))}
      </div>
      <div className="text-center sm:text-left">
        <p className="max-w-[46ch] text-[15px] leading-relaxed">
          Pon una gran meta en el centro, 8 áreas clave a su alrededor y 8 pequeñas acciones alrededor de cada una.
        </p>
        <Button className="mt-4" onClick={onStart}>
          Crea tu mandala
        </Button>
      </div>
    </Card>
  )
}

/** A block in miniature. Without actions it shows the bare structure. */
function Dots({ block, actions }: { block: Block; actions?: Mandala['pillars'][number]['actions'] }) {
  return (
    <span aria-hidden style={block === 'center' ? undefined : pillarStyle(block)} className="grid aspect-square grid-cols-3 gap-[2px]">
      {SQUARE.map((cell) => {
        if (cell === 'center') return <span key={cell} className={cn('rounded-[3px]', block === 'center' ? 'bg-ink' : actions ? 'bg-foreground/75' : 'bg-[var(--area)]')} />
        const action = actions?.[cell]
        return (
          <span
            key={cell}
            style={block === 'center' ? pillarStyle(cell) : undefined}
            className={cn(
              'rounded-[3px]',
              block === 'center' ? 'bg-[var(--area)]' : !actions ? 'mandala-done' : action?.done ? 'bg-[var(--area)]' : action?.title ? 'mandala-done opacity-70' : 'bg-surface/70',
            )}
          />
        )
      })}
    </span>
  )
}

function blockLabel(chart: Mandala, block: Block) {
  if (block === 'center') return `Meta principal: ${chart.goal || 'vacía'}. Editar la meta y las áreas clave`
  const { planned, done } = countActions([chart.pillars[block]])
  return `${pillarName(chart, block)}: ${done} de ${planned} acciones hechas. Editar`
}

/** The center 3×3, readable on a phone. The dots show how far each focus area is. */
function FocusGrid({ chart, onEdit }: { chart: Mandala; onEdit: OnEdit }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {SQUARE.map((block) => (
        <button
          key={block}
          type="button"
          onClick={() => onEdit(block)}
          aria-label={blockLabel(chart, block)}
          style={block === 'center' ? undefined : pillarStyle(block)}
          className={cn(
            'flex aspect-square min-w-0 flex-col overflow-hidden rounded-2xl p-2.5 text-left transition active:scale-[0.97]',
            block === 'center' ? 'items-center justify-center bg-ink text-center text-ink-foreground' : 'area-tint justify-between',
          )}
        >
          {block === 'center' ? (
            <span className="line-clamp-5 text-[13px] font-semibold leading-tight [overflow-wrap:anywhere]">
              {chart.goal || 'Meta principal'}
            </span>
          ) : (
            <>
              <span
                className={cn('line-clamp-3 text-[13px] font-semibold leading-tight [overflow-wrap:anywhere]', !chart.pillars[block].title && 'font-medium text-foreground/60')}
              >
                {pillarName(chart, block)}
              </span>
              <span className="w-8">
                <Dots block={block} actions={chart.pillars[block].actions} />
              </span>
            </>
          )}
        </button>
      ))}
    </div>
  )
}

/** The whole 9×9. Each 3×3 block is one button. */
function FullGrid({ chart, onEdit }: { chart: Mandala; onEdit: OnEdit }) {
  return (
    <div className="grid min-w-[660px] grid-cols-3 gap-2 lg:min-w-0">
      {SQUARE.map((block) => (
        <button
          key={block}
          type="button"
          onClick={() => onEdit(block)}
          aria-label={blockLabel(chart, block)}
          style={block === 'center' ? undefined : pillarStyle(block)}
          className="grid grid-cols-3 gap-1 rounded-xl transition hover:opacity-85 active:scale-[0.99]"
        >
          {SQUARE.map((cell) => (
            <FullCell key={cell} chart={chart} block={block} cell={cell} />
          ))}
        </button>
      ))}
    </div>
  )
}

function FullCell({ chart, block, cell }: { chart: Mandala; block: Block; cell: Block }) {
  const base = 'relative flex aspect-square min-w-0 items-center justify-center overflow-hidden rounded-lg p-1 text-center text-[10px] leading-[1.15] lg:text-[11.5px]'
  const text = 'line-clamp-4 [overflow-wrap:anywhere]'
  if (block === 'center' && cell === 'center') {
    return (
      <span className={cn(base, 'bg-ink font-semibold text-ink-foreground')}>
        <span className={text}>{chart.goal || 'Meta principal'}</span>
      </span>
    )
  }
  // A focus area shows up twice: around the main goal, and in the middle of its own block.
  if (block === 'center' || cell === 'center') {
    const index = (block === 'center' ? cell : block) as number
    return (
      <span style={pillarStyle(index)} className={cn(base, 'mandala-done font-semibold ring-1 ring-inset ring-[var(--area)]')}>
        <span className={cn(text, !chart.pillars[index].title && 'font-medium text-foreground/70')}>{pillarName(chart, index)}</span>
      </span>
    )
  }
  const action = chart.pillars[block].actions[cell]
  return (
    <span className={cn(base, action.done ? 'mandala-done' : 'area-tint')}>
      {action.title ? <span className={text}>{action.title}</span> : <Plus className="size-3 opacity-25" />}
      {action.done && <Check className="absolute right-0.5 top-0.5 size-3" strokeWidth={3} />}
    </span>
  )
}

