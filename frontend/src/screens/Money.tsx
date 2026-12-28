import { useEffect, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { parseLocalDate, summarizeMoney, today, type LocalDate, type MoneySummary, type Movement } from '@backend'
import { useMovements } from '@/services/queries'
import { IconButton, PageHeader, SectionTitle } from '@/components/PageHeader'
import { EmptyState, ErrorState, LoadingState } from '@/components/States'
import { AuthorChip } from '@/components/content/Author'
import { MovementSheet } from '@/components/money/MovementSheet'
import { useSharing } from '@/components/sharing/useSharing'
import { Card } from '@/components/ui/card'
import { Emoji } from '@/lib/emoji'
import { relativeDay } from '@/lib/format'
import { categoryMeta, euros, signedEuros } from '@/lib/money'
import { cn } from '@/lib/utils'

const monthFmt = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' })
const firstDay = (month: string) => `${month}-01` as LocalDate
const monthName = (month: string) => monthFmt.format(parseLocalDate(firstDay(month)))
function addMonths(month: string, n: number) {
  const [y, m] = month.split('-').map(Number) as [number, number]
  const index = y * 12 + (m - 1) + n
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`
}

/** Shared income and expenses, by month. URL params: `month` (YYYY-MM), `cat` (one expense category), `m` (edit one), `new=1`. */
export function MoneyScreen() {
  const movements = useMovements()
  const sharing = useSharing()
  const [params, setParams] = useSearchParams()
  const thisMonth = today().slice(0, 7)
  const asked = params.get('month') ?? ''
  const month = /^20\d\d-(0[1-9]|1[0-2])$/.test(asked) ? asked : thisMonth
  const category = params.get('cat')
  const editId = params.get('m')
  const set = (changes: Record<string, string | null>) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p)
        for (const [k, v] of Object.entries(changes)) if (v === null) next.delete(k)
          else next.set(k, v)
        return next
      },
      { replace: true },
    )
  const showMonth = (m: string) => set({ month: m === thisMonth ? null : m, cat: null })

  const summary = useMemo(() => summarizeMoney(movements.data ?? [], month), [movements.data, month])
  const year = useMemo(() => summarizeMoney(movements.data ?? [], month.slice(0, 4)), [movements.data, month])
  const days = useMemo(() => {
    const by = new Map<LocalDate, Movement[]>()
    for (const m of movements.data ?? []) {
      if (!m.date.startsWith(month) || (category && (m.type !== 'expense' || m.category !== category))) continue
      by.set(m.date, [...(by.get(m.date) ?? []), m])
    }
    return [...by]
  }, [movements.data, month, category])
  const editing = editId ? movements.data?.find((m) => m.id === editId) : undefined

  useEffect(() => {
    if (editId && movements.data && !movements.isFetching && !editing) {
      toast.error('Ese movimiento ya no existe.')
      set({ m: null })
    }
  }, [editId, movements.data, movements.isFetching, editing])

  if (movements.isPending) return <LoadingState rows={4} className="pt-4" />
  if (movements.isError) return <ErrorState error={movements.error} onRetry={() => void movements.refetch()} />

  const saved = (date: LocalDate) => set({ new: null, m: null, cat: null, month: date.startsWith(thisMonth) ? null : date.slice(0, 7) })
  const empty = summary.income + summary.expense === 0
  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow={sharing?.phase === 'sharing' ? 'De los dos' : 'Solo en este dispositivo'}
        title="Cuentas"
        subtitle={sharing?.phase === 'sharing' ? undefined : <Link to="/settings" className="underline underline-offset-2">Compártelas desde Ajustes</Link>}
      />
      <div className="mb-3 flex items-center justify-between">
        <IconButton label="Mes anterior" onClick={() => showMonth(addMonths(month, -1))}>
          <ChevronLeft className="size-5" />
        </IconButton>
        <h2 className="font-display text-[19px] font-medium tracking-tight first-letter:uppercase" aria-live="polite">
          {monthName(month)}
        </h2>
        <IconButton label="Mes siguiente" onClick={() => showMonth(addMonths(month, 1))}>
          <ChevronRight className="size-5" />
        </IconButton>
      </div>

      <Totals summary={summary} year={year} yearName={month.slice(0, 4)} />

      {empty ? (
        <div className="mt-4 rounded-[var(--radius-card)] bg-surface shadow-card">
          <EmptyState emoji="🧾" title="Nada apuntado este mes" message="Toca «Nuevo movimiento» para apuntar un gasto o un ingreso." />
        </div>
      ) : (
        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_1.4fr] lg:items-start">
          {summary.byCategory.length > 0 && (
            <section>
              <SectionTitle>En qué se va</SectionTitle>
              <Card className="p-3">
                <ul>
                  {summary.byCategory.map((c) => (
                    <li key={c.category}>
                      <CategoryRow {...c} total={summary.expense} active={category === c.category} onClick={() => set({ cat: category === c.category ? null : c.category })} />
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          )}
          <section className={cn(!summary.byCategory.length && 'lg:col-span-2')}>
            <SectionTitle
              action={
                category && (
                  <button type="button" onClick={() => set({ cat: null })} className="flex h-8 items-center gap-1 rounded-full bg-soft px-3 text-[13px] font-medium text-primary">
                    {categoryMeta('expense', category).label} <X className="size-3.5" aria-label="Quitar filtro" />
                  </button>
                )
              }
            >
              Movimientos
            </SectionTitle>
            <div className="space-y-5">
              {days.map(([date, items]) => (
                <div key={date}>
                  <h3 className="mb-1.5 px-1 text-[13px] font-medium text-muted">{relativeDay(date)}</h3>
                  <ul className="divide-y divide-border overflow-hidden rounded-3xl bg-surface shadow-card">
                    {items.map((m) => (
                      <li key={m.id}>
                        <MovementRow item={m} onClick={() => set({ m: m.id })} />
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              {!days.length && <p className="rounded-3xl bg-surface-2/60 px-4 py-6 text-center text-[13px] text-muted">Nada en esta categoría este mes.</p>}
            </div>
          </section>
        </div>
      )}

      {editing && <MovementSheet key={`${editing.id}-${editing.updatedAt}`} item={editing} onClose={() => set({ m: null })} onSaved={saved} />}
      {params.get('new') === '1' && <MovementSheet key="new" defaultDate={month === thisMonth ? today() : firstDay(month)} onClose={() => set({ new: null })} onSaved={saved} />}
    </div>
  )
}

function Totals({ summary, year, yearName }: { summary: MoneySummary; year: MoneySummary; yearName: string }) {
  const most = Math.max(summary.income, summary.expense, 1)
  return (
    <section aria-label="Totales del mes" className="rounded-[var(--radius-card)] bg-gradient-to-br from-soft to-surface-2 p-6 ring-1 ring-primary/15">
      <p className="text-[13px] font-medium text-muted">Balance del mes</p>
      <p data-testid="balance" className="font-display tabular mt-0.5 text-[38px] font-medium leading-tight tracking-tight [overflow-wrap:anywhere]">
        {signedEuros(summary.balance)}
      </p>
      <dl className="mt-5 grid gap-3.5 sm:grid-cols-2 sm:gap-6">
        {[
          { label: 'Ingresos', value: summary.income, bar: 'bg-good' },
          { label: 'Gastos', value: summary.expense, bar: 'bg-primary' },
        ].map((t) => (
          <div key={t.label}>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-[14px] text-muted">{t.label}</dt>
              <dd className="tabular text-[17px] font-semibold">{euros(t.value)}</dd>
            </div>
            <div aria-hidden className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface/80">
              <div className={cn('h-full rounded-full transition-[width] duration-500', t.bar)} style={{ width: `${(t.value / most) * 100}%` }} />
            </div>
          </div>
        ))}
      </dl>
      <p className="tabular mt-5 text-[13px] text-muted">
        Balance de {yearName}: <span className="font-semibold text-foreground">{signedEuros(year.balance)}</span>
      </p>
    </section>
  )
}

function CategoryRow({ category, amount, total, active, onClick }: { category: string; amount: number; total: number; active: boolean; onClick: () => void }) {
  const { label, emoji } = categoryMeta('expense', category)
  const share = (amount / total) * 100
  return (
    <button type="button" aria-pressed={active} onClick={onClick} className={cn('w-full rounded-2xl px-3 py-2.5 text-left transition', active ? 'bg-soft' : 'hover:bg-surface-2/50')}>
      <span className="flex items-baseline gap-2 text-[14.5px]">
        <Emoji>{emoji}</Emoji>
        <span className="min-w-0 flex-1 truncate font-medium">{label}</span>
        <span className="tabular font-semibold">{euros(amount)}</span>
      </span>
      <span className="mt-1.5 flex items-center gap-2.5">
        <span aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-track">
          <span className="block h-full rounded-full bg-primary" style={{ width: `${share}%` }} />
        </span>
        <span className="tabular w-11 whitespace-nowrap text-right text-[12px] text-muted">{share < 1 ? '<1' : Math.round(share)} %</span>
      </span>
    </button>
  )
}

function MovementRow({ item, onClick }: { item: Movement; onClick: () => void }) {
  const { label, emoji } = categoryMeta(item.type, item.category)
  const income = item.type === 'income'
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-surface-2/40">
      <span className={cn('grid size-10 shrink-0 place-items-center rounded-full text-[18px]', income ? 'bg-good-soft' : 'bg-surface-2')}>
        <Emoji>{emoji}</Emoji>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium">{item.note ?? label}</span>
        <span className="mt-0.5 flex items-center gap-2 text-[12.5px] text-muted">
          {item.author && <AuthorChip name={item.author} />}
          {item.note && <span className="truncate">{label}</span>}
        </span>
      </span>
      <span className={cn('tabular shrink-0 text-[15px] font-semibold', income && 'text-good')}>{signedEuros(income ? item.amount : -item.amount)}</span>
    </button>
  )
}
