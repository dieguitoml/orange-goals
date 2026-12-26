import { Link } from 'react-router-dom'
import type { ProgressEntry } from '@backend'
import { useContentItem } from '@/services/queries'

type Source = NonNullable<ProgressEntry['source']>

const line = 'block truncate text-[12.5px] font-medium'
const Loading = () => <div className="h-4 w-28 animate-shimmer rounded bg-surface-2" />

/**
 * "from: ‹card / plan›" for entries written by a linked source. Those entries are read-only in the
 * goal; they change only from the source.
 */
export function EntrySourceLine({ source }: { source: Source }) {
  if (source.type === 'content') return <ContentSource id={source.id} />
  // Plan titles are looked up once the calendar lands.
  if (source.type === 'plan') return <div className={`${line} text-muted`}>from a plan</div>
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
