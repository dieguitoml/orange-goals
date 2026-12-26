import { Link } from 'react-router-dom'
import type { ProgressEntry } from '@backend'
import { useContentItem, usePlan } from '@/services/queries'

type Source = NonNullable<ProgressEntry['source']>

const line = 'block truncate text-[12.5px] font-medium'
const Loading = () => <div className="h-4 w-28 animate-shimmer rounded bg-surface-2" />

/**
 * "from: ‹card / plan›" for entries written by a linked source. Those entries are read-only in the
 * goal; they change only from the source.
 */
export function EntrySourceLine({ source }: { source: Source }) {
  if (source.type === 'content') return <ContentSource id={source.id} />
  if (source.type === 'plan') return <PlanSource id={source.id} date={source.date} />
  return <div className={`${line} text-muted`}>from a linked {source.type}</div>
}

function ContentSource({ id }: { id: string }) {
  const card = useContentItem(id)
  if (card.isPending) return <Loading />
  if (card.isError || !card.data) return <div className={`${line} text-muted`}>from a content card</div>
  return (
    <Link to={`/content?stage=${card.data.stage}&card=${card.data.id}`} className={`${line} text-primary hover:underline`}>
      from: {card.data.title}
    </Link>
  )
}

function PlanSource({ id, date }: { id: string; date?: string }) {
  const plan = usePlan(id)
  if (plan.isPending) return <Loading />
  if (plan.isError || !plan.data) return <div className={`${line} text-muted`}>from a plan</div>
  const day = date ?? plan.data.date
  return (
    <Link to={`/calendar?view=week&date=${day}&day=${day}`} className={`${line} text-primary hover:underline`}>
      from: {plan.data.title} plan
    </Link>
  )
}
